import { createHmac } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Transcriber } from '../src/whatsapp/transcriber';
import { WhatsappSender } from '../src/whatsapp/whatsapp.sender';
import { api, appRole, owner, registerUser, resetDatabase, startApp, type TestUser } from './helpers';

const SECRET = 'app-secret-app-secret-123';
const PHONE_ID = '123456789012345';
const VERIFY = 'verify-token-verify-token';

let app: INestApplication;
let sent: { to: string; body: string }[];
let seq = 0;
const heard: Record<string, string> = {
  '101': 'Gastei cinquenta reais no mercado ontem.',
  '102': 'Hmm.',
};

beforeAll(async () => {
  ({ app } = await startApp({
    WHATSAPP_ACCESS_TOKEN: 'token-token-token-token-token',
    WHATSAPP_PHONE_NUMBER_ID: PHONE_ID,
    WHATSAPP_APP_SECRET: SECRET,
    WHATSAPP_VERIFY_TOKEN: VERIFY,
    WHATSAPP_DISPLAY_NUMBER: '+1 555 000 0000',
    GROQ_API_KEY: 'gsk_test_test_test_test_test',
  }));
  // Áudio: a mídia da Meta e a Groq também são simuladas.
  vi.spyOn(app.get(WhatsappSender), 'downloadMedia').mockImplementation(async (id: string) =>
    id === '999' ? null : { data: Buffer.from(id), mimeType: 'audio/ogg; codecs=opus' },
  );
  vi.spyOn(app.get(Transcriber), 'transcribe').mockImplementation(async (audio: Buffer) => heard[audio.toString()] ?? null);
  // Nada sai para a Meta nos testes: as respostas ficam registradas aqui.
  vi.spyOn(app.get(WhatsappSender), 'send').mockImplementation(async (to: string, body: string) => {
    sent.push({ to, body });
    return true;
  });
});
beforeEach(async () => {
  await resetDatabase();
  sent = [];
});
afterAll(async () => {
  await app.close();
  await owner.$disconnect();
  await appRole.$disconnect();
});

function payload(from: string, text: string, id = `wamid.${++seq}`, phoneId = PHONE_ID) {
  return JSON.stringify({
    object: 'whatsapp_business_account',
    entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: phoneId }, messages: [{ id, from, type: 'text', text: { body: text } }] } }] }],
  });
}

function post(raw: string, secret = SECRET) {
  const sig = 'sha256=' + createHmac('sha256', secret).update(raw).digest('hex');
  return request(app.getHttpServer()).post('/whatsapp/webhook').set('content-type', 'application/json').set('x-hub-signature-256', sig).send(raw);
}

async function say(from: string, text: string) {
  sent = [];
  await post(payload(from, text)).expect(200);
  expect(sent).toHaveLength(1);
  expect(sent[0]!.to).toBe(from);
  return sent[0]!.body;
}

async function account(user: TestUser, name: string, type = 'checking') {
  const res = await api(app, user).post(`/workspaces/${user.personalId}/accounts`, { name, type, initialBalance: 100000 }).expect(201);
  return res.body.id as string;
}

async function connect(user: TestUser, phone: string, accountId: string | null = null) {
  const res = await api(app, user).post('/me/whatsapp/code', { workspaceId: user.personalId, accountId }).expect(201);
  expect(res.body.code).toMatch(/^\d{6}$/);
  const reply = await say(phone, `vincular ${res.body.code}`);
  expect(reply).toContain('conectado');
}

describe('webhook do WhatsApp', () => {
  it('verificação da Meta devolve o desafio só com o token certo', async () => {
    const q = (token: string) => `/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=abc123`;
    const ok = await request(app.getHttpServer()).get(q(VERIFY)).expect(200);
    expect(ok.text).toBe('abc123');
    await request(app.getHttpServer()).get(q('errado')).expect(403);
  });

  it('recusa chamada sem assinatura válida', async () => {
    await post(payload('5511999990000', 'Combustível 100'), 'outra-chave-outra-chave').expect(403);
    await request(app.getHttpServer()).post('/whatsapp/webhook').send(payload('5511999990000', 'oi')).expect(403);
    expect(sent).toEqual([]);
  });

  it('número não conectado recebe instruções e nada é gravado', async () => {
    const reply = await say('5511999990000', 'Combustível 100');
    expect(reply).toContain('não está conectado');
    expect(await owner.transaction.count()).toBe(0);
  });

  it('conecta com o código e lança "Combustível 100" como despesa de Transporte', async () => {
    const ana = await registerUser(app, 'Ana');
    const acc = await account(ana, 'Nubank');
    await connect(ana, '5511988887777');

    const reply = await say('5511988887777', 'Combustível 100');
    expect(reply).toContain('Despesa lançada');
    expect(reply).toContain('*Combustível* · -R$');
    expect(reply).toContain('Transporte · Nubank');

    const rows = await owner.transaction.findMany({ include: { category: true } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'expense', amountCents: 10000n, description: 'Combustível', accountId: acc, status: 'paid', source: 'whatsapp', createdBy: ana.id });
    expect(rows[0]!.category?.name).toBe('Transporte');

    const status = await api(app, ana).get('/me/whatsapp').expect(200);
    expect(status.body.link.phone).toBe('+55 ••••• 7777');
  });

  it('receita, conta pelo nome, desfazer e saldo', async () => {
    const ana = await registerUser(app, 'Ana');
    await account(ana, 'Itaú');
    const nu = await account(ana, 'Nubank', 'digital');
    await connect(ana, '5511988887777');

    expect(await say('5511988887777', 'Salário 5000 nubank')).toContain('Receita lançada');
    const income = await owner.transaction.findFirstOrThrow({ where: { kind: 'income' } });
    expect(income.accountId).toBe(nu);

    expect(await say('5511988887777', 'desfazer')).toContain('Desfeito: Salário');
    expect((await owner.transaction.findFirstOrThrow({ where: { id: income.id } })).deletedAt).not.toBeNull();
    expect(await say('5511988887777', 'desfazer')).toContain('Não há lançamento');

    expect(await say('5511988887777', 'saldo')).toContain('Saldo geral: R$ 2.000,00');
  });

  it('mensagem repetida pela Meta é processada uma vez só', async () => {
    const ana = await registerUser(app, 'Ana');
    await account(ana, 'Nubank');
    await connect(ana, '5511988887777');
    const raw = payload('5511988887777', 'Mercado 50', 'wamid.repetida');
    await post(raw).expect(200);
    await post(raw).expect(200);
    expect(await owner.transaction.count()).toBe(1);
  });

  it('ignora eventos de outro número da Meta', async () => {
    await post(payload('5511999990000', 'Combustível 100', 'wamid.x', '999')).expect(200);
    expect(sent).toEqual([]);
  });

  it('código vencido ou de outra pessoa não conecta; número já usado por outra pessoa é recusado', async () => {
    const ana = await registerUser(app, 'Ana');
    const bruno = await registerUser(app, 'Bruno');
    expect(await say('5511900001111', 'vincular 000000')).toContain('inválido');

    await connect(ana, '5511988887777');
    const code = await api(app, bruno).post('/me/whatsapp/code', { workspaceId: bruno.personalId }).expect(201);
    expect(await say('5511988887777', `vincular ${code.body.code}`)).toContain('outra pessoa');
  });

  it('não deixa gerar código para espaço de outra pessoa', async () => {
    const ana = await registerUser(app, 'Ana');
    const bruno = await registerUser(app, 'Bruno');
    await api(app, bruno).post('/me/whatsapp/code', { workspaceId: ana.personalId }).expect(404);
  });

  it('desconectar faz o número parar de lançar', async () => {
    const ana = await registerUser(app, 'Ana');
    await account(ana, 'Nubank');
    await connect(ana, '5511988887777');
    await api(app, ana).delete('/me/whatsapp').expect(204);
    expect(await say('5511988887777', 'Combustível 100')).toContain('não está conectado');
    expect(await owner.transaction.count()).toBe(0);
  });

  it('histórico mostra o que foi entendido, inclusive sem resposta no WhatsApp', async () => {
    const ana = await registerUser(app, 'Ana');
    await account(ana, 'Nubank');
    await say('5511900002222', 'Mercado 30');
    await connect(ana, '5511988887777');
    await say('5511988887777', 'Combustível 100');
    await say('5511988887777', 'sem valor nenhum');
    await say('5511988887777', 'desfazer');

    const res = await api(app, ana).get('/me/whatsapp/messages').expect(200);
    const list = res.body as { body: string; outcome: string; reply: string; transaction: { deleted: boolean } | null }[];
    expect(list.map((m) => [m.body, m.outcome])).toEqual([
      ['desfazer', 'command'],
      ['sem valor nenhum', 'error'],
      ['Combustível 100', 'entry'],
      [expect.stringMatching(/^vincular \d{6}$/), 'command'],
    ]);
    expect(list[2]!.transaction?.deleted).toBe(true);
    expect(list[2]!.reply).toContain('Transporte');
    // Mensagem de número desconhecido não guarda texto de ninguém.
    expect(await owner.whatsappInbox.count({ where: { body: 'Mercado 30' } })).toBe(0);

    const bruno = await registerUser(app, 'Bruno');
    expect((await api(app, bruno).get('/me/whatsapp/messages').expect(200)).body).toEqual([]);
  });

  it('áudio: transcreve, converte números falados e lança', async () => {
    const ana = await registerUser(app, 'Ana');
    await account(ana, 'Nubank');
    await connect(ana, '5511988887777');
    const audio = (mediaId: string, id = `wamid.${++seq}`) =>
      JSON.stringify({
        object: 'whatsapp_business_account',
        entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: PHONE_ID }, messages: [{ id, from: '5511988887777', type: 'audio', audio: { id: mediaId, mime_type: 'audio/ogg; codecs=opus' } }] } }] }],
      });

    sent = [];
    await post(audio('101')).expect(200);
    expect(sent[0]!.body).toContain('Despesa lançada');
    const row = await owner.transaction.findFirstOrThrow({ include: { category: true } });
    expect(row).toMatchObject({ amountCents: 5000n, description: 'Mercado', source: 'whatsapp' });
    expect(row.category?.name).toBe('Supermercado');

    sent = [];
    await post(audio('102')).expect(200);
    expect(sent[0]!.body).toContain('Não encontrei o valor');
    sent = [];
    await post(audio('999')).expect(200);
    expect(sent[0]!.body).toContain('Não consegui baixar');

    const list = (await api(app, ana).get('/me/whatsapp/messages').expect(200)).body as { body: string; outcome: string }[];
    expect(list.slice(0, 3).map((m) => [m.body, m.outcome])).toEqual([
      ['[áudio]', 'error'],
      ['🎤 Hmm.', 'error'],
      ['🎤 Gastei 50 reais no mercado ontem.', 'entry'],
    ]);
  });

  it('áudio de número desconhecido não é baixado nem transcrito', async () => {
    const download = vi.mocked(app.get(WhatsappSender).downloadMedia);
    download.mockClear();
    sent = [];
    await post(JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: PHONE_ID }, messages: [{ id: 'wamid.audio-x', from: '5511900003333', type: 'audio', audio: { id: '101' } }] } }] }],
    })).expect(200);
    expect(sent[0]!.body).toContain('não está conectado');
    expect(download).not.toHaveBeenCalled();
  });

  it('casal ou pessoal: espaço citado na mensagem, padrão com "usar", saldo e desfazer no espaço certo', async () => {
    const ana = await registerUser(app, 'Ana');
    await account(ana, 'Nubank');
    const casal = (await api(app, ana).post('/workspaces', { name: 'Casal' }).expect(201)).body.id as string;
    await api(app, ana).post(`/workspaces/${casal}/accounts`, { name: 'Conjunta', type: 'checking', initialBalance: 50000 }).expect(201);
    await connect(ana, '5511988887777');

    expect(await say('5511988887777', 'Mercado 85 casal')).toContain('Casal · Supermercado · Conjunta');
    const first = await owner.transaction.findFirstOrThrow({ where: { description: 'Mercado' } });
    expect(first.workspaceId).toBe(casal);

    expect(await say('5511988887777', 'Uber 23')).toContain('Pessoal · Transporte · Nubank');

    expect(await say('5511988887777', 'usar casal')).toContain('vão para *Casal*');
    expect(await say('5511988887777', 'Farmácia 30')).toContain('Casal · Saúde · Conjunta');
    expect(await say('5511988887777', 'Padaria 12 pessoal')).toContain('Pessoal · Alimentação · Nubank');

    // desfazer apaga no espaço onde o último lançamento foi parar (Pessoal), não no padrão (Casal).
    expect(await say('5511988887777', 'desfazer')).toContain('Desfeito: Padaria');
    expect((await owner.transaction.findFirstOrThrow({ where: { description: 'Padaria' } })).deletedAt).not.toBeNull();

    expect(await say('5511988887777', 'saldo pessoal')).toContain('Saldo geral (Pessoal): R$ 977,00');
    expect(await say('5511988887777', 'usar trabalho')).toContain('Não achei o espaço');
  });
});
