'use client';

import { useActionState } from 'react';
import { Copy, ExternalLink } from 'lucide-react';
import { whatsappCodeAction, whatsappDestinationAction, whatsappMetaCheckAction } from '@/app/whatsapp-actions';
import { FormMessage, SubmitButton } from '@/components/ui';

interface Option {
  id: string;
  name: string;
}

function DestinationFields({ workspaceId, accounts, accountId }: { workspaceId: string; accounts: Option[]; accountId: string | null }) {
  return (
    <>
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <label className="flex flex-col gap-1.5 text-[14px] font-semibold">
        Conta usada quando a mensagem não diz qual
        <select name="accountId" defaultValue={accountId ?? ''} className="h-12 rounded-[12px] border border-border bg-surface px-3 text-[15px] font-normal">
          <option value="">Automática (primeira conta corrente)</option>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

export function ConnectForm({ workspaceId, accounts, number }: { workspaceId: string; accounts: Option[]; number: string | null }) {
  const [state, action] = useActionState(whatsappCodeAction, null);
  const code = state?.ok ? state.data?.code : undefined;
  const digits = number?.replace(/\D/g, '') ?? '';
  const waLink = code && digits ? `https://wa.me/${digits}?text=${encodeURIComponent(`vincular ${code}`)}` : null;

  if (code) {
    const until = new Date(state!.data!.expiresAt!).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
    return (
      <div className="flex flex-col gap-4">
        <p className="text-[15px]">Mande esta mensagem para o FinFlow no WhatsApp:</p>
        <p className="num rounded-[16px] bg-surface-2 px-4 py-4 text-center text-[26px] font-semibold tracking-[0.12em]">vincular {code}</p>
        <p className="text-[13px] text-ink-2">O código vale até {until}. Depois de enviar, recarregue esta página.</p>
        <div className="flex flex-wrap gap-3">
          {waLink ? (
            <a href={waLink} target="_blank" rel="noreferrer" className="flex h-12 items-center gap-2 rounded-full bg-[#25d366] px-6 text-[14px] font-semibold uppercase tracking-[0.4px] text-white">
              <ExternalLink size={18} aria-hidden /> Abrir no WhatsApp
            </a>
          ) : null}
          <button
            type="button"
            onClick={() => void navigator.clipboard?.writeText(`vincular ${code}`)}
            className="flex h-12 items-center gap-2 rounded-full border border-border px-6 text-[14px] font-semibold uppercase tracking-[0.4px] text-brand"
          >
            <Copy size={18} aria-hidden /> Copiar
          </button>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <DestinationFields workspaceId={workspaceId} accounts={accounts} accountId={null} />
      <FormMessage state={state} />
      <SubmitButton className="self-start">Gerar código</SubmitButton>
    </form>
  );
}

export function DestinationForm({ workspaceId, accounts, accountId }: { workspaceId: string; accounts: Option[]; accountId: string | null }) {
  const [state, action] = useActionState(whatsappDestinationAction, null);
  return (
    <form action={action} className="flex flex-col gap-4">
      <DestinationFields workspaceId={workspaceId} accounts={accounts} accountId={accountId} />
      <FormMessage state={state} />
      <SubmitButton variant="secondary" className="self-start">Salvar</SubmitButton>
    </form>
  );
}

export function MetaCheck() {
  const [state, action] = useActionState(whatsappMetaCheckAction, null);
  return (
    <details className="rounded-[16px] border border-border px-4 py-3">
      <summary className="cursor-pointer text-[14px] font-semibold text-brand">As mensagens não estão chegando?</summary>
      <form action={action} className="flex flex-col gap-3 pt-3">
        <p className="text-[13px] text-ink-2">Liga de novo o FinFlow à conta do WhatsApp na Meta, para que as mensagens do número venham para cá.</p>
        <FormMessage state={state} />
        <SubmitButton variant="secondary" className="self-start">Verificar ligação com a Meta</SubmitButton>
      </form>
    </details>
  );
}
