'use client';

import { useActionState } from 'react';
import { adjustAccountAction } from '@/app/account-actions';
import { MoneyInput } from '@/components/money-input';
import { FormMessage, SubmitButton } from '@/components/ui';

export function AdjustForm({ workspaceId, id, current }: { workspaceId: string; id: string; current: number }) {
  const [state, action] = useActionState(adjustAccountAction, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="id" value={id} />
      <FormMessage state={state} />
      <MoneyInput key={state?.ok ? 'done' : 'edit'} name="balance" size="md" allowNegative label="Quanto a conta tem hoje, de verdade" defaultCents={current} error={state?.fields?.balance} />
      <p className="text-[13px] text-ink-2">A diferença para o saldo do FinFlow entra como “Reajuste de saldo” com a data de hoje. Não conta como receita nem despesa.</p>
      <SubmitButton variant="secondary">Reajustar saldo</SubmitButton>
    </form>
  );
}
