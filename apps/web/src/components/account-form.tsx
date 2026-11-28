'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { ACCOUNT_COLORS, ACCOUNT_TYPE_LABELS, ACCOUNT_TYPES } from '@finflow/shared';
import { saveAccountAction } from '@/app/account-actions';
import { FormMessage, SubmitButton } from '@/components/ui';
import type { AccountSummary } from '@/lib/types';
import { AccountIcon } from './account-icon';
import { MoneyInput } from './money-input';

const field = 'h-12 w-full rounded-[12px] border border-border bg-surface px-3 text-[15px]';
const label = 'text-[13px] font-semibold';

export function AccountForm({ workspaceId, existing, today }: { workspaceId: string; existing?: AccountSummary; today: string }) {
  const [state, action] = useActionState(saveAccountAction, null);
  const [name, setName] = useState(existing?.name ?? '');
  const [type, setType] = useState(existing?.type ?? 'checking');
  const [color, setColor] = useState(existing?.color ?? ACCOUNT_COLORS[0]);
  const [include, setInclude] = useState(existing?.includeInTotal ?? true);
  const f = state?.fields ?? {};
  return (
    <form action={action} className="flex flex-col gap-5 rounded-[25px] bg-surface p-5 md:p-8">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      {existing ? <input type="hidden" name="id" value={existing.id} /> : null}
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="color" value={color} />

      <div className="flex items-center gap-4">
        <AccountIcon account={{ name: name || 'Conta', type, color }} size={56} />
        <div className="min-w-0 flex-1">
          <label htmlFor="f-name" className={label}>Nome da conta</label>
          <input id="f-name" name="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} placeholder="Ex.: Itaú, Nubank, Carteira" className={field} aria-invalid={Boolean(f.name)} />
          {f.name ? <span className="text-[13px] text-expense">{f.name}</span> : null}
        </div>
      </div>
      <FormMessage state={state} />

      <MoneyInput
        name="initialBalance"
        size="md"
        allowNegative
        label={existing ? 'Saldo inicial (na data de abertura)' : 'Saldo atual da conta'}
        defaultCents={existing?.initialBalance ?? 0}
        error={f.initialBalance}
      />

      <fieldset className="flex flex-col gap-2">
        <legend className={`${label} mb-2`}>Tipo</legend>
        <div className="flex flex-wrap gap-2">
          {ACCOUNT_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={type === t}
              onClick={() => setType(t)}
              className="h-10 rounded-full border border-border px-4 text-[14px] font-medium text-ink-2 aria-pressed:border-brand aria-pressed:bg-brand-tint aria-pressed:text-brand-strong"
            >
              {ACCOUNT_TYPE_LABELS[t]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className={`${label} mb-2`}>Cor</legend>
        <div className="flex flex-wrap gap-2.5">
          {ACCOUNT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Cor ${c}`}
              aria-pressed={color === c}
              onClick={() => setColor(c)}
              className="size-9 rounded-full ring-offset-2 ring-offset-surface aria-pressed:ring-2 aria-pressed:ring-ink"
              style={{ background: c }}
            />
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label htmlFor="f-opening" className={label}>Data de abertura</label>
          <input id="f-opening" name="openingDate" type="date" defaultValue={existing?.openingDate ?? today} className={field} />
        </div>
        <label className="flex min-h-12 cursor-pointer items-center justify-between gap-3 self-end rounded-[12px] border border-border px-4 text-[15px]">
          Somar no saldo geral
          <input type="checkbox" name="includeInTotal" checked={include} onChange={(e) => setInclude(e.target.checked)} className="peer sr-only" />
          <span aria-hidden className="relative h-6 w-10 shrink-0 rounded-full bg-ink-3/50 transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-brand peer-checked:after:translate-x-4" />
        </label>
      </div>

      <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
        <Link href="/contas" className="grid h-12 place-items-center rounded-full px-6 text-[14px] font-semibold uppercase tracking-[0.4px] text-brand">Cancelar</Link>
        <SubmitButton>{existing ? 'Salvar' : 'Criar conta'}</SubmitButton>
      </div>
    </form>
  );
}
