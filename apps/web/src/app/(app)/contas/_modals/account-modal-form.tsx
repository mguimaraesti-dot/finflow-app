'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { Check, ChevronDown, ChevronRight, FileText, Info, Palette } from 'lucide-react';
import { ACCOUNT_COLORS, ACCOUNT_TYPE_LABELS, ACCOUNT_TYPES } from '@finflow/shared';
import { saveAccountAction } from '@/app/account-actions';
import { ACCOUNT_TYPE_ICON, InstitutionBadge, type InstitutionRef } from '@/components/account-icon';
import { MoneyInput } from '@/components/money-input';
import { FormMessage } from '@/components/ui';
import type { AccountSummary } from '@/lib/types';

const QUICK = ['#42a5f5', '#ab47bc', '#7cb342', '#ff9800'] as const;

export function AccountModalForm({
  workspaceId,
  existing,
  institution,
  changeInstitutionHref,
  institutions,
  closeHref,
}: {
  workspaceId: string;
  existing?: AccountSummary;
  /** Nova conta: instituição escolhida no passo anterior (null = sem instituição). */
  institution: InstitutionRef | null;
  changeInstitutionHref?: string;
  /** Edição: troca de instituição numa lista. */
  institutions?: InstitutionRef[];
  closeHref: string;
}) {
  const [state, action] = useActionState(saveAccountAction, null);
  const [type, setType] = useState(existing?.type ?? 'checking');
  const [typeOpen, setTypeOpen] = useState(false);
  const [color, setColor] = useState(existing?.color ?? institution?.color ?? QUICK[0]);
  const [more, setMore] = useState(false);
  const [include, setInclude] = useState(existing?.includeInTotal ?? true);
  const [instId, setInstId] = useState(existing?.institution?.id ?? institution?.id ?? '');
  const f = state?.fields ?? {};
  const TypeIcon = ACCOUNT_TYPE_ICON[type]!;
  const currentInst = institutions?.find((i) => i.id === instId) ?? institution;
  const row = 'flex items-center gap-4 border-b border-border py-3';

  return (
    <form action={action} className="flex flex-col">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      {existing ? <input type="hidden" name="id" value={existing.id} /> : null}
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="color" value={color} />
      <input type="hidden" name="institutionId" value={instId} />
      <input type="hidden" name="closeHref" value={closeHref} />

      <MoneyInput name="initialBalance" size="md" allowNegative label={existing ? 'Saldo inicial' : 'Saldo atual da conta'} defaultCents={existing?.initialBalance ?? 0} error={f.initialBalance} tone="ink" />
      <FormMessage state={state} />

      <div className="flex flex-col gap-1 border-b border-border py-3">
        <span className="text-[13px] text-ink-2">Instituição financeira</span>
        {institutions ? (
          <span className="flex items-center gap-3">
            {currentInst ? <InstitutionBadge institution={currentInst} size={30} /> : null}
            <select value={instId} onChange={(e) => setInstId(e.target.value)} aria-label="Instituição financeira" className="h-10 flex-1 bg-transparent text-[15px] outline-none">
              <option value="" className="bg-surface">Sem instituição</option>
              {institutions.map((i) => (
                <option key={i.id} value={i.id} className="bg-surface">{i.name}</option>
              ))}
            </select>
          </span>
        ) : (
          <Link href={changeInstitutionHref ?? closeHref} scroll={false} className="flex items-center gap-3 py-1">
            {institution ? <InstitutionBadge institution={institution} size={30} /> : null}
            <span className="flex-1 text-[15px]">{institution?.name ?? 'Sem instituição'}</span>
            <ChevronRight size={20} className="text-ink-2" aria-hidden />
          </Link>
        )}
      </div>

      <label className={row}>
        <FileText size={20} className="shrink-0 text-ink-2" aria-hidden />
        <input name="name" defaultValue={existing?.name ?? (institution ? `Conta ${institution.name}` : '')} required maxLength={60} placeholder="Descrição" aria-label="Descrição (nome da conta)" className="h-10 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-3" />
      </label>
      {f.name ? <span className="pt-1 text-[13px] text-expense">{f.name}</span> : null}

      <div className="relative border-b border-border py-3">
        <button type="button" onClick={() => setTypeOpen((o) => !o)} aria-expanded={typeOpen} aria-label="Tipo de conta" className="flex w-full items-center gap-4">
          <TypeIcon size={20} className="shrink-0 text-ink-2" aria-hidden />
          <span className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-[14px]">
            <TypeIcon size={16} aria-hidden /> {ACCOUNT_TYPE_LABELS[type as keyof typeof ACCOUNT_TYPE_LABELS]}
          </span>
          <ChevronDown size={20} className={`ml-auto text-ink-2 transition-transform ${typeOpen ? 'rotate-180' : ''}`} aria-hidden />
        </button>
        {typeOpen ? (
          <ul role="listbox" aria-label="Tipos de conta" className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-[16px] border border-border bg-surface py-1 shadow-xl">
            {ACCOUNT_TYPES.map((t) => {
              const I = ACCOUNT_TYPE_ICON[t]!;
              return (
                <li key={t}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={type === t}
                    onClick={() => {
                      setType(t);
                      setTypeOpen(false);
                    }}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] hover:bg-surface-2 aria-selected:bg-surface-2"
                  >
                    <span className="grid size-8 place-items-center rounded-full bg-brand text-on-brand" aria-hidden>
                      <I size={16} />
                    </span>
                    {ACCOUNT_TYPE_LABELS[t]}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>

      <div className="flex flex-col gap-3 border-b border-border py-4">
        <span className="flex items-center gap-4 text-[15px]">
          <Palette size={20} className="text-ink-2" aria-hidden /> Cor da conta
        </span>
        <div className="flex flex-wrap items-center gap-3 pl-1">
          {[...QUICK, ...(more ? ACCOUNT_COLORS.filter((c) => !(QUICK as readonly string[]).includes(c)) : [])].map((c) => (
            <button key={c} type="button" onClick={() => setColor(c)} aria-label={`Cor ${c}`} aria-pressed={color === c} className="grid size-9 place-items-center rounded-full text-white" style={{ background: c }}>
              {color === c ? <Check size={20} strokeWidth={3} aria-hidden /> : null}
            </button>
          ))}
          {more ? (
            <label className="grid size-9 cursor-pointer place-items-center overflow-hidden rounded-full border border-border" title="Escolher qualquer cor">
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Escolher qualquer cor" className="size-12 cursor-pointer border-0 bg-transparent" />
            </label>
          ) : null}
        </div>
        {!more ? (
          <button type="button" onClick={() => setMore(true)} className="w-fit rounded-full bg-surface-2 px-4 py-1.5 text-[12px] font-semibold uppercase tracking-[0.4px]">
            Outros
          </button>
        ) : null}
      </div>

      <label className="flex cursor-pointer items-center gap-4 py-4 text-[15px]">
        <Info size={20} className="shrink-0 text-ink-2" aria-hidden />
        <span className="flex-1">Incluir na soma da tela inicial</span>
        <input type="checkbox" name="includeInTotal" checked={include} onChange={(e) => setInclude(e.target.checked)} className="peer sr-only" />
        <span aria-hidden className="relative h-6 w-10 shrink-0 rounded-full bg-ink-3/50 transition-colors after:absolute after:left-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-brand peer-checked:after:translate-x-4" />
      </label>

      <div className="mt-4 flex flex-col-reverse gap-3 md:flex-row md:items-center md:justify-end">
        {!existing ? (
          <button name="again" value="1" className="h-12 rounded-full px-5 text-[14px] font-semibold uppercase tracking-[0.4px] text-brand-strong hover:bg-brand-tint">
            Salvar e criar nova
          </button>
        ) : null}
        <button className="h-12 rounded-full bg-brand px-10 text-[14px] font-semibold uppercase tracking-[0.4px] text-on-brand hover:brightness-110">Salvar</button>
      </div>
    </form>
  );
}
