import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { todayIn } from '@finflow/shared';
import { setAccountArchivedAction } from '@/app/account-actions';
import { AccountForm } from '@/components/account-form';
import { AppShell } from '@/components/app-shell';
import { api } from '@/lib/api';
import { getContext } from '@/lib/session';
import type { AccountSummary } from '@/lib/types';
import { AdjustForm } from './adjust-form';

export const metadata: Metadata = { title: 'Editar conta' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const here = `/contas/${id}`;
  const ctx = await getContext(here);
  const accounts = await api<AccountSummary[]>(`/workspaces/${ctx.active.id}/accounts`, { returnTo: here });
  const account = accounts.find((a) => a.id === id);
  if (!account) notFound();
  const canWrite = ctx.active.role === 'owner' || ctx.active.role === 'editor';
  if (!canWrite) notFound();

  return (
    <AppShell {...ctx} current="/contas">
      <h1 className="text-[26px] md:text-[32px]">Editar conta</h1>
      <div className="grid max-w-[1100px] gap-5 lg:grid-cols-[1fr_360px]">
        <AccountForm workspaceId={ctx.active.id} existing={account} today={todayIn('America/Sao_Paulo')} />
        <div className="flex flex-col gap-5">
          <section id="reajustar" className="flex scroll-mt-4 flex-col gap-3 rounded-[25px] bg-surface p-5">
            <h2 className="text-[18px]">Reajustar saldo</h2>
            <AdjustForm workspaceId={ctx.active.id} id={account.id} current={account.currentBalance} />
          </section>
          <section id="excluir" className="flex flex-col gap-3 rounded-[25px] bg-surface p-5">
            <h2 className="text-[18px]">Arquivar conta</h2>
            <p className="text-[13px] text-ink-2">Some das listas e não recebe lançamentos novos. O histórico e o saldo continuam guardados, e dá para desarquivar.</p>
            <form action={setAccountArchivedAction}>
              <input type="hidden" name="workspaceId" value={ctx.active.id} />
              <input type="hidden" name="id" value={account.id} />
              <input type="hidden" name="archive" value="1" />
              <button className="h-11 w-full rounded-full border border-border text-[14px] font-semibold uppercase tracking-[0.4px] text-expense">Arquivar</button>
            </form>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
