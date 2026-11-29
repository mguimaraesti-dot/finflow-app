import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckCircle2, CircleAlert, MessageCircle, Undo2 } from 'lucide-react';
import { switchWorkspaceAction } from '@/app/actions';
import { whatsappSpaceAction, whatsappUnlinkAction } from '@/app/whatsapp-actions';
import { AppShell } from '@/components/app-shell';
import { api } from '@/lib/api';
import { getContext } from '@/lib/session';
import type { AccountSummary } from '@/lib/types';
import { ConnectForm, DestinationForm, MetaCheck } from './connect';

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

interface Received {
  id: string;
  at: string;
  body: string | null;
  outcome: 'entry' | 'command' | 'error' | 'unlinked' | 'unsupported' | null;
  reply: string | null;
  transaction: { id: string; workspaceId: string; date: string; deleted: boolean } | null;
}

/** Resposta do WhatsApp em texto simples: sem asteriscos e sem a dica de "desfazer". */
function plain(reply: string | null): string[] {
  return (reply ?? '')
    .replace(/\*/g, '')
    .split('\n')
    .filter((l) => l.trim() && !l.startsWith('Errou?') && !l.startsWith('•') && !l.startsWith('Mande') && !l.startsWith('Também'));
}

function when(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
}

const shadow = 'shadow-[0_2px_1px_-1px_rgba(0,0,0,.2),0_1px_1px_0_rgba(0,0,0,.14),0_1px_3px_0_rgba(0,0,0,.12)]';

const EXAMPLES: [string, string][] = [
  ['Combustível 100', 'Despesa de R$ 100,00 em Transporte, hoje'],
  ['Mercado 85,90 ontem', 'Supermercado, com a data de ontem'],
  ['Netflix 55,90 nubank', 'Na conta "Nubank"'],
  ['Dentista 200 05/12', 'Data futura: fica a pagar'],
  ['Internet 120 pendente', 'Lança sem marcar como paga'],
  ['Salário 5000', 'Receita em Salário'],
  ['🎤 áudio: “gastei cinquenta no mercado”', 'Áudio vira texto e é lançado do mesmo jeito'],
  ['Reembolso 80 receita', 'Receita em Outros'],
  ['Mercado 85 casal', 'Lança no espaço Casal (ou “pessoal” para o seu)'],
  ['usar casal', 'Muda o espaço padrão das próximas mensagens'],
  ['desfazer', 'Apaga o último lançamento feito pelo WhatsApp'],
  ['saldo', 'Responde com o saldo das contas'],
];

export default async function Page() {
  const ctx = await getContext('/whatsapp');
  const [status, received] = await Promise.all([
    api<Status>('/me/whatsapp', { returnTo: '/whatsapp' }),
    api<Received[]>('/me/whatsapp/messages', { returnTo: '/whatsapp' }),
  ]);
  // Conta padrão: contas do espaço padrão do WhatsApp (ou do espaço ativo, antes de conectar).
  const destinationId = status.link?.workspace?.id ?? ctx.active.id;
  const accounts = await api<AccountSummary[]>(`/workspaces/${destinationId}/accounts`, { returnTo: '/whatsapp' });
  const writable = ctx.workspaces.filter((w) => w.role === 'owner' || w.role === 'editor');
  const spaceName = (id: string) => ctx.workspaces.find((w) => w.id === id)?.name ?? 'outro espaço';
  const canWrite = ctx.active.role === 'owner' || ctx.active.role === 'editor';
  const options = accounts.map((a) => ({ id: a.id, name: a.name }));
  const link = status.link;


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
              {writable.length > 1 ? (
                <div className="flex flex-col gap-2">
                  <p className="text-[14px] font-semibold">Espaço padrão</p>
                  <div role="radiogroup" aria-label="Espaço padrão" className="flex flex-wrap gap-2">
                    {writable.map((w) => (
                      <form key={w.id} action={whatsappSpaceAction}>
                        <input type="hidden" name="workspaceId" value={w.id} />
                        <button
                          role="radio"
                          aria-checked={link.workspace?.id === w.id}
                          className="h-10 rounded-full border border-border px-5 text-[14px] font-semibold text-ink-2 aria-checked:border-brand aria-checked:bg-brand aria-checked:text-on-brand"
                        >
                          {w.name}
                        </button>
                      </form>
                    ))}
                  </div>
                  <p className="text-[13px] text-ink-2">
                    Para lançar no outro espaço sem mudar o padrão, escreva o nome dele na mensagem: “Mercado 85 casal” ou “Uber 23 pessoal”.
                  </p>
                </div>
              ) : (
                <p className="text-[14px]">
                  Os lançamentos vão para o espaço <strong>{link.workspace?.name ?? '—'}</strong>.
                </p>
              )}
              <p className="text-[14px] text-ink-2">
                Conta usada quando a mensagem não diz qual: <strong className="text-ink">{link.account?.name ?? 'automática (primeira conta corrente)'}</strong>.
              </p>
              {status.number ? <p className="text-[14px] text-ink-2">Número do FinFlow: <span className="num font-semibold text-ink">{status.number}</span></p> : null}
              <details className="rounded-[16px] border border-border px-4 py-3">
                <summary className="cursor-pointer text-[14px] font-semibold text-brand">Mudar a conta padrão</summary>
                <div className="pt-4">
                  <DestinationForm workspaceId={destinationId} accounts={options} accountId={link.account?.id ?? null} />
                </div>
              </details>
              <MetaCheck />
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
                Os lançamentos vão para o espaço <strong>{ctx.active.name}</strong>. Depois de conectar, dá para mudar o espaço padrão ou escrever “casal” / “pessoal” na própria mensagem.
              </p>
              <ConnectForm workspaceId={ctx.active.id} accounts={options} number={status.number} />
              <MetaCheck />
            </>
          ) : (
            <p className="text-[14px] text-ink-2">Você tem acesso só de leitura no espaço {ctx.active.name}. Troque para um espaço seu para conectar o WhatsApp.</p>
          )}
        </section>

        {link || received.length > 0 ? (
          <section className={`rounded-[25px] bg-surface p-5 md:p-6 ${shadow}`}>
            <h2 className="text-[17px] font-semibold">Recebidos pelo WhatsApp</h2>
            <p className="mb-3 mt-1 text-[13px] text-ink-2">
              Confira aqui o que o FinFlow entendeu de cada mensagem. Com o número de teste da Meta, a confirmação não chega no WhatsApp de celulares do Brasil.
            </p>
            {received.length === 0 ? (
              <p className="py-3 text-[14px] text-ink-2">Nenhuma mensagem ainda. Mande “Combustível 100” e recarregue esta página.</p>
            ) : (
              <ul className="flex flex-col">
                {received.map((m) => {
                  const lines = plain(m.reply);
                  const ok = m.outcome === 'entry' || m.outcome === 'command';
                  const t = m.transaction;
                  return (
                    <li key={m.id} className="flex gap-3 border-t border-border py-3 first:border-t-0">
                      <span className={`mt-0.5 shrink-0 ${t?.deleted ? 'text-ink-2' : ok ? 'text-income' : 'text-expense'}`} aria-hidden>
                        {t?.deleted ? <Undo2 size={20} /> : ok ? <CheckCircle2 size={20} /> : <CircleAlert size={20} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                          <span className="num truncate text-[15px] font-semibold">“{m.body}”</span>
                          <span className="num text-[12px] text-ink-2">{when(m.at)}</span>
                        </p>
                        {m.outcome === 'entry' && lines.length >= 3 ? (
                          <p className={`text-[13px] ${t?.deleted ? 'text-ink-2 line-through' : 'text-ink-2'}`}>
                            {lines[1]} · {lines[2]}
                          </p>
                        ) : (
                          <p className="text-[13px] text-ink-2">{lines[0] ?? ''}</p>
                        )}
                        {t && !t.deleted ? (
                          t.workspaceId === ctx.active.id ? (
                            <Link href={`/lancamentos?mes=${t.date.slice(0, 7)}&editar=${t.id}`} className="text-[13px] font-semibold text-brand">
                              Ver ou corrigir
                            </Link>
                          ) : (
                            <form action={switchWorkspaceAction}>
                              <input type="hidden" name="workspaceId" value={t.workspaceId} />
                              <input type="hidden" name="next" value={`/lancamentos?mes=${t.date.slice(0, 7)}&editar=${t.id}`} />
                              <button className="text-[13px] font-semibold text-brand">Ver ou corrigir em {spaceName(t.workspaceId)}</button>
                            </form>
                          )
                        ) : t?.deleted ? (
                          <span className="text-[12px] text-ink-2">Desfeito</span>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        ) : null}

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
            A categoria vem do nome da categoria ou de palavras como mercado, uber, farmácia, aluguel e netflix. Sem data, vale hoje. Áudios curtos também funcionam: confira aqui em cima o que foi entendido.
          </p>
        </section>
      </div>
    </AppShell>
  );
}
