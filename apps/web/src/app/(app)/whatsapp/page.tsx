import type { Metadata } from 'next';
import { MessageCircle } from 'lucide-react';
import { whatsappUnlinkAction } from '@/app/whatsapp-actions';
import { AppShell } from '@/components/app-shell';
import { api } from '@/lib/api';
import { getContext } from '@/lib/session';
import type { AccountSummary } from '@/lib/types';
import { ConnectForm, DestinationForm } from './connect';

export const metadata: Metadata = { title: 'WhatsApp' };

interface Status {
  enabled: boolean;
  number: string | null;
  link: {
    phone: string;
    since: string;
    workspace: { id: string; name: string } | null;
    account: { id: string; name: string } | null;
  } | null;
}

const shadow = 'shadow-[0_2px_1px_-1px_rgba(0,0,0,.2),0_1px_1px_0_rgba(0,0,0,.14),0_1px_3px_0_rgba(0,0,0,.12)]';

const EXAMPLES: [string, string][] = [
  ['Combustível 100', 'Despesa de R$ 100,00 em Transporte, hoje'],
  ['Mercado 85,90 ontem', 'Supermercado, com a data de ontem'],
  ['Netflix 55,90 nubank', 'Na conta "Nubank"'],
  ['Dentista 200 05/12', 'Data futura: fica a pagar'],
  ['Internet 120 pendente', 'Lança sem marcar como paga'],
  ['Salário 5000', 'Receita em Salário'],
  ['Reembolso 80 receita', 'Receita em Outros'],
  ['desfazer', 'Apaga o último lançamento feito pelo WhatsApp'],
  ['saldo', 'Responde com o saldo das contas'],
];

export default async function Page() {
  const ctx = await getContext('/whatsapp');
  const [status, accounts] = await Promise.all([
    api<Status>('/me/whatsapp', { returnTo: '/whatsapp' }),
    api<AccountSummary[]>(`/workspaces/${ctx.active.id}/accounts`, { returnTo: '/whatsapp' }),
  ]);
  const canWrite = ctx.active.role === 'owner' || ctx.active.role === 'editor';
  const options = accounts.map((a) => ({ id: a.id, name: a.name }));
  const link = status.link;
  const sameSpace = link?.workspace?.id === ctx.active.id;

  return (
    <AppShell {...ctx} current="/whatsapp">
      <div className="mx-auto flex w-full max-w-[760px] flex-col gap-5">
        <header className="flex items-center gap-3">
          <span className="grid size-12 place-items-center rounded-full bg-[#25d366] text-white" aria-hidden>
            <MessageCircle size={24} strokeWidth={2} />
          </span>
          <div>
            <h1 className="text-[24px] font-medium" style={{ fontFamily: 'var(--font-heading)' }}>WhatsApp</h1>
            <p className="text-[14px] text-ink-2">Lance despesas e receitas mandando uma mensagem.</p>
          </div>
        </header>

        <section className={`flex flex-col gap-4 rounded-[25px] bg-surface p-5 md:p-6 ${shadow}`}>
          {!status.enabled ? (
            <>
              <h2 className="text-[17px] font-semibold">Integração ainda não configurada</h2>
              <p className="text-[14px] text-ink-2">
                Falta cadastrar as chaves do WhatsApp (API oficial da Meta) no servidor. Depois disso, esta página mostra o código para conectar o seu número.
              </p>
            </>
          ) : link ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-[17px] font-semibold">Conectado</h2>
                  <p className="num text-[14px] text-ink-2">{link.phone}</p>
                </div>
                <form action={whatsappUnlinkAction}>
                  <button className="h-11 rounded-full border border-border px-5 text-[13px] font-semibold uppercase tracking-[0.4px] text-expense hover:bg-expense-tint">Desconectar</button>
                </form>
              </div>
              <p className="text-[14px]">
                Os lançamentos vão para o espaço <strong>{link.workspace?.name ?? '—'}</strong>
                {link.account ? (
                  <>
                    , na conta <strong>{link.account.name}</strong> quando a mensagem não disser outra
                  </>
                ) : (
                  ', na primeira conta corrente quando a mensagem não disser outra'
                )}
                .
              </p>
              {status.number ? <p className="text-[14px] text-ink-2">Número do FinFlow: <span className="num font-semibold text-ink">{status.number}</span></p> : null}
              {canWrite ? (
                <details className="rounded-[16px] border border-border px-4 py-3">
                  <summary className="cursor-pointer text-[14px] font-semibold text-brand">
                    {sameSpace ? 'Mudar a conta padrão' : `Usar o espaço ${ctx.active.name}`}
                  </summary>
                  <div className="pt-4">
                    <DestinationForm workspaceId={ctx.active.id} accounts={options} accountId={sameSpace ? link.account?.id ?? null : null} />
                  </div>
                </details>
              ) : null}
            </>
          ) : canWrite ? (
            <>
              <h2 className="text-[17px] font-semibold">Conectar o seu WhatsApp</h2>
              <ol className="list-decimal space-y-1 pl-5 text-[14px] text-ink-2">
                <li>
                  Salve o número do FinFlow nos contatos{status.number ? <>: <span className="num font-semibold text-ink">{status.number}</span></> : null}.
                </li>
                <li>Gere o código abaixo e mande a mensagem que aparecer.</li>
                <li>Pronto: é só mandar seus gastos, como “Combustível 100”.</li>
              </ol>
              <p className="text-[14px]">
                Os lançamentos vão para o espaço <strong>{ctx.active.name}</strong>. Para usar outro, troque o espaço no topo antes de gerar o código.
              </p>
              <ConnectForm workspaceId={ctx.active.id} accounts={options} number={status.number} />
            </>
          ) : (
            <p className="text-[14px] text-ink-2">Você tem acesso só de leitura no espaço {ctx.active.name}. Troque para um espaço seu para conectar o WhatsApp.</p>
          )}
        </section>

        <section className={`rounded-[25px] bg-surface p-5 md:p-6 ${shadow}`}>
          <h2 className="mb-3 text-[17px] font-semibold">O que dá para mandar</h2>
          <ul className="flex flex-col">
            {EXAMPLES.map(([msg, what]) => (
              <li key={msg} className="flex flex-col gap-0.5 border-t border-border py-2.5 first:border-t-0 sm:flex-row sm:items-center sm:gap-4">
                <span className="num shrink-0 rounded-[10px] bg-surface-2 px-3 py-1 text-[14px] font-semibold sm:w-[230px]">{msg}</span>
                <span className="text-[14px] text-ink-2">{what}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[13px] text-ink-2">
            A categoria vem do nome da categoria ou de palavras como mercado, uber, farmácia, aluguel e netflix. Sem data, vale hoje.
          </p>
        </section>
      </div>
    </AppShell>
  );
}
