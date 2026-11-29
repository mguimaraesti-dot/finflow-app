import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { api, appRole, owner, registerUser, resetDatabase, startApp, type TestUser } from './helpers';

let app: INestApplication;
beforeAll(async () => {
  ({ app } = await startApp());
});
beforeEach(async () => {
  await resetDatabase();
});
afterAll(async () => {
  await app.close();
  await owner.$disconnect();
  await appRole.$disconnect();
});

const ws = (u: TestUser) => `/workspaces/${u.personalId}`;

async function setup(u: TestUser) {
  const cats = (await api(app, u).get(`${ws(u)}/categories`).expect(200)).body as { id: string; name: string; kind: string }[];
  const cat = (name: string, kind = 'expense') => cats.find((c) => c.name === name && c.kind === kind)!.id;
  const acc = (await api(app, u).post(`${ws(u)}/accounts`, { name: 'Corrente', type: 'checking', initialBalance: 100000 }).expect(201)).body.id as string;
  const other = (await api(app, u).post(`${ws(u)}/accounts`, { name: 'Poupança', type: 'savings', initialBalance: 50000 }).expect(201)).body.id as string;
  const tx = (kind: string, amount: number, date: string, categoryId?: string, paid = true) =>
    api(app, u).post(`${ws(u)}/transactions`, { kind, amount, description: 'x', date, accountId: acc, categoryId, paid }).expect(201);
  return { cat, acc, other, tx };
}

describe('relatórios', () => {
  it('mensal: receitas, despesas e saldo no fim de cada mês (transferência não conta como despesa)', async () => {
    const ana = await registerUser(app, 'Ana');
    const { cat, acc, other, tx } = await setup(ana);
    await tx('income', 500000, '2026-09-05', cat('Salário', 'income'));
    await tx('expense', 120000, '2026-09-10', cat('Casa'));
    await tx('expense', 30000, '2026-10-02', cat('Lazer'));
    await tx('expense', 20000, '2026-11-20', cat('Lazer'), false); // pendente
    await api(app, ana).post(`${ws(ana)}/transfers`, { fromAccountId: acc, toAccountId: other, amount: 40000, date: '2026-10-15' }).expect(201);

    const r = (await api(app, ana).get(`${ws(ana)}/reports/monthly?from=2026-08&to=2026-11`).expect(200)).body;
    expect(r.months.map((m: { month: string }) => m.month)).toEqual(['2026-08', '2026-09', '2026-10', '2026-11']);
    // saldo inicial das duas contas = 1.500,00
    expect(r.months[0]).toMatchObject({ income: 0, expense: 0, balance: 150000, projected: 150000 });
    expect(r.months[1]).toMatchObject({ income: 500000, expense: 120000, result: 380000, balance: 530000 });
    expect(r.months[2]).toMatchObject({ expense: 30000, balance: 500000 });
    expect(r.months[3]).toMatchObject({ expense: 20000, balance: 500000, projected: 480000 });
    expect(r.totals).toMatchObject({ income: 500000, expense: 170000, result: 330000, avgExpense: 42500 });
  });

  it('por categoria: soma subcategorias na mãe e detalha cada uma', async () => {
    const ana = await registerUser(app, 'Ana');
    const { cat, tx } = await setup(ana);
    const alim = cat('Alimentação');
    const rest = (await api(app, ana).post(`${ws(ana)}/categories`, { name: 'Restaurante', kind: 'expense', parentId: alim }).expect(201)).body.id;
    await tx('expense', 10000, '2026-11-01', alim);
    await tx('expense', 25000, '2026-11-03', rest);
    await tx('expense', 5000, '2026-10-03', rest);
    await tx('expense', 7000, '2026-11-04');
    await tx('income', 900000, '2026-11-05', cat('Salário', 'income'));

    const r = (await api(app, ana).get(`${ws(ana)}/reports/categories?from=2026-10&to=2026-11&kind=expense`).expect(200)).body;
    expect(r.total).toBe(47000);
    expect(r.items[0]).toMatchObject({ category: { name: 'Alimentação' }, total: 40000, count: 3 });
    expect(r.items[0].children).toEqual([expect.objectContaining({ category: expect.objectContaining({ name: 'Restaurante' }), total: 30000, count: 2 })]);
    expect(r.items[1]).toMatchObject({ category: null, total: 7000 });

    const inc = (await api(app, ana).get(`${ws(ana)}/reports/categories?from=2026-11&to=2026-11&kind=income`).expect(200)).body;
    expect(inc.total).toBe(900000);
  });

  it('valida o período e isola espaços', async () => {
    const ana = await registerUser(app, 'Ana');
    const bruno = await registerUser(app, 'Bruno');
    await api(app, ana).get(`${ws(ana)}/reports/monthly?from=2026-11&to=2026-10`).expect(400);
    await api(app, ana).get(`${ws(ana)}/reports/monthly?from=2023-01&to=2026-11`).expect(400);
    await api(app, ana).get(`${ws(ana)}/reports/monthly`).expect(400);
    await api(app, bruno).get(`${ws(ana)}/reports/monthly?from=2026-11&to=2026-11`).expect(404);
    await api(app, bruno).get(`${ws(ana)}/reports/categories?from=2026-11&to=2026-11`).expect(404);
  });
});
