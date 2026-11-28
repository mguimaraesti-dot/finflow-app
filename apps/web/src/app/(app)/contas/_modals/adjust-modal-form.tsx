'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { FileText, Info } from 'lucide-react';
import { formatBRL } from '@finflow/shared';
import { adjustAccountAction } from '@/app/account-actions';
import { MoneyInput } from '@/components/money-input';
import { FormMessage } from '@/components/ui';

export function AdjustModalForm({ workspaceId, id, current, initial, closeHref }: { workspaceId: string; id: string; current: number; initial: number; closeHref: string }) {
  const [state, action] = useActionState(adjustAccountAction, null);
  const [mode, setMode] = useState<'transaction' | 'initial'>('transaction');
  const option = 'flex flex-col gap-1.5 rounded-[20px] border p-4 text-left transition-colors';
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="closeHref" value={closeHref} />
      <MoneyInput name="balance" size="md" allowNegative label="Saldo correto da conta hoje" defaultCents={current} error={state?.fields?.balance} />
      <FormMessage state={state} />
      <p className="flex justify-between text-[15px]">
        Saldo inicial da conta <span className="num font-semibold">{formatBRL(initial)}</span>
      </p>
      <p className="flex items-center gap-3 text-[14px] text-ink-2">
        <Info size={18} aria-hidden /> Você gostaria de…
      </p>
      <div className="grid gap-3 md:grid-cols-2" role="radiogroup" aria-label="Como reajustar">
        <button type="button" role="radio" aria-checked={mode === 'transaction'} onClick={() => setMode('transaction')} className={`${option} ${mode === 'transaction' ? 'border-brand' : 'border-border'}`}>
          <span className={`text-[14px] font-semibold uppercase tracking-[0.3px] ${mode === 'transaction' ? 'text-brand-strong' : ''}`}>Criar transação de ajuste</span>
          <span className="text-[13px] text-ink-2">A diferença entra como um lançamento de ajuste com a data de hoje. O histórico fica como está.</span>
        </button>
        <button type="button" role="radio" aria-checked={mode === 'initial'} onClick={() => setMode('initial')} className={`${option} ${mode === 'initial' ? 'border-brand' : 'border-border'}`}>
          <span className={`text-[14px] font-semibold uppercase tracking-[0.3px] ${mode === 'initial' ? 'text-brand-strong' : ''}`}>Modificar saldo inicial</span>
          <span className="text-[13px] text-ink-2">Corrige o saldo inicial para o saldo atual bater. Os saldos de fim de mês anteriores também mudam.</span>
        </button>
      </div>
      {mode === 'transaction' ? (
        <label className="flex items-center gap-4 border-b border-border py-2">
          <FileText size={20} className="text-ink-2" aria-hidden />
          <input name="description" maxLength={120} placeholder="Descrição (opcional)" className="h-10 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-3" />
        </label>
      ) : null}
      <div className="mt-2 flex items-center justify-between gap-3">
        <Link href={closeHref} scroll={false} className="grid h-12 place-items-center rounded-full px-6 text-[14px] font-semibold uppercase tracking-[0.4px] text-brand-strong">Cancelar</Link>
        <button className="h-12 rounded-full bg-brand px-10 text-[14px] font-semibold uppercase tracking-[0.4px] text-on-brand hover:brightness-110">Salvar</button>
      </div>
    </form>
  );
}
