import { formatBRL } from '@finflow/shared';
import type { TransactionItem } from '@/lib/types';
import { categoryStyle } from './category-icon';

interface Slice {
  name: string;
  amount: number;
  color: string;
}

/** Despesas do mês por categoria (inclui compras no cartão; ignora transferências e pagamento de fatura). */
export function expenseSlices(items: TransactionItem[], max = 5): Slice[] {
  return categorySlices(items, 'expense', max);
}

export function categorySlices(items: TransactionItem[], kind: 'income' | 'expense', max = 5): Slice[] {
  const by = new Map<string, Slice>();
  for (const t of items) {
    if (t.kind !== kind || t.ignored) continue;
    const key = t.category?.id ?? 'none';
    const cur = by.get(key) ?? { name: t.category?.name ?? 'Sem categoria', amount: 0, color: categoryStyle(t.category).color };
    cur.amount += t.amount;
    by.set(key, cur);
  }
  const sorted = [...by.values()].sort((a, b) => b.amount - a.amount);
  if (sorted.length <= max) return sorted;
  const rest = sorted.slice(max - 1).reduce((s, x) => s + x.amount, 0);
  return [...sorted.slice(0, max - 1), { name: 'Outras', amount: rest, color: '#adb5bd' }];
}

export function CategoryDonut({ slices, big = false, label = 'Despesas por categoria' }: { slices: Slice[]; big?: boolean; label?: string }) {
  const total = slices.reduce((s, x) => s + x.amount, 0);
  const r = 52;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className={big ? 'flex flex-col items-center gap-5' : 'flex items-center gap-4'}>
      <div className="relative shrink-0">
      <svg viewBox="0 0 140 140" className={`${big ? 'size-[200px] md:size-[220px]' : 'size-[112px]'} -rotate-90`} role="img" aria-label={label}>
        <circle cx="70" cy="70" r={r} fill="none" stroke="var(--surface-2)" strokeWidth="18" />
        {slices.map((s) => {
          const len = total > 0 ? (s.amount / total) * c : 0;
          const el = (
            <circle
              key={s.name}
              cx="70"
              cy="70"
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth="18"
              strokeDasharray={`${Math.max(len - 1.5, 0)} ${c}`}
              strokeDashoffset={-offset}
            />
          );
          offset += len;
          return el;
        })}
      </svg>
      {big ? (
        <span className="absolute inset-0 grid place-content-center text-center">
          <span className="num text-[18px] font-semibold">{formatBRL(total)}</span>
          <span className="text-[12px] text-ink-2">Total</span>
        </span>
      ) : null}
      </div>
      <ul className={`flex min-w-0 flex-col gap-1.5 ${big ? 'w-full' : 'flex-1'}`}>
        {slices.map((s) => (
          <li key={s.name} className="flex items-center gap-2 text-[13px]">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} aria-hidden />
            <span className="min-w-0 flex-1 truncate">{s.name}</span>
            <span className="num shrink-0 text-ink-2">{total > 0 ? Math.round((s.amount / total) * 100) : 0}%</span>
            <span className="num shrink-0 text-right font-semibold">{formatBRL(s.amount)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
