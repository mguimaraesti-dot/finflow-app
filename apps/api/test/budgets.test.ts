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
  const cat = (n: string) => cats.find((c) => c.name === n && c.kind === 'expense')!.id;
  const acc = (await api(app, u).post(`${ws(u)}/accounts`, { name: 'Conta', type: 'checking', initialBalance: 0 }).expect(201)).body.id as string;
  return { cat, acc };
}

describe('planejamento', () => {
  it('soma gasto do mês por categoria principal, incluindo subcategorias e pendentes', async () => {
    const ana = await registerUser(app, 'Ana');
    const { cat, acc } = await setup(ana);
    const alim = cat('Alimentação');
    const rest = (await api(app, ana).post(`${ws(ana)}/categories`, { name: 'Restaurante', kind: 'expense', parentId: alim }).expect(201)).body.id;
    const spend = (amount: number, categoryId: string, date: string, paid = true) =>
      api(app, ana).post(`${ws(ana)}/transactions`, { kind: 'expense', amount, description: 'x', date, accountId: acc, categoryId, paid }).expect(201);
    await spend(30000, alim, '2026-11-03');
    await spend(15000, rest, '2026-11-10', false);
    await spend(99900, alim, '2026-10-30'); // outro mês
    await spend(5000, cat('Lazer'), '2026-11-12');

    await api(app, ana).put(`${ws(ana)}/budgets/${alim}`, { month: '2026-11', amount: 50000 }).expect(200);
    const b = (await api(app, ana).get(`${ws(ana)}/budgets?month=2026-11`).expect(200)).body;
    expect(b.items).toHaveLength(1);
    expect(b.items[0]).toMatchObject({ category: { id: alim }, planned: 50000, spent: 45000 });
    expect(b.unplanned).toEqual([expect.objectContaining({ category: expect.objectContaining({ name: 'Lazer' }), spent: 5000 })]);
    expect(b.totals).toEqual({ planned: 50000, spentPlanned: 45000, spent: 50000 });
    expect(b.available.some((c: { id: string }) => c.id === alim)).toBe(false);

    // atualizar e remover
    await api(app, ana).put(`${ws(ana)}/budgets/${alim}`, { month: '2026-11', amount: 60000 }).expect(200);
    expect((await api(app, ana).get(`${ws(ana)}/budgets?month=2026-11`).expect(200)).body.items[0].planned).toBe(60000);
    await api(app, ana).delete(`${ws(ana)}/budgets/${alim}?month=2026-11`).expect(200);
    expect((await api(app, ana).get(`${ws(ana)}/budgets?month=2026-11`).expect(200)).body.items).toHaveLength(0);
  });

  it('só aceita categoria principal de despesa', async () => {
    const ana = await registerUser(app, 'Ana');
    const cats = (await api(app, ana).get(`${ws(ana)}/categories`).expect(200)).body as { id: string; name: string; kind: string }[];
    const salario = cats.find((c) => c.name === 'Salário')!.id;
    const casa = cats.find((c) => c.name === 'Casa')!.id;
    const sub = (await api(app, ana).post(`${ws(ana)}/categories`, { name: 'Luz', kind: 'expense', parentId: casa }).expect(201)).body.id;
    await api(app, ana).put(`${ws(ana)}/budgets/${salario}`, { month: '2026-11', amount: 100 }).expect(400);
    await api(app, ana).put(`${ws(ana)}/budgets/${sub}`, { month: '2026-11', amount: 100 }).expect(400);
    await api(app, ana).put(`${ws(ana)}/budgets/${casa}`, { month: '2026-11', amount: 0 }).expect(400);
  });

  it('copia do mês anterior sem sobrescrever', async () => {
    const ana = await registerUser(app, 'Ana');
    const { cat } = await setup(ana);
    await api(app, ana).put(`${ws(ana)}/budgets/${cat('Casa')}`, { month: '2026-10', amount: 200000 }).expect(200);
    await api(app, ana).put(`${ws(ana)}/budgets/${cat('Lazer')}`, { month: '2026-10', amount: 30000 }).expect(200);
    await api(app, ana).put(`${ws(ana)}/budgets/${cat('Lazer')}`, { month: '2026-11', amount: 45000 }).expect(200);
    const nov0 = (await api(app, ana).get(`${ws(ana)}/budgets?month=2026-11`).expect(200)).body;
    expect(nov0.copyFrom).toBe('2026-10');
    expect((await api(app, ana).get(`${ws(ana)}/budgets?month=2027-01`).expect(200)).body.copyFrom).toBe('2026-11');
    expect((await api(app, ana).post(`${ws(ana)}/budgets/copy`, { from: '2026-10', to: '2026-11' }).expect(200)).body).toEqual({ copied: 1 });
    const nov = (await api(app, ana).get(`${ws(ana)}/budgets?month=2026-11`).expect(200)).body;
    const byName = Object.fromEntries(nov.items.map((i: { category: { name: string }; planned: number }) => [i.category.name, i.planned]));
    expect(byName).toEqual({ Casa: 200000, Lazer: 45000 });
  });

  it('outra pessoa não lê nem grava o planejamento do meu espaço', async () => {
    const ana = await registerUser(app, 'Ana');
    const bruno = await registerUser(app, 'Bruno');
    const { cat } = await setup(ana);
    await api(app, bruno).get(`${ws(ana)}/budgets?month=2026-11`).expect(404);
    await api(app, bruno).put(`${ws(ana)}/budgets/${cat('Casa')}`, { month: '2026-11', amount: 100 }).expect(404);
    await api(app, bruno).put(`${ws(bruno)}/budgets/${cat('Casa')}`, { month: '2026-11', amount: 100 }).expect(404);
  });
});
