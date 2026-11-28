import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { fromIsoDate, toCents, toIsoDate, type Tx } from '@finflow/db';
import { monthRange, todayIn, type AdjustBalanceInput, type CreateAccountInput, type UpdateAccountInput } from '@finflow/shared';
import { AuditService } from '../common/audit.service';
import { PrismaService } from '../common/prisma.service';
import { requireWorkspace, requireWriter } from '../workspaces/workspaces.service';

interface MonthBalance {
  account_id: string;
  paid_cents: bigint;
  all_cents: bigint;
}

@Injectable()
export class AccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Contas com saldo atual e previsto (todas as datas). Com `month`, também o saldo no fim daquele
   * mês: só o pago até lá (`monthEndBalance`) e pago + pendente até lá (`monthEndProjected`).
   */
  list(userId: string, workspaceId: string, opts: { month?: string; archived?: boolean } = {}) {
    return this.prisma.asUser(userId, async (tx) => {
      await requireWorkspace(tx, workspaceId);
      const accounts = await tx.account.findMany({
        where: { workspaceId, archivedAt: opts.archived ? { not: null } : null },
        orderBy: { createdAt: 'asc' },
      });
      const balances = await tx.$queryRaw<
        { account_id: string; current_balance_cents: bigint; projected_balance_cents: bigint }[]
      >`SELECT account_id, current_balance_cents, projected_balance_cents FROM account_balances WHERE workspace_id = ${workspaceId}::uuid`;
      const byId = new Map(balances.map((b) => [b.account_id, b]));
      let monthEnd = new Map<string, MonthBalance>();
      if (opts.month) {
        const { to } = monthRange(opts.month);
        const rows = await tx.$queryRaw<MonthBalance[]>`
          SELECT a.id AS account_id,
            a.initial_balance_cents + coalesce(sum(CASE
              WHEN t.kind IN ('income', 'transfer_in', 'adjustment') THEN t.amount_cents
              WHEN t.kind IN ('expense', 'transfer_out', 'invoice_payment') THEN -t.amount_cents ELSE 0 END)
              FILTER (WHERE t.status = 'paid'), 0) AS paid_cents,
            a.initial_balance_cents + coalesce(sum(CASE
              WHEN t.kind IN ('income', 'transfer_in', 'adjustment') THEN t.amount_cents
              WHEN t.kind IN ('expense', 'transfer_out', 'invoice_payment') THEN -t.amount_cents ELSE 0 END), 0) AS all_cents
          FROM accounts a
          LEFT JOIN transactions t ON t.account_id = a.id AND t.workspace_id = a.workspace_id
            AND t.deleted_at IS NULL AND NOT t.ignored AND t.competence_date <= ${to}::date
          WHERE a.workspace_id = ${workspaceId}::uuid
          GROUP BY a.id`;
        monthEnd = new Map(rows.map((r) => [r.account_id, r]));
      }
      return accounts.map((a) => {
        const m = monthEnd.get(a.id);
        return {
          id: a.id,
          name: a.name,
          type: a.type,
          color: a.color,
          includeInTotal: a.includeInTotal,
          archived: a.archivedAt !== null,
          openingDate: toIsoDate(a.openingDate),
          initialBalance: toCents(a.initialBalanceCents),
          currentBalance: toCents(byId.get(a.id)?.current_balance_cents ?? a.initialBalanceCents),
          projectedBalance: toCents(byId.get(a.id)?.projected_balance_cents ?? a.initialBalanceCents),
          ...(m ? { monthEndBalance: toCents(m.paid_cents), monthEndProjected: toCents(m.all_cents) } : {}),
        };
      });
    });
  }

  create(userId: string, workspaceId: string, input: CreateAccountInput) {
    return this.prisma.asUser(userId, async (tx) => {
      await requireWriter(tx, workspaceId);
      const account = await tx.account.create({
        data: {
          workspaceId,
          name: input.name,
          type: input.type,
          initialBalanceCents: BigInt(input.initialBalance),
          ...(input.openingDate ? { openingDate: fromIsoDate(input.openingDate) } : {}),
          color: input.color ?? null,
          includeInTotal: input.includeInTotal,
          createdBy: userId,
        },
      });
      await this.audit.log(tx, { actorId: userId, workspaceId, entity: 'account', entityId: account.id, action: 'create', after: account });
      return { id: account.id, name: account.name, type: account.type };
    });
  }

  update(userId: string, workspaceId: string, id: string, input: UpdateAccountInput) {
    return this.prisma.asUser(userId, async (tx) => {
      await requireWriter(tx, workspaceId);
      const before = await this.find(tx, workspaceId, id);
      await tx.account.update({
        where: { id },
        data: {
          ...(input.name !== undefined && { name: input.name }),
          ...(input.type !== undefined && { type: input.type }),
          ...(input.initialBalance !== undefined && { initialBalanceCents: BigInt(input.initialBalance) }),
          ...(input.openingDate !== undefined && { openingDate: fromIsoDate(input.openingDate) }),
          ...(input.color !== undefined && { color: input.color }),
          ...(input.includeInTotal !== undefined && { includeInTotal: input.includeInTotal }),
        },
      });
      await this.audit.log(tx, { actorId: userId, workspaceId, entity: 'account', entityId: id, action: 'update', before, after: input });
      return { id };
    });
  }

  /** Arquivar esconde a conta das listas e de novos lançamentos; o histórico continua. */
  setArchived(userId: string, workspaceId: string, id: string, archived: boolean) {
    return this.prisma.asUser(userId, async (tx) => {
      await requireWriter(tx, workspaceId);
      await this.find(tx, workspaceId, id, true);
      await tx.account.update({ where: { id }, data: { archivedAt: archived ? new Date() : null } });
      await this.audit.log(tx, { actorId: userId, workspaceId, entity: 'account', entityId: id, action: archived ? 'archive' : 'unarchive' });
      return { id, archived };
    });
  }

  adjust(userId: string, workspaceId: string, id: string, input: AdjustBalanceInput) {
    return this.prisma.asUser(userId, async (tx) => {
      await requireWriter(tx, workspaceId);
      await this.find(tx, workspaceId, id);
      const [row] = await tx.$queryRaw<{ current_balance_cents: bigint }[]>`
        SELECT current_balance_cents FROM account_balances WHERE account_id = ${id}::uuid AND workspace_id = ${workspaceId}::uuid`;
      const current = toCents(row?.current_balance_cents ?? 0n);
      const diff = input.balance - current;
      if (diff === 0) throw new BadRequestException({ error: 'nothing_to_adjust', message: 'O saldo já é esse' });
      const ws = await tx.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: { timezone: true } });
      const today = fromIsoDate(todayIn(ws.timezone));
      const t = await tx.transaction.create({
        data: {
          workspaceId,
          kind: 'adjustment',
          amountCents: BigInt(diff),
          description: 'Reajuste de saldo',
          competenceDate: today,
          dueDate: today,
          status: 'paid',
          paidAt: today,
          accountId: id,
          createdBy: userId,
        },
        select: { id: true },
      });
      await this.audit.log(tx, { actorId: userId, workspaceId, entity: 'account', entityId: id, action: 'adjust', before: { balance: current }, after: { balance: input.balance, transactionId: t.id } });
      return { id: t.id, difference: diff };
    });
  }

  private async find(tx: Tx, workspaceId: string, id: string, includeArchived = false) {
    const a = await tx.account.findFirst({ where: { id, workspaceId, ...(includeArchived ? {} : { archivedAt: null }) } });
    if (!a) throw new NotFoundException({ error: 'account_not_found' });
    return { name: a.name, type: a.type, initialBalance: toCents(a.initialBalanceCents), color: a.color, includeInTotal: a.includeInTotal };
  }
}
