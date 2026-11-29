import type { Metadata } from 'next';
import Link from 'next/link';
import { Archive, ChartLine, ChevronDown, ChevronLeft, ChevronRight, CircleDollarSign, EllipsisVertical, Info, Pencil, Plus, RefreshCcw, Wallet } from 'lucide-react';
import { ACCOUNT_TYPE_LABELS, formatBRL, isValidMonth, shiftMonth, todayIn, type AccountType } from '@finflow/shared';
import { setAccountArchivedAction, toggleIncludeAction } from '@/app/account-actions';
import { AccountIcon, type InstitutionRef } from '@/components/account-icon';
import { Modal } from '@/components/modal';
import { AppShell } from '@/components/app-shell';
import { api } from '@/lib/api';
import { monthLabel } from '@/lib/format';
import { getContext } from '@/lib/session';
import type { AccountSummary, TransactionList } from '@/lib/types';
import { AccountModalForm } from './_modals/account-modal-form';
import { AdjustModalForm } from './_modals/adjust-modal-form';
import { InstitutionPicker } from './_modals/institution-picker';

export const metadata: Metadata = { title: 'Contas' };

const card = 'rounded-[25px] bg-surface shadow-[0_2px_1px_-1px_rgba(0,0,0,.2),0_1px_1px_0_rgba(0,0,0,.14),0_1px_3px_0_rgba(0,0,0,.12)]';
const iconBtn = 'grid size-12 cursor-pointer list-none place-items-center rounded-full bg-surface text-ink hover:bg-surface-2';

function Money({ value }: { value: number }) {
  return <span className={`num font-semibold ${value < 0 ? 'text-expense' : ''}`}>{formatBRL(value)}</span>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string; arquivadas?: string; nova?: string; inst?: string; conta?: string; editar?: string; reajuste?: string }>;
}) {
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
  const base = qs(month);
  const withParam = (p: string) => `${base}&${p}`;

  // Janelas controladas pela URL
  const creating = canWrite && sp.nova === '1';
  const pickedInst = creating ? sp.inst : undefined;
  const detailId = sp.conta && UUID.test(sp.conta) ? sp.conta : undefined;
  const editId = canWrite && sp.editar && UUID.test(sp.editar) ? sp.editar : undefined;
  const adjustId = canWrite && sp.reajuste && UUID.test(sp.reajuste) ? sp.reajuste : undefined;
  const needInstitutions = creating || Boolean(editId);
  const [institutions, monthTx] = await Promise.all([
    needInstitutions ? api<InstitutionRef[]>('/institutions', { returnTo: here }) : Promise.resolve([] as InstitutionRef[]),
    detailId ? api<TransactionList>(`/workspaces/${ctx.active.id}/transactions?month=${month}`, { returnTo: here }) : Promise.resolve(null),
  ]);
  const detail = detailId ? accounts.find((a) => a.id === detailId) : undefined;
  const editing = editId ? accounts.find((a) => a.id === editId) : undefined;
  const adjusting = adjustId ? accounts.find((a) => a.id === adjustId) : undefined;
  const counts = detail && monthTx
    ? {
        expense: monthTx.items.filter((t) => t.account?.id === detail.id && t.kind === 'expense').length,
        income: monthTx.items.filter((t) => t.account?.id === detail.id && t.kind === 'income').length,
        transfer: monthTx.items.filter((t) => t.transfer && (t.account?.id === detail.id || t.transfer.to?.id === detail.id)).length,
      }
    : null;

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
            <Link href={withParam('nova=1')} scroll={false} aria-label="Nova conta" title="Nova conta" className={`${iconBtn} text-brand`}>
              <Plus size={22} aria-hidden />
            </Link>
          ) : null}
          <Link href="/relatorios?aba=saldo" aria-label="Ver evolução do saldo em Relatórios" title="Gráficos" className={iconBtn}>
            <ChartLine size={20} aria-hidden />
          </Link>
          <details data-dropdown className="relative">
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
            <Link href={withParam('nova=1')} scroll={false} className={`${card} flex min-h-[132px] flex-col items-center justify-center gap-3 hover:bg-surface-2/50 sm:min-h-[200px]`}>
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
                <Link href={withParam(`conta=${a.id}`)} scroll={false} className="flex min-w-0 flex-1 items-center gap-3" aria-label={`Detalhes de ${a.name}`}>
                <AccountIcon account={a} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[18px] font-semibold" style={{ fontFamily: 'var(--font-heading)' }}>{a.name}</span>
                  <span className="block text-[12px] text-ink-2">
                    {ACCOUNT_TYPE_LABELS[a.type as AccountType] ?? 'Conta'}
                    {a.includeInTotal ? '' : ' · fora do saldo geral'}
                  </span>
                </span>
                </Link>
                {canWrite ? (
                  <details data-dropdown className="relative">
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
                          <Link href={withParam(`editar=${a.id}`)} scroll={false} className="flex items-center gap-2 px-4 py-2.5 text-[14px] hover:bg-surface-2">
                            <Pencil size={16} aria-hidden /> Editar
                          </Link>
                          <Link href={withParam(`reajuste=${a.id}`)} scroll={false} className="flex items-center gap-2 px-4 py-2.5 text-[14px] hover:bg-surface-2">
                            <RefreshCcw size={16} aria-hidden /> Reajustar saldo
                          </Link>
                          <Link href={`/lancamentos?mes=${month}&conta=${a.id}`} className="flex items-center gap-2 px-4 py-2.5 text-[14px] hover:bg-surface-2">
                            <ChartLine size={16} aria-hidden /> Ver transações
                          </Link>
                          <form action={setAccountArchivedAction}>
                            <input type="hidden" name="workspaceId" value={ctx.active.id} />
                            <input type="hidden" name="id" value={a.id} />
                            <input type="hidden" name="archive" value="1" />
                            <button className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-[14px] text-expense hover:bg-surface-2">
                              <Archive size={16} aria-hidden /> Arquivar
                            </button>
                          </form>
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

      {creating && !pickedInst ? (
        <Modal title="Qual é a instituição financeira da conta que você quer adicionar?" closeHref={base}>
          <InstitutionPicker
            institutions={institutions}
            hrefFor={Object.fromEntries([...institutions.map((i) => [i.id, withParam(`nova=1&inst=${i.id}`)]), ['none', withParam('nova=1&inst=none')]])}
          />
        </Modal>
      ) : null}

      {creating && pickedInst ? (
        <Modal title="Nova conta" closeHref={base}>
          <AccountModalForm
            workspaceId={ctx.active.id}
            institution={institutions.find((i) => i.id === pickedInst) ?? null}
            changeInstitutionHref={withParam('nova=1')}
            closeHref={base}
          />
        </Modal>
      ) : null}

      {editing ? (
        <Modal title="Editar conta" closeHref={withParam(`conta=${editing.id}`)}>
          <AccountModalForm workspaceId={ctx.active.id} existing={editing} institution={editing.institution} institutions={institutions} closeHref={base} />
        </Modal>
      ) : null}

      {adjusting ? (
        <Modal title="Reajuste de saldo" closeHref={withParam(`conta=${adjusting.id}`)}>
          <AdjustModalForm workspaceId={ctx.active.id} id={adjusting.id} current={adjusting.currentBalance} initial={adjusting.initialBalance} closeHref={base} />
        </Modal>
      ) : null}

      {detail && counts && !editing && !adjusting ? (
        <Modal title="Detalhes da conta" closeHref={base}>
          <div className="flex flex-col items-center gap-3 text-center">
            <details data-dropdown className="relative">
              <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full border border-brand px-5 py-2 text-[17px] text-brand-strong" style={{ fontFamily: 'var(--font-heading)' }}>
                {detail.name} <ChevronDown size={18} aria-hidden />
              </summary>
              <div className="absolute left-1/2 z-10 mt-2 w-64 -translate-x-1/2 overflow-hidden rounded-[16px] border border-border bg-surface py-1 text-left shadow-xl">
                {accounts.map((a) => (
                  <Link key={a.id} href={withParam(`conta=${a.id}`)} scroll={false} className="flex items-center gap-3 px-4 py-2.5 text-[14px] hover:bg-surface-2">
                    <AccountIcon account={a} size={26} /> {a.name}
                  </Link>
                ))}
              </div>
            </details>
            <p className="text-[15px] text-ink-2">Saldo atual</p>
            <p className={`num text-[26px] font-medium ${detail.currentBalance < 0 ? 'text-expense' : ''}`}>{formatBRL(detail.currentBalance)}</p>
            {canWrite ? (
              <Link href={withParam(`reajuste=${detail.id}`)} scroll={false} className="rounded-full bg-brand px-5 py-2 text-[13px] font-semibold uppercase tracking-[0.4px] text-on-brand">
                Reajuste de saldo
              </Link>
            ) : null}
          </div>
          <dl className="mt-6 flex flex-col gap-4 text-[15px]">
            <div className="flex justify-between gap-3">
              <dt className="text-ink-2">Tipo de conta</dt>
              <dd className="font-semibold">{ACCOUNT_TYPE_LABELS[detail.type as AccountType] ?? 'Conta'}</dd>
            </div>
            {detail.institution ? (
              <div className="flex justify-between gap-3">
                <dt className="text-ink-2">Instituição</dt>
                <dd className="font-semibold">{detail.institution.name}</dd>
              </div>
            ) : null}
            <div className="flex justify-between gap-3">
              <dt className="text-ink-2">Saldo inicial</dt>
              <dd><Money value={detail.initialBalance} /></dd>
            </div>
            {[
              ['Quantidade de despesas', counts.expense, counts.expense === 1 ? 'despesa' : 'despesas', 'despesas', 'text-expense'],
              ['Quantidade de receitas', counts.income, counts.income === 1 ? 'receita' : 'receitas', 'receitas', 'text-income'],
              ['Quantidade de transferências', counts.transfer, counts.transfer === 1 ? 'transferência' : 'transferências', 'transferencias', ''],
            ].map(([label, n, word, filtro, tone]) => (
              <div key={label as string} className="flex justify-between gap-3">
                <dt className="text-ink-2">{label as string} <span className="text-[12px]">em {monthLabel(month).split(' de ')[0]!.toLowerCase()}</span></dt>
                <dd>
                  <Link href={`/lancamentos?mes=${month}&conta=${detail.id}&filtro=${filtro as string}`} className={`flex items-center gap-1 font-semibold ${tone as string}`}>
                    {n as number} {word as string} <ChevronRight size={16} aria-hidden />
                  </Link>
                </dd>
              </div>
            ))}
            {canWrite ? (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-2">Incluir na soma da tela inicial</dt>
                <dd>
                  <form action={toggleIncludeAction}>
                    <input type="hidden" name="workspaceId" value={ctx.active.id} />
                    <input type="hidden" name="id" value={detail.id} />
                    <input type="hidden" name="include" value={detail.includeInTotal ? '0' : '1'} />
                    <button
                      role="switch"
                      aria-checked={detail.includeInTotal}
                      aria-label="Incluir na soma da tela inicial"
                      className={`relative h-6 w-10 rounded-full transition-colors ${detail.includeInTotal ? 'bg-brand' : 'bg-ink-3/50'}`}
                    >
                      <span className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${detail.includeInTotal ? 'left-[18px]' : 'left-0.5'}`} />
                    </button>
                  </form>
                </dd>
              </div>
            ) : null}
          </dl>
          {canWrite ? (
            <div className="mt-6 flex justify-end">
              <Link href={withParam(`editar=${detail.id}`)} scroll={false} className="text-[14px] font-semibold uppercase tracking-[0.4px] text-brand-strong">
                Editar conta
              </Link>
            </div>
          ) : null}
        </Modal>
      ) : null}
    </AppShell>
  );
}
