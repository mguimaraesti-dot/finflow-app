import { budgetStatus, formatBRL } from '@finflow/shared';
import { CategoryIcon } from './category-icon';
import type { BudgetCategory } from '@/lib/types';

const BAR = { ok: 'var(--income)', warning: '#f59f00', over: 'var(--expense)' } as const;

/** Linha de planejamento: ícone, gasto de planejado, barra colorida pela situação e quanto resta. */
export function BudgetBar({ category, planned, spent, compact = false }: { category: BudgetCategory; planned: number; spent: number; compact?: boolean }) {
  const status = budgetStatus(planned, spent);
  const pct = planned > 0 ? Math.round((spent / planned) * 100) : 0;
  const rest = planned - spent;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <CategoryIcon category={category} size={compact ? 34 : 40} />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-[15px] font-medium">{category.name}</span>
          <span className={`num shrink-0 text-[13px] font-semibold ${status === 'over' ? 'text-expense' : 'text-ink-2'}`}>{pct}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(pct, 100)} aria-label={`${category.name}: ${pct}% do planejado`}>
          <div className="h-full rounded-full" style={{ width: `${Math.min(pct, 100)}%`, background: BAR[status] }} />
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-[12px] text-ink-2">
          <span className="sensitive num">
            {formatBRL(spent)} de {formatBRL(planned)}
          </span>
          <span className={`sensitive num ${rest < 0 ? 'font-semibold text-expense' : ''}`}>{rest >= 0 ? `Resta ${formatBRL(rest)}` : `Passou ${formatBRL(-rest)}`}</span>
        </div>
      </div>
    </div>
  );
}
