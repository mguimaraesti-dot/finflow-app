import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { appRole, owner, startApp } from './helpers';

// O dono do schema ignora RLS nas próprias tabelas: é o caso de um papel administrativo por engano.
const OWNER_URL = process.env.TEST_DATABASE_URL ?? 'postgresql://finflow_owner:finflow_owner@localhost:5432/finflow_test';
let app: INestApplication;

beforeAll(async () => {
  ({ app } = await startApp({ DATABASE_URL_APP: OWNER_URL }));
});
afterAll(async () => {
  await app.close();
  await owner.$disconnect();
  await appRole.$disconnect();
});

describe('API conectada com papel que ignora RLS', () => {
  it('/health acusa e as rotas de dados recusam', async () => {
    const health = await request(app.getHttpServer()).get('/health').expect(503);
    expect(health.body.status).toBe('unsafe_db_role');
    const res = await request(app.getHttpServer()).post('/auth/login').send({ email: 'x@ex.com', password: 'senha-forte-123' });
    expect([401, 503]).toContain(res.status);
  });
});
