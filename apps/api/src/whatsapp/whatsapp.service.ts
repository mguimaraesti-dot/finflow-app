import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@finflow/db';
import { detectCommand, formatBRL, parseEntryMessage, todayIn, type ParsedMessage } from '@finflow/shared';
import { AccountsService } from '../accounts/accounts.service';
import { AuditService } from '../common/audit.service';
import { PrismaService } from '../common/prisma.service';
import { APP_CONFIG, type AppConfig } from '../config';
import { TransactionsService } from '../transactions/transactions.service';
import { requireWorkspace, requireWriter } from '../workspaces/workspaces.service';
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
        messages?: { id?: string; from?: string; type?: string; text?: { body?: string } }[];
      };
    }[];
  }[];
}

export const HELP = [
  'Mande o gasto ou o recebimento numa linha, por exemplo:',
  '• *Combustível 100*',
  '• *Mercado 85,90 ontem*',
  '• *Netflix 55,90 nubank* (escolhe a conta)',
  '• *Dentista 200 05/12* (data futura fica pendente)',
  '• *Salário 5000* ou *Reembolso 80 receita*',
  '',
  'Também entendo *saldo*, *desfazer* (apaga o último lançamento) e *ajuda*.',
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
        for (const msg of change.value.messages ?? []) {
          if (!msg.id || !msg.from || !/^\d{8,15}$/.test(msg.from)) continue;
          if (!(await this.firstTime(msg.id))) continue;
          let reply: string;
          try {
            reply =
              msg.type === 'text' && msg.text?.body
                ? await this.reply(msg.from, msg.text.body.slice(0, 500))
                : 'Por enquanto eu só entendo mensagens de texto. Ex.: *Combustível 100*';
          } catch (e) {
            this.log.error(`falha ao processar mensagem: ${(e as Error).message}`);
            reply = 'Não consegui registrar agora. Tente de novo em instantes.';
          }
          await this.sender.send(msg.from, reply);
        }
      }
    }
  }

  /** A Meta pode reenviar o mesmo evento: cada mensagem é processada uma única vez. */
  private async firstTime(messageId: string): Promise<boolean> {
    const inserted = await this.prisma.client.$executeRaw`
      INSERT INTO whatsapp_inbox (message_id) VALUES (${messageId}) ON CONFLICT DO NOTHING`;
    return inserted === 1;
  }

  private async reply(phone: string, text: string): Promise<string> {
    const cmd = detectCommand(text);
    if (cmd.type === 'link') return this.link(phone, cmd.code);

    const link = await this.prisma.client.whatsappLink.findUnique({ where: { phone } });
    if (!link) {
      return 'Este número ainda não está conectado ao FinFlow. No FinFlow, abra *WhatsApp* no menu, gere o código e mande aqui: *vincular 123456*.';
    }
    if (cmd.type === 'help') return HELP;
    if (cmd.type === 'undo') return this.undo(link);
    if (cmd.type === 'balance') return this.balance(link.userId, link.workspaceId);
    return this.entry(link, text);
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
      const t = await this.transactions.get(link.userId, link.workspaceId, id);
      description = `${t.description} · ${formatBRL(t.amount)}`;
      await this.transactions.remove(link.userId, link.workspaceId, id, 'this');
    } catch (e) {
      if (!(e instanceof NotFoundException)) throw e;
    }
    await this.prisma.client.whatsappLink.update({ where: { userId: link.userId }, data: { lastTransactionId: null, lastAt: null } });
    return `↩️ Desfeito: ${description}.`;
  }

  private async balance(userId: string, workspaceId: string): Promise<string> {
    const list = await this.accounts.list(userId, workspaceId, {});
    if (list.length === 0) return 'Você ainda não tem contas cadastradas no FinFlow.';
    const total = list.filter((a) => a.includeInTotal).reduce((s, a) => s + a.currentBalance, 0);
    const lines = list.map((a) => `• ${a.name}: ${formatBRL(a.currentBalance)}`);
    return [`💰 *Saldo geral: ${formatBRL(total)}*`, '', ...lines].join('\n');
  }

  private async entry(
    link: { id: string; userId: string; workspaceId: string; accountId: string | null },
    text: string,
  ): Promise<string> {
    const ctx = await this.prisma.asUser(link.userId, async (tx) => {
      const ws = await requireWorkspace(tx, link.workspaceId);
      const [categories, accounts] = await Promise.all([
        tx.category.findMany({ where: { workspaceId: link.workspaceId, archivedAt: null }, select: { id: true, name: true, kind: true }, orderBy: { createdAt: 'asc' } }),
        tx.account.findMany({ where: { workspaceId: link.workspaceId, archivedAt: null }, select: { id: true, name: true, type: true }, orderBy: { createdAt: 'asc' } }),
      ]);
      return { today: todayIn(ws.timezone), categories, accounts };
    });

    const parsed = parseEntryMessage(text, ctx);
    if (!parsed.ok) {
      if (parsed.reason === 'date_invalid') return 'Essa data não existe. Use, por exemplo, *05/12* ou *ontem*.';
      return `Não encontrei o valor nessa mensagem.\n\n${HELP}`;
    }
    const p: ParsedMessage = parsed.data;
    const account =
      ctx.accounts.find((a) => a.id === p.accountId) ??
      ctx.accounts.find((a) => a.id === link.accountId) ??
      ctx.accounts.find((a) => a.type === 'checking') ??
      ctx.accounts[0];
    if (!account) return 'Cadastre uma conta no FinFlow antes de lançar pelo WhatsApp.';

    const created = await this.transactions.create(
      link.userId,
      link.workspaceId,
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
    return [
      `✅ ${isIncome ? 'Receita' : 'Despesa'} lançada`,
      `*${p.description}* · ${isIncome ? '' : '-'}${formatBRL(p.amount)}`,
      `${p.categoryName ?? 'Sem categoria'} · ${account.name} · ${shortDate(p.date, ctx.today)} · ${status}`,
      '',
      'Errou? Responda *desfazer*.',
    ].join('\n');
  }
}
