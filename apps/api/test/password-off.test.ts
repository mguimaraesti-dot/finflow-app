import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { appRole, owner, startApp } from './helpers';

let app: INestApplication;

beforeAll(async () => {
  ({ app } = await startApp({ PASSWORD_AUTH: 'off' }));
});
afterAll(async () => {
  await app.close();
  await owner.$disconnect();
  await appRole.$disconnect();
});

describe('só login com Google (PASSWORD_AUTH=off)', () => {
  it('recusa cadastro, login e recuperação por senha', async () => {
    const http = request(app.getHttpServer());
    const body = { name: 'Ana', email: 'ana@ex.com', password: 'senha-forte-123', acceptTerms: true };
    for (const [path, payload] of [
      ['/auth/register', body],
      ['/auth/login', { email: body.email, password: body.password }],
      ['/auth/forgot-password', { email: body.email }],
      ['/auth/reset-password', { token: 'x'.repeat(43), password: body.password }],
    ] as const) {
      const res = await http.post(path).send(payload);
      expect(res.status, path).toBe(403);
      expect(res.body.error).toBe('password_auth_disabled');
    }
  });
});

describe('trava do papel do banco', () => {
  it('com o papel da aplicação, /health responde ok', async () => {
    await request(app.getHttpServer()).get('/health').expect(200);
  });
});
