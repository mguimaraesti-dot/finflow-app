import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { fromIsoDate, toIsoDate, type Tx } from '@finflow/db';
import { monthRange, type CopyBudgetsInput, type SetBudgetInput } from '@finflow/shared';
import { AuditService } from '../common/audit.service';
import { PrismaService } from '../common/prisma.service';
import { TransactionsService } from '../transactions/transactions.service';
import { requireWorkspace, requireWriter } from '../workspaces/workspaces.service';

const firstDay = (month: string) => fromIsoDate(`${month}-01`);

/**
 * Planejamento mensal: um valor por categoria de despesa de primeiro nível. O gasto é derivado
 * dos lançamentos do mês (pagos e pendentes, compras no cartão incluídas, subcategorias somadas
 * na mãe); nada de gasto é guardado.
 */
@Injectable()
export class BudgetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionsService,
  ) {}

  private async spentByCategory(tx: Tx, workspaceId: string, month: string) {
    const { from, to } = monthRange(month);
    await this.transactions.extendOpenRecurrences(tx, workspaceId, to);
    const rows = await tx.$queryRaw<{ category_id: string | null; spent: bigint }[]>`
      SELECT COALESCE(c.parent_id, c.id) AS category_id, SUM(t.amount_cents)::bigint AS spent
      FROM transactions t
      LEFT JOIN categories c ON c.workspace_id = t.workspace_id AND c.id = t.category_id
      WHERE t.workspace_id = ${workspaceId}::uuid AND t.deleted_at IS NULL AND NOT t.ignored AND t.kind = 'expense'
        AND t.competence_date BETWEEN ${from}::date AND ${to}::date
      GROUP BY 1`;
    return new Map(rows.map((r) => [r.category_id, Number(r.spent)]));
  }

  get(userId: string, workspaceId: string, month: string) {
    return this.prisma.asUser(userId, async (tx) => {
      await requireWorkspace(tx, workspaceId);
      const spent = await this.spentByCategory(tx, workspaceId, month);
      const [budgets, categories, previous] = await Promise.all([
        tx.budget.findMany({ where: { workspaceId, month: firstDay(month) } }),
        tx.category.findMany({ where: { workspaceId, kind: 'expense', parentId: null }, select: { id: true, name: true, icon: true, color: true, archivedAt: true } }),
        tx.budget.findFirst({ where: { workspaceId, month: { lt: firstDay(month) } }, orderBy: { month: 'desc' }, select: { month: true } }),
      ]);
      const byCat = new Map(categories.map((c) => [c.id, c]));
      const planned = new Map(budgets.map((b) => [b.categoryId, Number(b.amountCents)]));
      const present = (id: string) => {
        const c = byCat.get(id)!;
        return { id: c.id, name: c.name, icon: c.icon, color: c.color, archived: c.archivedAt !== null };
      };
      const items = budgets
        .filter((b) => byCat.has(b.categoryId))
        .map((b) => ({ category: present(b.categoryId), planned: Number(b.amountCents), spent: spent.get(b.categoryId) ?? 0 }))
        .sort((a, b) => b.planned - a.planned);
      // Categorias com gasto no mês e sem planejamento (inclui "sem categoria" com id nulo).
      const unplanned = [...spent.entries()]
        .filter(([id]) => !id || !planned.has(id))
        .map(([id, value]) => ({ category: id && byCat.has(id) ? present(id) : null, spent: value }))
        .sort((a, b) => b.spent - a.spent);
      const available = categories.filter((c) => !c.archivedAt && !planned.has(c.id)).map((c) => present(c.id));
      const totalPlanned = items.reduce((s, i) => s + i.planned, 0);
      const spentPlanned = items.reduce((s, i) => s + i.spent, 0);
      const spentTotal = [...spent.values()].reduce((s, v) => s + v, 0);
      return { month, items, unplanned, available, totals: { planned: totalPlanned, spentPlanned, spent: spentTotal }, copyFrom: previous ? toIsoDate(previous.month).slice(0, 7) : null };
    });
  }

  private async checkCategory(tx: Tx, workspaceId: string, categoryId: string) {
    const c = await tx.category.findFirst({ where: { id: categoryId, workspaceId }, select: { kind: true, parentId: true } });
    if (!c) throw new NotFoundException({ error: 'not_found', message: 'Categoria não encontrada' });
    if (c.kind !== 'expense' || c.parentId) {
      throw new BadRequestException({ error: 'invalid_category', message: 'O planejamento é feito em categorias principais de despesa' });
    }
  }

  set(userId: string, workspaceId: string, categoryId: string, input: SetBudgetInput) {
    return this.prisma.asUser(userId, async (tx) => {
      await requireWriter(tx, workspaceId);
      await this.checkCategory(tx, workspaceId, categoryId);
      const key = { workspaceId_month_categoryId: { workspaceId, month: firstDay(input.month), categoryId } };
      const before = await tx.budget.findUnique({ where: key });
      const after = await tx.budget.upsert({
        where: key,
        create: { workspaceId, categoryId, month: firstDay(input.month), amountCents: BigInt(input.amount), createdBy: userId },
        update: { amountCents: BigInt(input.amount) },
      });
      await this.audit.log(tx, { actorId: userId, workspaceId, entity: 'budget', entityId: after.id, action: before ? 'update' : 'create', before, after });
      return { ok: true };
    });
  }

  remove(userId: string, workspaceId: string, categoryId: string, month: string) {
    return this.prisma.asUser(userId, async (tx) => {
      await requireWriter(tx, workspaceId);
      const key = { workspaceId_month_categoryId: { workspaceId, month: firstDay(month), categoryId } };
      const before = await tx.budget.findUnique({ where: key });
      if (!before) throw new NotFoundException({ error: 'not_found', message: 'Planejamento não encontrado' });
      await tx.budget.delete({ where: key });
      await this.audit.log(tx, { actorId: userId, workspaceId, entity: 'budget', entityId: before.id, action: 'delete', before });
      return { ok: true };
    });
  }

  /** Copia os valores de `from` para `to`, sem sobrescrever o que já existe; ignora categorias arquivadas. */
  copy(userId: string, workspaceId: string, input: CopyBudgetsInput) {
    return this.prisma.asUser(userId, async (tx) => {
      await requireWriter(tx, workspaceId);
      const source = await tx.budget.findMany({ where: { workspaceId, month: firstDay(input.from), category: { archivedAt: null } } });
      const result = await tx.budget.createMany({
        data: source.map((b) => ({ workspaceId, categoryId: b.categoryId, month: firstDay(input.to), amountCents: b.amountCents, createdBy: userId })),
        skipDuplicates: true,
      });
      await this.audit.log(tx, { actorId: userId, workspaceId, entity: 'budget', action: 'copy', after: { ...input, copied: result.count } });
      return { copied: result.count };
    });
  }
}
