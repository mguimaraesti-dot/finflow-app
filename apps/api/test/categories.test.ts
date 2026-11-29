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

const base = (u: TestUser) => `/workspaces/${u.personalId}/categories`;

describe('categorias', () => {
  it('cria com cor e ícone, subcategoria de um nível e lista com uso', async () => {
    const ana = await registerUser(app, 'Ana');
    const pets = (await api(app, ana).post(base(ana), { name: 'Pets', kind: 'expense', icon: 'dog', color: '#ae3ec9' }).expect(201)).body;
    expect(pets).toMatchObject({ name: 'Pets', icon: 'dog', color: '#ae3ec9', parentId: null });

    const racao = (await api(app, ana).post(base(ana), { name: 'Ração', kind: 'expense', parentId: pets.id }).expect(201)).body;
    expect(racao.parentId).toBe(pets.id);

    // subcategoria de subcategoria, mãe de outro tipo e ícone desconhecido são recusados
    await api(app, ana).post(base(ana), { name: 'Petisco', kind: 'expense', parentId: racao.id }).expect(400);
    await api(app, ana).post(base(ana), { name: 'Bônus', kind: 'income', parentId: pets.id }).expect(400);
    await api(app, ana).post(base(ana), { name: 'X', kind: 'expense', icon: 'unicorn' }).expect(400);
    // nome repetido no mesmo nível (sem diferenciar acento/maiúscula)
    await api(app, ana).post(base(ana), { name: 'pets', kind: 'expense' }).expect(409);
    await api(app, ana).post(base(ana), { name: 'Pets', kind: 'income' }).expect(201);

    const list = (await api(app, ana).get(base(ana)).expect(200)).body as { name: string; uses: number; archived: boolean }[];
    expect(list.find((c) => c.name === 'Ração')).toMatchObject({ uses: 0, archived: false });
  });

  it('editar: nome, cor, ícone e mudar de mãe; categoria com filhas não vira filha', async () => {
    const ana = await registerUser(app, 'Ana');
    const a = (await api(app, ana).post(base(ana), { name: 'Casa 2', kind: 'expense' }).expect(201)).body;
    const b = (await api(app, ana).post(base(ana), { name: 'Reforma', kind: 'expense', parentId: a.id }).expect(201)).body;
    const c = (await api(app, ana).post(base(ana), { name: 'Jardim', kind: 'expense' }).expect(201)).body;

    const edited = (await api(app, ana).patch(`${base(ana)}/${c.id}`, { name: 'Jardinagem', icon: 'sparkles', color: '#2f9e44', parentId: a.id }).expect(200)).body;
    expect(edited).toMatchObject({ name: 'Jardinagem', icon: 'sparkles', color: '#2f9e44', parentId: a.id });
    await api(app, ana).patch(`${base(ana)}/${a.id}`, { parentId: c.id }).expect(400);
    await api(app, ana).patch(`${base(ana)}/${b.id}`, { parentId: null }).expect(200);
  });

  it('arquivar leva as subcategorias; reativar a filha reativa a mãe; lançamentos mantêm a categoria', async () => {
    const ana = await registerUser(app, 'Ana');
    const acc = (await api(app, ana).post(`/workspaces/${ana.personalId}/accounts`, { name: 'Conta', type: 'checking', initialBalance: 0 }).expect(201)).body.id;
    const mae = (await api(app, ana).post(base(ana), { name: 'Viagem', kind: 'expense' }).expect(201)).body;
    const filha = (await api(app, ana).post(base(ana), { name: 'Hotel', kind: 'expense', parentId: mae.id }).expect(201)).body;
    await api(app, ana)
      .post(`/workspaces/${ana.personalId}/transactions`, { kind: 'expense', amount: 30000, description: 'Pousada', date: '2026-11-20', accountId: acc, categoryId: filha.id, paid: true })
      .expect(201);

    await api(app, ana).post(`${base(ana)}/${mae.id}/archive`).expect(200);
    const active = (await api(app, ana).get(base(ana)).expect(200)).body as { id: string }[];
    expect(active.some((c) => c.id === mae.id || c.id === filha.id)).toBe(false);
    const all = (await api(app, ana).get(`${base(ana)}?archived=1`).expect(200)).body as { id: string; archived: boolean; uses: number }[];
    expect(all.find((c) => c.id === filha.id)).toMatchObject({ archived: true, uses: 1 });

    const tx = (await api(app, ana).get(`/workspaces/${ana.personalId}/transactions?month=2026-11`).expect(200)).body.items[0];
    expect(tx.category).toMatchObject({ id: filha.id, name: 'Hotel', parentId: mae.id });

    await api(app, ana).post(`${base(ana)}/${filha.id}/unarchive`).expect(200);
    const back = (await api(app, ana).get(base(ana)).expect(200)).body as { id: string }[];
    expect(back.map((c) => c.id)).toEqual(expect.arrayContaining([mae.id, filha.id]));
  });

  it('outra pessoa não vê nem altera as categorias do meu espaço', async () => {
    const ana = await registerUser(app, 'Ana');
    const bruno = await registerUser(app, 'Bruno');
    const c = (await api(app, ana).post(base(ana), { name: 'Secreta', kind: 'expense' }).expect(201)).body;
    await api(app, bruno).get(base(ana)).expect(404);
    await api(app, bruno).patch(`${base(ana)}/${c.id}`, { name: 'Invadida' }).expect(404);
    await api(app, bruno).post(`/workspaces/${bruno.personalId}/categories/${c.id}/archive`).expect(404);
  });
});

describe('cores', () => {
  it('categorias padrão nascem com cor e subcategoria sem cor herda a da mãe', async () => {
    const ana = await registerUser(app, 'Ana');
    const list = (await api(app, ana).get(base(ana)).expect(200)).body as { id: string; name: string; color: string | null; kind: string }[];
    const transporte = list.find((c) => c.name === 'Transporte' && c.kind === 'expense')!;
    expect(transporte.color).toBe('#7048e8');
    const sub = (await api(app, ana).post(base(ana), { name: 'Pedágio', kind: 'expense', parentId: transporte.id }).expect(201)).body;
    expect(sub.color).toBe('#7048e8');
  });
});
