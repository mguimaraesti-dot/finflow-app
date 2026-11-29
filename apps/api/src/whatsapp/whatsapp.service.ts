import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@finflow/db';
import { detectCommand, detectSpace, findSpace, formatBRL, parseEntryMessage, spokenNumbersToDigits, todayIn, type ParsedMessage, type SpaceRef } from '@finflow/shared';
import { AccountsService } from '../accounts/accounts.service';
import { AuditService } from '../common/audit.service';
import { PrismaService } from '../common/prisma.service';
import { APP_CONFIG, type AppConfig } from '../config';
import { TransactionsService } from '../transactions/transactions.service';
import { requireWorkspace, requireWriter } from '../workspaces/workspaces.service';
import { Transcriber } from './transcriber';
import { WhatsappSender } from './whatsapp.sender';

const CODE_TTL_MINUTES = 15;
const UNDO_WINDOW_HOURS = 24;

/** Formato do webhook da Cloud API (só os campos usados). */
export interface WebhookPayload {
  object?: string;
  entry?: {
    changes?: {
      field?: string;
      value?: {
        metadata?: { phone_number_id?: string };
        messages?: { id?: string; from?: string; type?: string; text?: { body?: string }; audio?: { id?: string; mime_type?: string } }[];
        statuses?: { status?: string; errors?: { code?: number; title?: string }[] }[];
      };
    }[];
  }[];
}

export type Outcome = 'entry' | 'command' | 'error' | 'unlinked' | 'unsupported';
interface Result {
  reply: string;
  outcome: Outcome;
  userId?: string;
  transactionId?: string;
}

export const HELP = [
  'Mande o gasto ou o recebimento numa linha, por exemplo:',
  '• *Combustível 100*',
  '• *Mercado 85,90 ontem*',
  '• *Netflix 55,90 nubank* (escolhe a conta)',
  '• *Dentista 200 05/12* (data futura fica pendente)',
  '• *Salário 5000* ou *Reembolso 80 receita*',
  '• *Mercado 85 casal* (lança no espaço Casal)',
  '',
  'Também entendo *saldo* (ou *saldo casal*), *usar casal* / *usar pessoal* (muda o espaço padrão), *desfazer* (apaga o último lançamento) e *ajuda*.',
].join('\n');

function maskPhone(phone: string) {
  return `+${phone.slice(0, 2)} ••••• ${phone.slice(-4)}`;
}

function shortDate(iso: string, today: string) {
  const label = `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  return iso === today ? `hoje (${label})` : label;
}

@Injectable()
export class WhatsappService {
  private readonly log = new Logger('WhatsApp');

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionsService,
    private readonly accounts: AccountsService,
    private readonly audit: AuditService,
    private readonly sender: WhatsappSender,
    private readonly transcriber: Transcriber,
  ) {}

  get enabled() {
    const c = this.config;
    return Boolean(c.WHATSAPP_ACCESS_TOKEN && c.WHATSAPP_PHONE_NUMBER_ID && c.WHATSAPP_APP_SECRET && c.WHATSAPP_VERIFY_TOKEN);
  }

  get verifyToken() {
    return this.config.WHATSAPP_VERIFY_TOKEN;
  }

  // ---------- Pessoa logada no FinFlow ----------

  async status(userId: string) {
    const link = await this.prisma.client.whatsappLink.findUnique({ where: { userId } });
    const destination = link
      ? await this.prisma.asUser(userId, async (tx) => {
          const ws = await tx.workspace.findUnique({ where: { id: link.workspaceId }, select: { id: true, name: true } });
          const acc = link.accountId
            ? await tx.account.findFirst({ where: { id: link.accountId, workspaceId: link.workspaceId, archivedAt: null }, select: { id: true, name: true } })
            : null;
          return { workspace: ws, account: acc };
        })
      : null;
    return {
      enabled: this.enabled,
      number: this.config.WHATSAPP_DISPLAY_NUMBER ?? null,
      link: link
        ? { phone: maskPhone(link.phone), since: link.createdAt, workspace: destination?.workspace ?? null, account: destination?.account ?? null }
        : null,
    };
  }

  private async checkDestination(userId: string, workspaceId: string, accountId: string | null) {
    await this.prisma.asUser(userId, async (tx) => {
      await requireWriter(tx, workspaceId);
      if (accountId) {
        const acc = await tx.account.findFirst({ where: { id: accountId, workspaceId, archivedAt: null }, select: { id: true } });
        if (!acc) throw new BadRequestException({ error: 'invalid_account', message: 'Conta não encontrada neste espaço' });
      }
    });
  }

  async createCode(userId: string, workspaceId: string, accountId: string | null) {
    await this.checkDestination(userId, workspaceId, accountId);
    await this.prisma.client.whatsappCode.deleteMany({ where: { OR: [{ userId }, { expiresAt: { lt: new Date() } }] } });
    const expiresAt = new Date(Date.now() + CODE_TTL_MINUTES * 60_000);
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      try {
        await this.prisma.client.whatsappCode.create({ data: { code, userId, workspaceId, accountId, expiresAt } });
        return { code, expiresAt };
      } catch (e) {
        if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
      }
    }
    throw new Error('não foi possível gerar um código livre');
  }

  async updateDestination(userId: string, workspaceId: string, accountId: string | null) {
    const link = await this.prisma.client.whatsappLink.findUnique({ where: { userId } });
    if (!link) throw new NotFoundException({ error: 'not_linked', message: 'WhatsApp não conectado' });
    await this.checkDestination(userId, workspaceId, accountId);
    await this.prisma.client.whatsappLink.update({ where: { userId }, data: { workspaceId, accountId, lastTransactionId: null, lastAt: null } });
    return this.status(userId);
  }

  async unlink(userId: string) {
    const link = await this.prisma.client.whatsappLink.findUnique({ where: { userId } });
    if (!link) return;
    // Auditoria grava dentro do contexto do usuário (RLS de audit_logs).
    await this.prisma.asUser(userId, async (tx) => {
      await tx.whatsappLink.delete({ where: { userId } });
      await this.audit.log(tx, { actorId: userId, workspaceId: link.workspaceId, entity: 'whatsapp_link', entityId: link.id, action: 'unlink' });
    });
  }

  /**
   * Garante que a Meta envie as mensagens do número para este app: inscreve o app na conta do
   * WhatsApp (sem desvio de URL) e devolve como estava antes e como ficou.
   */
  async metaCheck() {
    const before = await this.sender.subscriptions();
    const result = await this.sender.subscribe();
    const after = await this.sender.subscriptions();
    this.log.log(`inscrição na Meta: antes=${JSON.stringify(before)} resultado=${JSON.stringify(result)} depois=${JSON.stringify(after)}`);
    return { before, result, after };
  }

  // ---------- Webhook da Meta ----------

  /** Confere o cabeçalho X-Hub-Signature-256 (HMAC-SHA256 do corpo com a chave secreta do app). */
  validSignature(raw: Buffer | undefined, header: string | undefined): boolean {
    const secret = this.config.WHATSAPP_APP_SECRET;
    if (!secret || !raw || !header?.startsWith('sha256=')) return false;
    const expected = createHmac('sha256', secret).update(raw).digest();
    const given = Buffer.from(header.slice(7), 'hex');
    return given.length === expected.length && timingSafeEqual(given, expected);
  }

  async handle(payload: WebhookPayload): Promise<void> {
    if (payload.object !== 'whatsapp_business_account') return;
    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        if (change.field !== 'messages' || !change.value) continue;
        // Só o número configurado; status de entrega e outros eventos são ignorados.
        if (change.value.metadata?.phone_number_id !== this.config.WHATSAPP_PHONE_NUMBER_ID) continue;
        // Falhas de entrega da Meta (ex.: 130497, número de teste dos EUA para celular do Brasil).
        for (const st of change.value.statuses ?? []) {
          if (st.status === 'failed') {
            const err = st.errors?.[0];
            this.log.warn(`entrega falhou: code=${err?.code ?? '?'} ${err?.title ?? ''}`.trim());
          }
        }
        for (const msg of change.value.messages ?? []) {
          if (!msg.id || !msg.from || !/^\d{8,15}$/.test(msg.from)) continue;
          if (!(await this.firstTime(msg.id))) continue;
          let body = msg.type === 'text' ? (msg.text?.body ?? '').slice(0, 500) : null;
          let result: Result;
          try {
            if (msg.type === 'audio') {
              const heard = await this.listen(msg.from, msg.audio?.id, msg.audio?.mime_type);
              body = heard.text ? `🎤 ${heard.text}` : '[áudio]';
              result = heard.text ? await this.reply(msg.from, heard.text) : { reply: heard.reply!, outcome: heard.outcome! };
            } else {
              result = body
                ? await this.reply(msg.from, body)
                : { reply: 'Por enquanto eu entendo texto e áudio. Ex.: *Combustível 100*', outcome: 'unsupported' };
            }
          } catch (e) {
            this.log.error(`falha ao processar mensagem: ${(e as Error).message}`);
            result = { reply: 'Não consegui registrar agora. Tente de novo em instantes.', outcome: 'error' };
          }
          if (!result.userId) result.userId = (await this.prisma.client.whatsappLink.findUnique({ where: { phone: msg.from }, select: { userId: true } }))?.userId;
          // Só guarda o texto de quem tem conta ligada: número desconhecido fica sem histórico.
          await this.prisma.client.whatsappInbox.update({
            where: { messageId: msg.id },
            data: result.userId
              ? { userId: result.userId, body: body ?? `[${msg.type ?? 'mensagem'}]`, outcome: result.outcome, reply: result.reply, transactionId: result.transactionId ?? null }
              : { outcome: result.outcome },
          });
          await this.sender.send(msg.from, result.reply);
        }
      }
    }
  }

  /** Áudio → texto. Só transcreve para números conectados (não gasta cota com desconhecidos). */
  private async listen(phone: string, mediaId: string | undefined, mime: string | undefined): Promise<{ text?: string; reply?: string; outcome?: Outcome }> {
    if (!this.transcriber.enabled) return { reply: 'Ainda não entendo áudio. Mande por texto, ex.: *Combustível 100*', outcome: 'unsupported' };
    const linked = await this.prisma.client.whatsappLink.findUnique({ where: { phone }, select: { id: true } });
    if (!linked) {
      return { reply: 'Este número ainda não está conectado ao FinFlow. No FinFlow, abra *WhatsApp* no menu, gere o código e mande aqui: *vincular 123456*.', outcome: 'unlinked' };
    }
    if (!mediaId) this.log.error('áudio recebido sem id de mídia');
    const media = mediaId ? await this.sender.downloadMedia(mediaId) : null;
    if (!media) return { reply: 'Não consegui baixar o áudio. Tente de novo ou mande por texto.', outcome: 'error' };
    const text = await this.transcriber.transcribe(media.data, mime ?? media.mimeType);
    if (!text) return { reply: 'Não consegui entender o áudio. Tente de novo ou mande por texto.', outcome: 'error' };
    return { text: spokenNumbersToDigits(text).slice(0, 500) };
  }

  /** A Meta pode reenviar o mesmo evento: cada mensagem é processada uma única vez. */
  private async firstTime(messageId: string): Promise<boolean> {
    // Histórico curto: 60 dias bastam para conferir e evitar reprocessamento.
    await this.prisma.client.whatsappInbox.deleteMany({ where: { receivedAt: { lt: new Date(Date.now() - 60 * 86_400_000) } } });
    const inserted = await this.prisma.client.$executeRaw`
      INSERT INTO whatsapp_inbox (message_id) VALUES (${messageId}) ON CONFLICT DO NOTHING`;
    return inserted === 1;
  }

  private async reply(phone: string, text: string): Promise<Result> {
    const cmd = detectCommand(text);
    if (cmd.type === 'link') {
      const reply = await this.link(phone, cmd.code);
      return { reply, outcome: reply.startsWith('✅') ? 'command' : 'error' };
    }

    const link = await this.prisma.client.whatsappLink.findUnique({ where: { phone } });
    if (!link) {
      return {
        reply: 'Este número ainda não está conectado ao FinFlow. No FinFlow, abra *WhatsApp* no menu, gere o código e mande aqui: *vincular 123456*.',
        outcome: 'unlinked',
      };
    }
    const base = { userId: link.userId };
    if (cmd.type === 'help') return { ...base, reply: HELP, outcome: 'command' };
    if (cmd.type === 'undo') return { ...base, reply: await this.undo(link), outcome: 'command' };
    const spaces = await this.spaces(link.userId);
    if (cmd.type === 'balance') {
      const target = cmd.space ? findSpace(cmd.space, spaces) : null;
      if (cmd.space && !target) return { ...base, reply: this.unknownSpace(cmd.space, spaces), outcome: 'error' };
      return { ...base, reply: await this.balance(link.userId, target?.id ?? link.workspaceId, spaces), outcome: 'command' };
    }
    if (cmd.type === 'useSpace') {
      const target = findSpace(cmd.space, spaces);
      if (!target) return { ...base, reply: this.unknownSpace(cmd.space, spaces), outcome: 'error' };
      await this.prisma.client.whatsappLink.update({ where: { id: link.id }, data: { workspaceId: target.id, accountId: null } });
      return { ...base, reply: `👍 Pronto: a partir de agora os lançamentos vão para *${target.name}*.`, outcome: 'command' };
    }
    return { ...base, ...(await this.entry(link, text, spaces)) };
  }

  /** Espaços em que a pessoa pode lançar (dono ou editor). */
  private async spaces(userId: string): Promise<SpaceRef[]> {
    const rows = await this.prisma.asUser(userId, (tx) =>
      tx.membership.findMany({
        where: { userId, role: { in: ['owner', 'editor'] } },
        select: { workspace: { select: { id: true, name: true, type: true } } },
        orderBy: { createdAt: 'asc' },
      }),
    );
    return rows.map((r) => ({ id: r.workspace.id, name: r.workspace.name, type: r.workspace.type as SpaceRef['type'] }));
  }

  private unknownSpace(word: string, spaces: SpaceRef[]) {
    return `Não achei o espaço "${word}". Seus espaços: ${spaces.map((s) => `*${s.name}*`).join(', ')}.`;
  }

  /** Últimas mensagens da pessoa, com o estado atual do lançamento criado. */
  async history(userId: string) {
    const rows = await this.prisma.client.whatsappInbox.findMany({
      where: { userId },
      orderBy: { receivedAt: 'desc' },
      take: 30,
      select: { messageId: true, receivedAt: true, body: true, outcome: true, reply: true, transactionId: true },
    });
    const ids = rows.flatMap((r) => (r.transactionId ? [r.transactionId] : []));
    const txs = ids.length
      ? await this.prisma.asUser(userId, (tx) =>
          tx.transaction.findMany({ where: { id: { in: ids } }, select: { id: true, workspaceId: true, competenceDate: true, deletedAt: true } }),
        )
      : [];
    const byId = new Map(txs.map((t) => [t.id, t]));
    return rows.map((r) => {
      const t = r.transactionId ? byId.get(r.transactionId) : undefined;
      return {
        id: r.messageId,
        at: r.receivedAt,
        body: r.body,
        outcome: r.outcome,
        reply: r.reply,
        transaction: t ? { id: t.id, workspaceId: t.workspaceId, date: t.competenceDate.toISOString().slice(0, 10), deleted: t.deletedAt !== null } : null,
      };
    });
  }

  private async link(phone: string, code: string): Promise<string> {
    const found = await this.prisma.client.whatsappCode.findUnique({ where: { code } });
    if (!found || found.expiresAt < new Date()) return 'Código inválido ou vencido. Gere um novo no FinFlow, em *WhatsApp*.';
    const other = await this.prisma.client.whatsappLink.findUnique({ where: { phone } });
    if (other && other.userId !== found.userId) {
      return 'Este número já está conectado a outra pessoa no FinFlow. Ela precisa desconectar antes.';
    }
    const ws = await this.prisma.asUser(found.userId, async (tx) => {
      const ws = await requireWorkspace(tx, found.workspaceId);
      const saved = await tx.whatsappLink.upsert({
        where: { userId: found.userId },
        create: { userId: found.userId, phone, workspaceId: found.workspaceId, accountId: found.accountId },
        update: { phone, workspaceId: found.workspaceId, accountId: found.accountId, lastTransactionId: null, lastAt: null },
      });
      await tx.whatsappCode.delete({ where: { code } });
      await this.audit.log(tx, { actorId: found.userId, workspaceId: found.workspaceId, entity: 'whatsapp_link', entityId: saved.id, action: 'link' });
      return ws;
    });
    return `✅ WhatsApp conectado ao espaço *${ws.name}*.\n\n${HELP}`;
  }

  private async undo(link: { userId: string; workspaceId: string; lastTransactionId: string | null; lastAt: Date | null }): Promise<string> {
    if (!link.lastTransactionId || !link.lastAt || Date.now() - link.lastAt.getTime() > UNDO_WINDOW_HOURS * 3_600_000) {
      return 'Não há lançamento recente feito por aqui para desfazer.';
    }
    const id = link.lastTransactionId;
    let description = 'lançamento';
    try {
      // O último lançamento pode ter ido para outro espaço ("... casal").
      const where = await this.prisma.asUser(link.userId, (tx) => tx.transaction.findUnique({ where: { id }, select: { workspaceId: true } }));
      const ws = where?.workspaceId ?? link.workspaceId;
      const t = await this.transactions.get(link.userId, ws, id);
      description = `${t.description} · ${formatBRL(t.amount)}`;
      await this.transactions.remove(link.userId, ws, id, 'this');
    } catch (e) {
      if (!(e instanceof NotFoundException)) throw e;
    }
    await this.prisma.client.whatsappLink.update({ where: { userId: link.userId }, data: { lastTransactionId: null, lastAt: null } });
    return `↩️ Desfeito: ${description}.`;
  }

  private async balance(userId: string, workspaceId: string, spaces: SpaceRef[] = []): Promise<string> {
    const list = await this.accounts.list(userId, workspaceId, {});
    const spaceName = spaces.length > 1 ? spaces.find((x) => x.id === workspaceId)?.name : undefined;
    if (list.length === 0) return 'Você ainda não tem contas cadastradas no FinFlow.';
    const total = list.filter((a) => a.includeInTotal).reduce((s, a) => s + a.currentBalance, 0);
    const lines = list.map((a) => `• ${a.name}: ${formatBRL(a.currentBalance)}`);
    return [`💰 *Saldo geral${spaceName ? ` (${spaceName})` : ''}: ${formatBRL(total)}*`, '', ...lines].join('\n');
  }

  private async entry(
    link: { id: string; userId: string; workspaceId: string; accountId: string | null },
    message: string,
    spaces: SpaceRef[],
  ): Promise<{ reply: string; outcome: Outcome; transactionId?: string }> {
    // "Mercado 85 casal": o espaço citado vale só para esta mensagem; sem citar, vai para o padrão.
    const { space: mentioned, text } = detectSpace(message, spaces);
    const workspaceId = mentioned?.id ?? link.workspaceId;
    const ctx = await this.prisma.asUser(link.userId, async (tx) => {
      const ws = await requireWorkspace(tx, workspaceId);
      const [categories, accounts] = await Promise.all([
        tx.category.findMany({ where: { workspaceId, archivedAt: null }, select: { id: true, name: true, kind: true }, orderBy: { createdAt: 'asc' } }),
        tx.account.findMany({ where: { workspaceId, archivedAt: null }, select: { id: true, name: true, type: true }, orderBy: { createdAt: 'asc' } }),
      ]);
      return { today: todayIn(ws.timezone), categories, accounts, spaceName: ws.name };
    });

    const parsed = parseEntryMessage(text, ctx);
    if (!parsed.ok) {
      if (parsed.reason === 'date_invalid') return { reply: 'Essa data não existe. Use, por exemplo, *05/12* ou *ontem*.', outcome: 'error' };
      return { reply: `Não encontrei o valor nessa mensagem.\n\n${HELP}`, outcome: 'error' };
    }
    const p: ParsedMessage = parsed.data;
    const account =
      ctx.accounts.find((a) => a.id === p.accountId) ??
      (workspaceId === link.workspaceId ? ctx.accounts.find((a) => a.id === link.accountId) : undefined) ??
      ctx.accounts.find((a) => a.type === 'checking') ??
      ctx.accounts[0];
    if (!account) return { reply: `Cadastre uma conta no espaço *${ctx.spaceName}* antes de lançar pelo WhatsApp.`, outcome: 'error' };

    const created = await this.transactions.create(
      link.userId,
      workspaceId,
      {
        kind: p.kind,
        amount: p.amount,
        description: p.description,
        date: p.date,
        accountId: account.id,
        categoryId: p.categoryId,
        paid: p.paid,
        ignored: false,
        repeat: { type: 'none' },
      },
      undefined,
      'whatsapp',
    );
    await this.prisma.client.whatsappLink.update({ where: { id: link.id }, data: { lastTransactionId: created.id, lastAt: new Date() } });

    const isIncome = p.kind === 'income';
    const status = isIncome ? (p.paid ? 'recebida' : 'a receber') : p.paid ? 'paga' : 'a pagar';
    const reply = [
      `✅ ${isIncome ? 'Receita' : 'Despesa'} lançada`,
      `*${p.description}* · ${isIncome ? '' : '-'}${formatBRL(p.amount)}`,
      `${spaces.length > 1 ? `${ctx.spaceName} · ` : ''}${p.categoryName ?? 'Sem categoria'} · ${account.name} · ${shortDate(p.date, ctx.today)} · ${status}`,
      '',
      'Errou? Responda *desfazer*.',
    ].join('\n');
    return { reply, outcome: 'entry', transactionId: created.id };
  }
}
