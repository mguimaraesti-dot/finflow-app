'use client';

import { useActionState, useState } from 'react';
import { saveBudgetAction } from '@/app/budget-actions';
import { CategoryIcon } from '@/components/category-icon';
import { MoneyInput } from '@/components/money-input';
import { FormMessage } from '@/components/ui';
import type { BudgetCategory } from '@/lib/types';

export function BudgetForm({
  workspaceId,
  month,
  categories,
  categoryId,
  planned,
  spentHint,
  closeHref,
}: {
  workspaceId: string;
  month: string;
  /** Novo: categorias que ainda não têm planejamento. Edição: só a da linha. */
  categories: BudgetCategory[];
  categoryId?: string;
  planned?: number;
  spentHint?: string;
  closeHref: string;
}) {
  const [state, action] = useActionState(saveBudgetAction, null);
  const [picked, setPicked] = useState(categoryId ?? '');
  const f = state?.fields ?? {};
  const editing = Boolean(planned);

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="month" value={month} />
      <input type="hidden" name="categoryId" value={picked} />
      <input type="hidden" name="closeHref" value={closeHref} />

      <MoneyInput name="amount" label="Quanto quer gastar no mês" defaultCents={planned ?? 0} tone="expense" error={f.amount} autoFocus={editing} />
      <FormMessage state={state} />
      {spentHint ? <p className="-mt-2 text-[13px] text-ink-2">{spentHint}</p> : null}

      {editing ? null : (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[13px] text-ink-2">Categoria</legend>
          {categories.length === 0 ? (
            <p className="text-[14px] text-ink-2">Todas as categorias de despesa já têm planejamento neste mês.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setPicked(c.id)}
                  aria-pressed={picked === c.id}
                  className="flex items-center gap-2 rounded-[14px] border border-border px-2.5 py-2 text-left text-[14px] hover:bg-surface-2 aria-pressed:border-brand aria-pressed:bg-brand-tint"
                >
                  <CategoryIcon category={c} size={28} />
                  <span className="truncate">{c.name}</span>
                </button>
              ))}
            </div>
          )}
          {f.categoryId ? <span className="text-[13px] text-expense">{f.categoryId}</span> : null}
        </fieldset>
      )}

      <div className="flex justify-end">
        <button className="h-12 rounded-full bg-brand px-10 text-[14px] font-semibold uppercase tracking-[0.4px] text-on-brand hover:brightness-110">Salvar</button>
      </div>
    </form>
  );
}
