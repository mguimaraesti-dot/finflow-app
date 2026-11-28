import type { Metadata } from 'next';
import { todayIn } from '@finflow/shared';
import { AccountForm } from '@/components/account-form';
import { AppShell } from '@/components/app-shell';
import { getContext } from '@/lib/session';

export const metadata: Metadata = { title: 'Nova conta' };

export default async function Page() {
  const ctx = await getContext('/contas/nova');
  return (
    <AppShell {...ctx} current="/contas">
      <h1 className="text-[26px] md:text-[32px]">Nova conta</h1>
      <div className="max-w-[720px]">
        <AccountForm workspaceId={ctx.active.id} today={todayIn('America/Sao_Paulo')} />
      </div>
    </AppShell>
  );
}
