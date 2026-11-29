import { Injectable } from '@nestjs/common';
import { monthRange, type ReportRange } from '@finflow/shared';
import { PrismaService } from '../common/prisma.service';
import { TransactionsService } from '../transactions/transactions.service';
import { requireWorkspace } from '../workspaces/workspaces.service';

const n = (v: bigint | number | null) => Number(v ?? 0);

/**
 * Relatórios derivados dos lançamentos; nada é guardado. Receitas e despesas contam por competência
 * (compras no cartão incluídas, pagamento de fatura e transferências fora). O saldo segue a mesma
 * regra da tela de contas: contas incluídas na soma, lançamentos até o fim de cada mês.
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionsService,
  ) {}

  monthly(userId: string, workspaceId: string, range: ReportRange) {
    return this.prisma.asUser(userId, async (tx) => {
      await requireWorkspace(tx, workspaceId);
      const end = monthRange(range.to).to;
      await this.transactions.extendOpenRecurrences(tx, workspaceId, end);
      const rows = await tx.$queryRaw<{ month: string; income: bigint; expense: bigint; balance: bigint; projected: bigint }[]>`
        WITH months AS (
          SELECT generate_series(${`${range.from}-01`}::date, ${`${range.to}-01`}::date, interval '1 month')::date AS m
        ),
        flows AS (
          SELECT date_trunc('month', competence_date)::date AS m,
            SUM(amount_cents) FILTER (WHERE kind = 'income') AS income,
            SUM(amount_cents) FILTER (WHERE kind = 'expense') AS expense
          FROM transactions
          WHERE workspace_id = ${workspaceId}::uuid AND deleted_at IS NULL AND NOT ignored
            AND competence_date BETWEEN ${`${range.from}-01`}::date AND ${end}::date
          GROUP BY 1
        ),
        base AS (
          SELECT COALESCE(SUM(initial_balance_cents), 0) AS initial
          FROM accounts WHERE workspace_id = ${workspaceId}::uuid AND include_in_total
        ),
        moves AS (
          SELECT t.competence_date AS d, t.status,
            CASE WHEN t.kind IN ('income', 'transfer_in', 'adjustment') THEN t.amount_cents
                 WHEN t.kind IN ('expense', 'transfer_out', 'invoice_payment') THEN -t.amount_cents ELSE 0 END AS delta
          FROM transactions t
          JOIN accounts a ON a.workspace_id = t.workspace_id AND a.id = t.account_id AND a.include_in_total
          WHERE t.workspace_id = ${workspaceId}::uuid AND t.deleted_at IS NULL AND NOT t.ignored AND t.competence_date <= ${end}::date
        )
        SELECT to_char(months.m, 'YYYY-MM') AS month,
          COALESCE(f.income, 0)::bigint AS income,
          COALESCE(f.expense, 0)::bigint AS expense,
          (base.initial + COALESCE((SELECT SUM(delta) FROM moves WHERE status = 'paid' AND d < months.m + interval '1 month'), 0))::bigint AS balance,
          (base.initial + COALESCE((SELECT SUM(delta) FROM moves WHERE d < months.m + interval '1 month'), 0))::bigint AS projected
        FROM months CROSS JOIN base LEFT JOIN flows f ON f.m = months.m
        ORDER BY months.m`;
      const months = rows.map((r) => ({
        month: r.month,
        income: n(r.income),
        expense: n(r.expense),
        result: n(r.income) - n(r.expense),
        balance: n(r.balance),
        projected: n(r.projected),
      }));
      const income = months.reduce((s, m) => s + m.income, 0);
      const expense = months.reduce((s, m) => s + m.expense, 0);
      return { ...range, months, totals: { income, expense, result: income - expense, avgExpense: Math.round(expense / Math.max(months.length, 1)) } };
    });
  }

  /** Total por categoria principal no período, com o detalhe das subcategorias. */
  categories(userId: string, workspaceId: string, range: ReportRange, kind: 'income' | 'expense') {
    return this.prisma.asUser(userId, async (tx) => {
      await requireWorkspace(tx, workspaceId);
      const end = monthRange(range.to).to;
      await this.transactions.extendOpenRecurrences(tx, workspaceId, end);
      const rows = await tx.$queryRaw<{ category_id: string | null; parent_id: string | null; total: bigint; count: bigint }[]>`
        SELECT t.category_id, c.parent_id, SUM(t.amount_cents)::bigint AS total, COUNT(*)::bigint AS count
        FROM transactions t
        LEFT JOIN categories c ON c.workspace_id = t.workspace_id AND c.id = t.category_id
        WHERE t.workspace_id = ${workspaceId}::uuid AND t.deleted_at IS NULL AND NOT t.ignored AND t.kind = ${kind}::transaction_kind
          AND t.competence_date BETWEEN ${`${range.from}-01`}::date AND ${end}::date
        GROUP BY 1, 2`;
      const cats = await tx.category.findMany({ where: { workspaceId, kind }, select: { id: true, name: true, icon: true, color: true } });
      const look = new Map(cats.map((c) => [c.id, c]));
      type Group = { category: (typeof cats)[number] | null; total: number; count: number; children: { category: (typeof cats)[number]; total: number; count: number }[] };
      const groups = new Map<string, Group>();
      for (const r of rows) {
        const topId = r.parent_id ?? r.category_id;
        const key = topId ?? 'none';
        const g = groups.get(key) ?? { category: topId ? (look.get(topId) ?? null) : null, total: 0, count: 0, children: [] };
        g.total += n(r.total);
        g.count += n(r.count);
        if (r.parent_id && r.category_id && look.has(r.category_id)) g.children.push({ category: look.get(r.category_id)!, total: n(r.total), count: n(r.count) });
        groups.set(key, g);
      }
      const items = [...groups.values()].map((g) => ({ ...g, children: g.children.sort((a, b) => b.total - a.total) })).sort((a, b) => b.total - a.total);
      return { ...range, kind, total: items.reduce((s, i) => s + i.total, 0), items };
    });
  }
}
