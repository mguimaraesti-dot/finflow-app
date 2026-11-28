import type { INestApplication } from '@nestjs/common';
import { addDays, todayIn } from '@finflow/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { api, appRole, owner, registerUser, resetDatabase, startApp } from './helpers';

let app: INestApplication;

beforeAll(async () => {
  ({ app } = await startApp());
});
beforeEach(resetDatabase);
afterAll(async () => {
  await app.close();
  await owner.$disconnect();
  await appRole.$disconnect();
});

describe('contas', () => {
  it('lista instituições e liga a conta a uma delas; reajuste pode mudar o saldo inicial', async () => {
    const ana = await registerUser(app, 'Ana');
    const ws = ana.personalId;
    const inst = (await api(app, ana).get('/institutions').expect(200)).body;
    const santander = inst.find((i: { code: string }) => i.code === '033');
    expect(santander).toMatchObject({ name: 'Santander', color: '#ec0000' });

    const acc = await api(app, ana)
      .post(`/workspaces/${ws}/accounts`, { name: 'Conta Marcelo', type: 'meal_voucher', initialBalance: 100000, institutionId: santander.id })
      .expect(201);
    let list = (await api(app, ana).get(`/workspaces/${ws}/accounts`).expect(200)).body;
    expect(list[0]).toMatchObject({ type: 'meal_voucher', institution: { name: 'Santander' } });

    await api(app, ana).post(`/workspaces/${ws}/accounts/${acc.body.id}/adjust`, { balance: 90000, mode: 'initial' }).expect(201);
    list = (await api(app, ana).get(`/workspaces/${ws}/accounts`).expect(200)).body;
    expect(list[0]).toMatchObject({ initialBalance: 90000, currentBalance: 90000 });
    const month = todayIn('America/Sao_Paulo').slice(0, 7);
    expect((await api(app, ana).get(`/workspaces/${ws}/transactions?month=${month}`).expect(200)).body.items).toHaveLength(0);

    await api(app, ana).post(`/workspaces/${ws}/accounts`, { name: 'X', type: 'cash', institutionId: '7b8c1c5e-4e0a-4b8f-9f3e-2d6a1b0c9e11' }).expect(400);
  });

  it('edita, arquiva, desarquiva e reajusta o saldo', async () => {
    const ana = await registerUser(app, 'Ana');
    const ws = ana.personalId;
    const acc = await api(app, ana).post(`/workspaces/${ws}/accounts`, { name: 'Itaú', type: 'checking', initialBalance: 10000 }).expect(201);
    const id = acc.body.id;

    await api(app, ana).patch(`/workspaces/${ws}/accounts/${id}`, { name: 'Itaú Personnalité', color: '#7c4dff', includeInTotal: false }).expect(200);
    let list = (await api(app, ana).get(`/workspaces/${ws}/accounts`).expect(200)).body;
    expect(list[0]).toMatchObject({ name: 'Itaú Personnalité', color: '#7c4dff', includeInTotal: false });

    const adj = await api(app, ana).post(`/workspaces/${ws}/accounts/${id}/adjust`, { balance: 2500 }).expect(201);
    expect(adj.body.difference).toBe(-7500);
    list = (await api(app, ana).get(`/workspaces/${ws}/accounts`).expect(200)).body;
    expect(list[0].currentBalance).toBe(2500);
    await api(app, ana).post(`/workspaces/${ws}/accounts/${id}/adjust`, { balance: 2500 }).expect(400);

    const month = todayIn('America/Sao_Paulo').slice(0, 7);
    const tx = await api(app, ana).get(`/workspaces/${ws}/transactions?month=${month}`).expect(200);
    expect(tx.body.items[0]).toMatchObject({ kind: 'adjustment', amount: -7500 });
    expect(tx.body.summary).toMatchObject({ income: 0, expense: 0 });

    await api(app, ana).post(`/workspaces/${ws}/accounts/${id}/archive`).expect(200);
    expect((await api(app, ana).get(`/workspaces/${ws}/accounts`).expect(200)).body).toHaveLength(0);
    expect((await api(app, ana).get(`/workspaces/${ws}/accounts?archived=1`).expect(200)).body).toHaveLength(1);
    await api(app, ana).patch(`/workspaces/${ws}/accounts/${id}`, { name: 'X' }).expect(404);
    await api(app, ana).post(`/workspaces/${ws}/accounts/${id}/unarchive`).expect(200);
    expect((await api(app, ana).get(`/workspaces/${ws}/accounts`).expect(200)).body).toHaveLength(1);
  });

  it('saldo no fim do mês separa pago e previsto', async () => {
    const ana = await registerUser(app, 'Ana');
    const ws = ana.personalId;
    const today = todayIn('America/Sao_Paulo');
    const acc = await api(app, ana).post(`/workspaces/${ws}/accounts`, { name: 'Conta', type: 'checking', initialBalance: 10000 }).expect(201);
    const t = (body: object) =>
      api(app, ana).post(`/workspaces/${ws}/transactions`, { kind: 'expense', description: 'X', accountId: acc.body.id, ...body }).expect(201);
    await t({ amount: 1000, date: today, paid: true });
    await t({ amount: 2000, date: today, paid: false });
    await t({ amount: 4000, date: addDays(today, 62), paid: false });

    const res = await api(app, ana).get(`/workspaces/${ws}/accounts?month=${today.slice(0, 7)}`).expect(200);
    expect(res.body[0]).toMatchObject({ currentBalance: 9000, projectedBalance: 3000, monthEndBalance: 9000, monthEndProjected: 7000 });
    await api(app, ana).get(`/workspaces/${ws}/accounts?month=2026-13`).expect(400);
  });

  it('outra pessoa não edita nem reajusta conta alheia', async () => {
    const ana = await registerUser(app, 'Ana');
    const bia = await registerUser(app, 'Bia');
    const acc = await api(app, ana).post(`/workspaces/${ana.personalId}/accounts`, { name: 'Conta', type: 'checking' }).expect(201);
    await api(app, bia).patch(`/workspaces/${ana.personalId}/accounts/${acc.body.id}`, { name: 'Minha' }).expect(404);
    await api(app, bia).patch(`/workspaces/${bia.personalId}/accounts/${acc.body.id}`, { name: 'Minha' }).expect(404);
    await api(app, bia).post(`/workspaces/${bia.personalId}/accounts/${acc.body.id}/adjust`, { balance: 1 }).expect(404);
    await api(app, bia).post(`/workspaces/${bia.personalId}/accounts/${acc.body.id}/archive`).expect(404);
  });
});
