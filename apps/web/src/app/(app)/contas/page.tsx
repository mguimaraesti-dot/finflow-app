import type { Metadata } from 'next';
import Link from 'next/link';
import { Archive, ChartLine, ChevronLeft, ChevronRight, CircleDollarSign, EllipsisVertical, Info, Pencil, Plus, RefreshCcw, Wallet } from 'lucide-react';
import { ACCOUNT_TYPE_LABELS, formatBRL, isValidMonth, shiftMonth, todayIn, type AccountType } from '@finflow/shared';
import { setAccountArchivedAction } from '@/app/account-actions';
import { AccountIcon } from '@/components/account-icon';
import { AppShell } from '@/components/app-shell';
import { api } from '@/lib/api';
import { monthLabel } from '@/lib/format';
import { getContext } from '@/lib/session';
import type { AccountSummary } from '@/lib/types';

export const metadata: Metadata = { title: 'Contas' };

const card = 'rounded-[25px] bg-surface shadow-[0_2px_1px_-1px_rgba(0,0,0,.2),0_1px_1px_0_rgba(0,0,0,.14),0_1px_3px_0_rgba(0,0,0,.12)]';
const iconBtn = 'grid size-12 cursor-pointer list-none place-items-center rounded-full bg-surface text-ink hover:bg-surface-2';

function Money({ value }: { value: number }) {
  return <span className={`num font-semibold ${value < 0 ? 'text-expense' : ''}`}>{formatBRL(value)}</span>;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ mes?: string; arquivadas?: string }> }) {
  const sp = await searchParams;
  const today = todayIn('America/Sao_Paulo');
  const month = sp.mes && isValidMonth(sp.mes) ? sp.mes : today.slice(0, 7);
  const archived = sp.arquivadas === '1';
  const here = `/contas?mes=${month}${archived ? '&arquivadas=1' : ''}`;
  const ctx = await getContext(here);
  const accounts = await api<AccountSummary[]>(`/workspaces/${ctx.active.id}/accounts?month=${month}${archived ? '&archived=1' : ''}`, { returnTo: here });
  const canWrite = ctx.active.role === 'owner' || ctx.active.role === 'editor';
  const isCurrent = month === today.slice(0, 7);
  // Mês atual: saldo de hoje e previsto até o fim do mês. Outros meses: como estava (ou estará) no fim dele.
  const atual = (a: AccountSummary) => (isCurrent ? a.currentBalance : (a.monthEndBalance ?? a.currentBalance));
  const previsto = (a: AccountSummary) => a.monthEndProjected ?? a.projectedBalance;
  const counted = accounts.filter((a) => a.includeInTotal);
  const totalAtual = counted.reduce((s, a) => s + atual(a), 0);
  const totalPrevisto = counted.reduce((s, a) => s + previsto(a), 0);
  const qs = (m: string) => `/contas?mes=${m}${archived ? '&arquivadas=1' : ''}`;

  return (
    <AppShell {...ctx} current="/contas">
      <nav aria-label="Mês" className="flex items-center justify-center gap-4">
        <Link href={qs(shiftMonth(month, -1))} aria-label="Mês anterior" className="grid size-10 place-items-center rounded-full text-ink-2 hover:bg-surface">
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <span className="min-w-[150px] rounded-full border border-border px-6 py-2 text-center text-[15px] lowercase">
          {monthLabel(month).split(' de ')[0]}
          {month.slice(0, 4) !== today.slice(0, 4) ? ` ${month.slice(0, 4)}` : ''}
        </span>
        <Link href={qs(shiftMonth(month, 1))} aria-label="Próximo mês" className="grid size-10 place-items-center rounded-full text-ink-2 hover:bg-surface">
          <ChevronRight size={22} aria-hidden />
        </Link>
      </nav>

      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[26px] md:text-[32px]">{archived ? 'Contas arquivadas' : 'Contas'}</h1>
        <div className="flex items-center gap-2">
          {canWrite && !archived ? (
            <Link href="/contas/nova" aria-label="Nova conta" title="Nova conta" className={`${iconBtn} text-brand`}>
              <Plus size={22} aria-hidden />
            </Link>
          ) : null}
          <Link href="/inicio" aria-label="Ver gráfico de despesas no Início" title="Gráficos" className={iconBtn}>
            <ChartLine size={20} aria-hidden />
          </Link>
          <details className="relative">
            <summary className={iconBtn} aria-label="Mais opções">
              <EllipsisVertical size={20} aria-hidden />
            </summary>
            <div className="absolute right-0 z-30 mt-2 w-60 overflow-hidden rounded-[20px] border border-border bg-surface py-2 shadow-xl">
              <Link href={archived ? `/contas?mes=${month}` : `/contas?mes=${month}&arquivadas=1`} className="block px-5 py-2.5 text-[15px] hover:bg-surface-2">
                {archived ? 'Ver contas ativas' : 'Ver contas arquivadas'}
              </Link>
              <Link href="/lancamentos/novo?tipo=transferencia" className="block px-5 py-2.5 text-[15px] hover:bg-surface-2">Transferir entre contas</Link>
            </div>
          </details>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_400px]">
        {/* Resumo: no computador fica à direita; no celular vem primeiro */}
        <aside className="grid grid-cols-2 gap-3 xl:order-2 xl:flex xl:flex-col xl:gap-5">
          {[
            ['Saldo atual', totalAtual, CircleDollarSign, isCurrent ? 'Hoje, só o que já foi pago ou recebido.' : 'No fim do mês, só o que foi pago ou recebido até lá.'],
            ['Saldo previsto', totalPrevisto, Wallet, 'No fim do mês, contando também o que está pendente.'],
          ].map(([label, value, Icon, hint]) => {
            const I = Icon as typeof Wallet;
            return (
              <div key={label as string} className={`${card} flex items-center justify-between gap-3 p-4 md:p-5`} title={hint as string}>
                <span className="min-w-0">
                  <span className="flex items-center gap-1 text-[13px] text-ink-2 md:text-[16px]" style={{ fontFamily: 'var(--font-heading)' }}>
                    {label as string} <ChevronRight size={14} className="hidden md:block" aria-hidden />
                  </span>
                  <span className={`num block truncate text-[17px] font-medium md:text-[24px] ${(value as number) < 0 ? 'text-expense' : ''}`}>{formatBRL(value as number)}</span>
                </span>
                <span className="hidden size-[52px] shrink-0 place-items-center rounded-full bg-brand text-on-brand sm:grid" aria-hidden>
                  <I size={24} />
                </span>
              </div>
            );
          })}
        </aside>

        <section className="grid content-start gap-5 sm:grid-cols-2 2xl:grid-cols-3 xl:order-1">
          {canWrite && !archived ? (
            <Link href="/contas/nova" className={`${card} flex min-h-[132px] flex-col items-center justify-center gap-3 hover:bg-surface-2/50 sm:min-h-[200px]`}>
              <span className="grid size-[68px] place-items-center rounded-full border-2 border-brand text-brand" aria-hidden>
                <Plus size={28} />
              </span>
              <span className="text-[18px] font-medium text-brand-strong" style={{ fontFamily: 'var(--font-heading)' }}>Nova conta</span>
            </Link>
          ) : null}

          {accounts.length === 0 && archived ? <p className="text-[15px] text-ink-2">Nenhuma conta arquivada.</p> : null}

          {accounts.map((a) => (
            <article key={a.id} className={`${card} flex min-h-[200px] flex-col`}>
              <header className="flex items-center gap-3 px-5 pt-5">
                <AccountIcon account={a} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[18px] font-semibold" style={{ fontFamily: 'var(--font-heading)' }}>{a.name}</span>
                  <span className="block text-[12px] text-ink-2">
                    {ACCOUNT_TYPE_LABELS[a.type as AccountType] ?? 'Conta'}
                    {a.includeInTotal ? '' : ' · fora do saldo geral'}
                  </span>
                </span>
                {canWrite ? (
                  <details className="relative">
                    <summary className="grid size-9 cursor-pointer list-none place-items-center rounded-full text-ink-2 hover:bg-surface-2" aria-label={`Opções de ${a.name}`}>
                      <EllipsisVertical size={20} aria-hidden />
                    </summary>
                    <div className="absolute right-0 z-20 mt-1 w-52 overflow-hidden rounded-[16px] border border-border bg-surface py-1 shadow-xl">
                      {archived ? (
                        <form action={setAccountArchivedAction}>
                          <input type="hidden" name="workspaceId" value={ctx.active.id} />
                          <input type="hidden" name="id" value={a.id} />
                          <input type="hidden" name="archive" value="0" />
                          <button className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[14px] hover:bg-surface-2">
                            <Archive size={16} aria-hidden /> Desarquivar
                          </button>
                        </form>
                      ) : (
                        <>
                          <Link href={`/contas/${a.id}`} className="flex items-center gap-2 px-4 py-2.5 text-[14px] hover:bg-surface-2">
                            <Pencil size={16} aria-hidden /> Editar
                          </Link>
                          <Link href={`/contas/${a.id}#reajustar`} className="flex items-center gap-2 px-4 py-2.5 text-[14px] hover:bg-surface-2">
                            <RefreshCcw size={16} aria-hidden /> Reajustar saldo
                          </Link>
                          <Link href={`/lancamentos?mes=${month}&conta=${a.id}`} className="flex items-center gap-2 px-4 py-2.5 text-[14px] hover:bg-surface-2">
                            <ChartLine size={16} aria-hidden /> Ver transações
                          </Link>
                          <Link href={`/contas/${a.id}#excluir`} className="flex items-center gap-2 px-4 py-2.5 text-[14px] text-expense hover:bg-surface-2">
                            <Archive size={16} aria-hidden /> Arquivar
                          </Link>
                        </>
                      )}
                    </div>
                  </details>
                ) : null}
              </header>
              <dl className="flex flex-1 flex-col gap-3 px-5 py-5 text-[15px]">
                <div className="flex items-center justify-between gap-3">
                  <dt className="font-semibold">Saldo atual</dt>
                  <dd><Money value={atual(a)} /></dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-1.5 font-semibold">
                    Saldo previsto
                    <Info size={15} className="text-ink-2" aria-label="Saldo no fim do mês, contando o que ainda está pendente" />
                  </dt>
                  <dd><Money value={previsto(a)} /></dd>
                </div>
              </dl>
              {canWrite && !archived ? (
                <footer className="flex justify-end border-t border-border px-5 py-3">
                  <Link href={`/lancamentos/novo?conta=${a.id}&mes=${month}`} className="text-[14px] font-semibold uppercase tracking-[0.4px] text-brand-strong hover:underline">
                    Adicionar despesa
                  </Link>
                </footer>
              ) : null}
            </article>
          ))}
        </section>
      </div>
    </AppShell>
  );
}
