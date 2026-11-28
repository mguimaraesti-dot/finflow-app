import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Clock, EllipsisVertical, Pencil, Scale, Trash2 } from 'lucide-react';
import { formatBRL, isValidMonth, shiftMonth, todayIn } from '@finflow/shared';
import { restoreTransactionsAction, togglePaidAction } from '@/app/transaction-actions';
import { AppShell } from '@/components/app-shell';
import { CategoryIcon, type IconSpecial } from '@/components/category-icon';
import { api } from '@/lib/api';
import { dayLabel, monthLabel } from '@/lib/format';
import { getContext } from '@/lib/session';
import type { TransactionItem, TransactionList } from '@/lib/types';

export const metadata: Metadata = { title: 'Lançamentos' };

const FILTERS = [
  ['todos', 'Todos'],
  ['despesas', 'Despesas'],
  ['receitas', 'Receitas'],
  ['pendentes', 'Pendentes'],
] as const;

type Filter = (typeof FILTERS)[number][0];

function applyFilter(items: TransactionItem[], filter: Filter, meId: string, mine: boolean) {
  return items.filter(
    (i) =>
      (filter === 'todos' ||
        (filter === 'despesas' && i.kind === 'expense') ||
        (filter === 'receitas' && i.kind === 'income') ||
        (filter === 'pendentes' && i.status === 'pending' && !i.card && (i.kind === 'income' || i.kind === 'expense'))) &&
      (!mine || i.createdBy.id === meId),
  );
}

const daySpent = (list: TransactionItem[]) => list.filter((t) => t.kind === 'expense' && !t.ignored).reduce((s, t) => s + t.amount, 0);

const pendingTotal = (list: TransactionItem[]) =>
  list.filter((t) => t.kind === 'expense' && t.status === 'pending' && !t.card && !t.ignored).reduce((s, t) => s + t.amount, 0);

function itemHref(t: TransactionItem, month: string) {
  if (t.card && t.invoice) return `/cartoes/compras/${t.id}?fatura=${t.invoice.month}`;
  if (t.transfer) return `/transferencias/${t.transfer.id}?mes=${month}`;
  if (t.kind === 'invoice_payment' && t.invoice) return `/cartoes/${t.invoice.cardId}?mes=${t.invoice.month}`;
  return `/lancamentos/${t.id}?mes=${month}`;
}


function special(t: TransactionItem): IconSpecial | undefined {
  if (t.transfer) return 'transfer';
  if (t.kind === 'invoice_payment') return 'invoice';
  return undefined;
}

const title = (t: TransactionItem) => `${t.description}${t.series?.type === 'installment' ? ` ${t.series.number}/${t.series.total}` : ''}`;

const categoryLabel = (t: TransactionItem) =>
  t.transfer ? 'Transferência' : t.kind === 'invoice_payment' ? 'Pagamento de fatura' : (t.category?.name ?? 'Sem categoria');

const accountLabel = (t: TransactionItem) =>
  t.transfer ? `${t.account?.name ?? ''} → ${t.transfer.to?.name ?? ''}` : t.card ? `${t.card.name} (cartão)` : (t.account?.name ?? '');

function subtitle(t: TransactionItem, shared: boolean) {
  return [t.ignored ? 'Ignorado' : categoryLabel(t), accountLabel(t), shared ? t.createdBy.name.split(' ')[0] : null, t.series?.type === 'recurring' ? 'Todo mês' : null]
    .filter(Boolean)
    .join(' · ');
}

function Amount({ t }: { t: TransactionItem }) {
  const tone = t.ignored ? 'text-ink-3 line-through' : t.kind === 'income' ? 'text-income' : t.kind === 'invoice_payment' || t.transfer ? 'text-ink' : 'text-expense';
  return (
    <span className={`num shrink-0 whitespace-nowrap text-[15px] font-semibold ${tone}`}>
      {t.transfer ? '' : t.kind === 'income' ? '+ ' : '− '}
      {formatBRL(t.amount)}
    </span>
  );
}

const TONES = {
  income: ['bg-income', 'text-income'],
  expense: ['bg-expense', 'text-expense'],
  warning: ['bg-warning', 'text-warning'],
  brand: ['bg-brand', 'text-ink'],
} as const;

function SummaryCard({ label, value, tone, icon: Icon, href }: { label: string; value: number; tone: keyof typeof TONES; icon: typeof ArrowUp; href?: string }) {
  const [bg, text] = TONES[tone];
  const body = (
    <>
      <span className={`grid size-[46px] shrink-0 place-items-center rounded-full text-white ${bg}`} aria-hidden>
        <Icon size={20} strokeWidth={2.25} />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[12px] text-ink-2 md:text-[13px]">{label}</span>
        <span className={`num block truncate text-[15px] font-semibold md:text-[17px] ${text}`}>{formatBRL(value)}</span>
      </span>
    </>
  );
  const cls = 'flex items-center gap-3 rounded-[16px] bg-surface p-3 md:p-4';
  return href ? <Link href={href} className={`${cls} hover:bg-surface-2/60`}>{body}</Link> : <div className={cls}>{body}</div>;
}

function Status({
  t,
  today,
  canWrite,
  workspaceId,
  compact = false,
}: {
  t: TransactionItem;
  today: string;
  canWrite: boolean;
  workspaceId: string;
  /** Celular: só o ícone, para sobrar espaço para a descrição. */
  compact?: boolean;
}) {
  const chip = compact
    ? 'grid size-8 shrink-0 place-items-center rounded-full'
    : 'inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-[12px] font-semibold';
  if (compact && (t.card || t.transfer || t.kind === 'invoice_payment')) return null;
  if (t.card) return <span className={`${chip} bg-surface-2 text-ink-2`}>Cartão</span>;
  if (t.transfer)
    return <span className={`${chip} ${t.status === 'paid' ? 'bg-income-tint text-income' : 'bg-warning-tint text-warning'}`}>{t.status === 'paid' ? 'Feita' : 'Agendada'}</span>;
  if (t.kind === 'invoice_payment') return <span className={`${chip} bg-income-tint text-income`}>Pago</span>;
  const paid = t.status === 'paid';
  const late = !paid && t.date < today;
  const cls = `${chip} ${paid ? 'bg-income-tint text-income' : late ? 'bg-expense-tint text-expense' : 'bg-warning-tint text-warning'}`;
  const Icon = paid ? CircleCheck : late ? CircleAlert : Clock;
  const text = paid ? (t.kind === 'income' ? 'Recebido' : 'Pago') : late ? 'Vencido' : 'Pendente';
  const content = compact ? (
    <Icon size={18} strokeWidth={2.25} aria-hidden />
  ) : (
    <>
      <Icon size={14} strokeWidth={2.25} aria-hidden />
      {text}
    </>
  );
  if (!canWrite) return <span className={cls} title={text}>{content}</span>;
  return (
    <form action={togglePaidAction}>
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="id" value={t.id} />
      <input type="hidden" name="paid" value={paid ? '0' : '1'} />
      <button
        aria-label={`${text}. ${paid ? `Marcar ${t.description} como pendente` : `Marcar ${t.description} como ${t.kind === 'income' ? 'recebido' : 'pago'}`}`}
        title={text}
        className={cls}
      >
        {content}
      </button>
    </form>
  );
}

function RowMenu({ href, label }: { href: string; label: string }) {
  return (
    <details className="relative inline-block text-left">
      <summary className="grid size-8 cursor-pointer list-none place-items-center rounded-full text-ink-2 hover:bg-surface-2" aria-label={`Ações de ${label}`}>
        <EllipsisVertical size={18} aria-hidden />
      </summary>
      <div className="absolute right-0 z-20 mt-1 w-40 overflow-hidden rounded-[18px] border border-border bg-surface py-1 shadow-lg">
        <Link href={href} className="flex items-center gap-2 px-3 py-2 text-[14px] hover:bg-surface-2">
          <Pencil size={16} aria-hidden /> Editar
        </Link>
        <Link href={`${href}#excluir`} className="flex items-center gap-2 px-3 py-2 text-[14px] text-expense hover:bg-surface-2">
          <Trash2 size={16} aria-hidden /> Excluir
        </Link>
      </div>
    </details>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ mes?: string; filtro?: string; meus?: string; desfazer?: string }> }) {
  const sp = await searchParams;
  const today = todayIn('America/Sao_Paulo');
  const month = sp.mes && isValidMonth(sp.mes) ? sp.mes : today.slice(0, 7);
  const filter = (FILTERS.find(([k]) => k === sp.filtro)?.[0] ?? 'todos') as Filter;
  const mine = sp.meus === '1';
  const here = `/lancamentos?mes=${month}`;

  const ctx = await getContext(here);
  const data = await api<TransactionList>(`/workspaces/${ctx.active.id}/transactions?month=${month}`, { returnTo: here });
  const shared = ctx.active.type === 'shared';
  const canWrite = ctx.active.role === 'owner' || ctx.active.role === 'editor';
  const items = applyFilter(data.items, filter, ctx.me.id, mine);

  const days = new Map<string, TransactionItem[]>();
  for (const item of items) days.set(item.date, [...(days.get(item.date) ?? []), item]);
  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams({ mes: month, filtro: filter, ...(mine ? { meus: '1' } : {}) });
    for (const [k, v] of Object.entries(patch)) (v === undefined ? p.delete(k) : p.set(k, v));
    return `/lancamentos?${p.toString()}`;
  };

  return (
    <AppShell {...ctx} current="/lancamentos">
      <h1 className="text-[20px] font-semibold">Lançamentos</h1>

      {sp.desfazer ? (
        <form action={restoreTransactionsAction} className="flex items-center justify-between gap-3 rounded-[18px] bg-ink px-4 py-3 text-[15px] text-surface">
          <span>Lançamento excluído.</span>
          <input type="hidden" name="workspaceId" value={ctx.active.id} />
          <input type="hidden" name="ids" value={sp.desfazer} />
          <input type="hidden" name="month" value={month} />
          <button className="font-semibold text-brand-tint underline">Desfazer</button>
        </form>
      ) : null}

      <nav aria-label="Mês" className="flex items-center justify-between">
        <Link href={qs({ mes: shiftMonth(month, -1) })} aria-label="Mês anterior" className="grid size-11 place-items-center rounded-full text-ink-2 hover:bg-surface-2">
          <ChevronLeft size={20} aria-hidden />
        </Link>
        <span className="text-[15px] font-semibold">{monthLabel(month)}</span>
        <Link href={qs({ mes: shiftMonth(month, 1) })} aria-label="Próximo mês" className="grid size-11 place-items-center rounded-full text-ink-2 hover:bg-surface-2">
          <ChevronRight size={20} aria-hidden />
        </Link>
      </nav>

      <section className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <SummaryCard label="Receitas" value={data.summary.income} tone="income" icon={ArrowUp} />
        <SummaryCard label="Despesas" value={data.summary.expense} tone="expense" icon={ArrowDown} />
        <SummaryCard label="Despesas pendentes" value={pendingTotal(data.items)} tone="warning" icon={Clock} href={qs({ filtro: 'pendentes' })} />
        <SummaryCard label="Resultado" value={data.summary.result} tone={data.summary.result < 0 ? 'expense' : 'brand'} icon={Scale} />
      </section>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {FILTERS.map(([key, label]) => (
          <Link
            key={key}
            href={qs({ filtro: key })}
            aria-current={filter === key ? 'true' : undefined}
            className="flex min-h-9 shrink-0 items-center rounded-full border border-border bg-surface px-3.5 text-[13px] font-semibold aria-[current=true]:border-brand aria-[current=true]:bg-brand-tint aria-[current=true]:text-brand-strong"
          >
            {label}
          </Link>
        ))}
        {shared ? (
          <Link
            href={qs({ meus: mine ? undefined : '1' })}
            aria-current={mine ? 'true' : undefined}
            className="flex min-h-9 shrink-0 items-center rounded-full border border-border bg-surface px-3.5 text-[13px] font-semibold aria-[current=true]:border-brand aria-[current=true]:bg-brand-tint aria-[current=true]:text-brand-strong"
          >
            Só meus
          </Link>
        ) : null}
      </div>

      {items.length === 0 ? (
        <p className="rounded-[18px] bg-surface p-6 text-center text-[15px] text-ink-2">
          {data.items.length === 0 ? 'Nenhum lançamento neste mês.' : 'Nada neste filtro.'}
          {canWrite && data.items.length === 0 ? (
            <>
              {' '}
              <Link href={`/lancamentos/novo?mes=${month}`} className="font-semibold text-brand">Lançar agora</Link>
            </>
          ) : null}
        </p>
      ) : (
        <>
          {/* Celular: lista agrupada por dia */}
          <div className="flex flex-col gap-4 md:hidden">
            {[...days.entries()].map(([date, list]) => (
              <section key={date} aria-label={date}>
                <h2 className="flex justify-between px-1 pb-1.5 text-[12px] font-semibold tracking-[0.4px] text-ink-2">
                  {dayLabel(date, today)}
                  {daySpent(list) > 0 ? <span className="num font-normal normal-case tracking-normal">gasto no dia {formatBRL(daySpent(list))}</span> : null}
                </h2>
                <ul className="overflow-hidden rounded-[18px] bg-surface">
                  {list.map((t) => (
                    <li key={t.id} className="flex items-center gap-3 border-t border-border px-4 py-3 first:border-t-0">
                      <Link href={itemHref(t, month)} className="flex min-w-0 flex-1 items-center gap-3">
                        <CategoryIcon category={t.category} special={special(t)} />
                        <span className="min-w-0 flex-1">
                          <span className={`block truncate text-[15px] ${t.ignored ? 'text-ink-3 line-through' : ''}`}>{title(t)}</span>
                          <span className="block truncate text-[13px] text-ink-2">{subtitle(t, shared)}</span>
                        </span>
                        <Amount t={t} />
                      </Link>
                      <Status t={t} today={today} canWrite={canWrite} workspaceId={ctx.active.id} compact />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          {/* Computador: tabela com colunas e ações por linha */}
          <div className="hidden overflow-visible rounded-[25px] bg-surface md:block">
            <table className="w-full table-fixed text-left text-[14px]">
              <thead>
                <tr className="border-b border-border text-[12px] font-semibold text-ink-2">
                  <th scope="col" className="w-[118px] px-4 py-3">Situação</th>
                  <th scope="col" className="w-[60px] px-2 py-3">Data</th>
                  <th scope="col" className="px-2 py-3">Descrição</th>
                  <th scope="col" className="w-[22%] px-2 py-3">Categoria</th>
                  <th scope="col" className="w-[17%] px-2 py-3">Conta</th>
                  {shared ? <th scope="col" className="w-[80px] px-2 py-3">Quem</th> : null}
                  <th scope="col" className="w-[124px] px-2 py-3 text-right">Valor</th>
                  <th scope="col" className="w-[52px] px-3 py-3 text-right"><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                {items.map((t) => (
                  <tr key={t.id} className="border-b border-border last:border-b-0 hover:bg-surface-2/50">
                    <td className="px-4 py-2.5">
                      <Status t={t} today={today} canWrite={canWrite} workspaceId={ctx.active.id} />
                    </td>
                    <td className="num px-2 py-2.5 text-ink-2">{t.date.split('-').reverse().slice(0, 2).join('/')}</td>
                    <td className="px-2 py-2.5">
                      <Link href={itemHref(t, month)} className={`block truncate hover:underline ${t.ignored ? 'text-ink-3 line-through' : ''}`}>
                        {title(t)}
                      </Link>
                      {t.series?.type === 'recurring' ? <span className="text-[12px] text-ink-2">Todo mês</span> : null}
                    </td>
                    <td className="px-2 py-2.5">
                      <span className="flex min-w-0 items-center gap-2">
                        <CategoryIcon category={t.category} special={special(t)} size={28} />
                        <span className="truncate">{categoryLabel(t)}</span>
                      </span>
                    </td>
                    <td className="truncate px-2 py-2.5 text-ink-2" title={accountLabel(t)}>{accountLabel(t)}</td>
                    {shared ? <td className="px-2 py-2.5 text-ink-2">{t.createdBy.name.split(' ')[0]}</td> : null}
                    <td className="px-2 py-2.5 text-right">
                      <Amount t={t} />
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {canWrite ? <RowMenu href={itemHref(t, month)} label={t.description} /> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="flex justify-between border-t border-border px-4 py-3 text-[13px] text-ink-2">
              <span>{items.length} {items.length === 1 ? 'lançamento' : 'lançamentos'}</span>
              {filter === 'todos' ? <span>Resultado do mês <span className="num font-semibold text-ink">{formatBRL(data.summary.result)}</span></span> : null}
            </p>
          </div>
        </>
      )}
    </AppShell>
  );
}
