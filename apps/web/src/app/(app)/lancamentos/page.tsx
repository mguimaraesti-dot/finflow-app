import { categoryLabel as pickerLabel, orderCategories } from '@/lib/categories';
import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock,
  EllipsisVertical,
  Filter,
  Landmark,
  Lock,
  Pin,
  Plus,
  Scale,
  Search,
  SearchX,
  Wallet,
  X,
} from 'lucide-react';
import { formatBRL, isValidMonth, shiftMonth, todayIn } from '@finflow/shared';
import { deleteTransactionAction, restoreTransactionsAction, togglePaidAction } from '@/app/transaction-actions';
import { Modal } from '@/components/modal';
import { TransactionForm } from '@/components/transaction-form';
import { WhatsappMark } from '@/components/whatsapp-mark';
import { AppShell } from '@/components/app-shell';
import { SummaryCard } from '@/components/summary-card';
import { CategoryIcon, type IconSpecial } from '@/components/category-icon';
import { TransactionsTable, type Row } from '@/components/transactions-table';
import { api, ApiError } from '@/lib/api';
import { monthLabel, weekdayLabel } from '@/lib/format';
import { getContext } from '@/lib/session';
import type { AccountSummary, CardSummary, Category, TransactionItem, TransactionList } from '@/lib/types';

export const metadata: Metadata = { title: 'Transações' };

// Bolinha de cor no menu de tipo, como no Mobills (cores fixas, não seguem o destaque da tela).
const TYPE_DOT: Record<string, string> = {
  todos: '#7c4dff',
  despesas: 'var(--expense)',
  receitas: 'var(--income)',
  transferencias: 'var(--info)',
  pendentes: 'var(--warning)',
};

const TYPES = [
  ['todos', 'Todas'],
  ['despesas', 'Despesas'],
  ['receitas', 'Receitas'],
  ['transferencias', 'Transferências'],
  ['pendentes', 'Pendentes'],
] as const;
type TypeKey = (typeof TYPES)[number][0];

interface Filters {
  type: TypeKey;
  q: string;
  account: string;
  category: string;
  status: '' | 'pago' | 'pendente';
  mine: boolean;
}

const isAccountMovement = (i: TransactionItem) => !i.card && (i.kind === 'income' || i.kind === 'expense');

function matches(i: TransactionItem, f: Filters, meId: string) {
  const typeOk =
    f.type === 'todos' ||
    (f.type === 'despesas' && i.kind === 'expense') ||
    (f.type === 'receitas' && i.kind === 'income') ||
    (f.type === 'transferencias' && Boolean(i.transfer)) ||
    (f.type === 'pendentes' && i.status === 'pending' && isAccountMovement(i));
  const q = f.q.toLocaleLowerCase('pt-BR');
  const textOk = !q || i.description.toLocaleLowerCase('pt-BR').includes(q) || (i.notes ?? '').toLocaleLowerCase('pt-BR').includes(q);
  const accountOk = !f.account || i.account?.id === f.account || i.card?.id === f.account || i.transfer?.to?.id === f.account;
  const categoryOk = !f.category || i.category?.id === f.category || i.category?.parentId === f.category;
  const statusOk = !f.status || (isAccountMovement(i) && (f.status === 'pago' ? i.status === 'paid' : i.status === 'pending'));
  return typeOk && textOk && accountOk && categoryOk && statusOk && (!f.mine || i.createdBy.id === meId);
}

function itemHref(t: TransactionItem, month: string, editHref?: (id: string) => string) {
  if (t.kind === 'adjustment' && t.account) return `/contas/${t.account.id}`;
  if (t.card && t.invoice) return `/cartoes/compras/${t.id}?fatura=${t.invoice.month}`;
  if (t.transfer) return `/transferencias/${t.transfer.id}?mes=${month}`;
  if (t.kind === 'invoice_payment' && t.invoice) return `/cartoes/${t.invoice.cardId}?mes=${t.invoice.month}`;
  return editHref ? editHref(t.id) : `/lancamentos/${t.id}?mes=${month}`;
}

function special(t: TransactionItem): IconSpecial | undefined {
  if (t.transfer || t.kind === 'adjustment') return 'transfer';
  if (t.kind === 'invoice_payment') return 'invoice';
  return undefined;
}

const title = (t: TransactionItem) => `${t.description}${t.series?.type === 'installment' ? ` ${t.series.number}/${t.series.total}` : ''}`;
const categoryLabel = (t: TransactionItem) =>
  t.kind === 'adjustment' ? 'Reajuste de saldo' : t.transfer ? 'Transferência' : t.kind === 'invoice_payment' ? 'Pagamento de fatura' : (t.category?.name ?? 'Sem categoria');
const accountLabel = (t: TransactionItem) =>
  t.transfer ? `${t.account?.name ?? ''} → ${t.transfer.to?.name ?? ''}` : t.card ? `${t.card.name} (cartão)` : (t.account?.name ?? '');

function toRow(t: TransactionItem, month: string, today: string, editHref?: (id: string) => string): Row {
  const movement = isAccountMovement(t);
  const late = t.status === 'pending' && t.date < today;
  return {
    id: t.id,
    href: itemHref(t, month, editHref),
    date: t.date,
    title: title(t),
    whatsapp: t.source === 'whatsapp',
    note: t.ignored ? 'Ignorado nos totais' : t.series?.type === 'recurring' ? 'Todo mês' : null,
    category: t.category,
    special: special(t),
    categoryLabel: categoryLabel(t),
    account: accountLabel(t),
    who: t.createdBy.name.split(' ')[0] ?? null,
    amount: Math.abs(t.amount),
    sign: t.transfer ? '' : t.kind === 'adjustment' ? (t.amount < 0 ? '−' : '+') : t.kind === 'income' ? '+' : '−',
    tone: t.ignored ? 'muted' : t.kind === 'income' ? 'income' : t.transfer || t.kind === 'invoice_payment' || t.kind === 'adjustment' ? 'neutral' : 'expense',
    toggle: movement ? { paid: t.status === 'paid', late, word: t.status === 'paid' ? (t.kind === 'income' ? 'Recebido' : 'Pago') : late ? 'Vencido' : 'Pendente' } : null,
    badge: t.card
      ? { text: 'Cartão', tone: 'neutral' }
      : t.transfer
        ? { text: t.status === 'paid' ? 'Feita' : 'Agendada', tone: t.status === 'paid' ? 'ok' : 'warn' }
        : t.kind === 'invoice_payment'
          ? { text: 'Pago', tone: 'ok' }
          : t.kind === 'adjustment'
            ? { text: 'Ajuste', tone: 'neutral' }
            : null,
    from: t.account?.name,
    to: t.transfer?.to?.name,
    notes: t.notes,
  };
}

/**
 * Saldo do fim de cada dia, para o mês atual, a partir do saldo de hoje nas contas que entram no
 * total: volta desfazendo o que foi pago depois do dia, e avança somando o que está previsto.
 */
function endOfDayBalances(items: TransactionItem[], accounts: AccountSummary[], today: string): Record<string, number> {
  const included = new Set(accounts.filter((a) => a.includeInTotal).map((a) => a.id));
  const now = accounts.filter((a) => a.includeInTotal).reduce((s, a) => s + a.currentBalance, 0);
  const effect = (t: TransactionItem) => {
    if (t.ignored || t.card || !t.account || !included.has(t.account.id)) return 0;
    if (t.transfer) return t.transfer.to && included.has(t.transfer.to.id) ? 0 : -t.amount;
    if (t.kind === 'adjustment') return t.amount;
    return t.kind === 'income' ? t.amount : -t.amount;
  };
  const days = [...new Set(items.map((i) => i.date))];
  const out: Record<string, number> = {};
  for (const d of days) {
    if (d <= today) {
      out[d] = now - items.filter((t) => t.status === 'paid' && t.date > d && t.date <= today).reduce((s, t) => s + effect(t), 0);
    } else {
      out[d] = now + items.filter((t) => t.date > today && t.date <= d).reduce((s, t) => s + effect(t), 0);
    }
  }
  return out;
}

const iconBtn = 'grid size-12 cursor-pointer list-none place-items-center rounded-full bg-surface text-ink hover:bg-surface-2';
// No celular o painel ocupa a largura toda (preso à tela); no computador abre sob o botão.
const panel = 'fixed inset-x-4 top-40 z-30 rounded-[20px] border border-border bg-surface p-4 shadow-xl md:absolute md:inset-x-auto md:right-0 md:top-auto md:mt-2 md:w-[320px]';
const field = 'h-11 w-full rounded-[12px] border border-border bg-surface px-3 text-[14px]';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    mes?: string;
    filtro?: string;
    meus?: string;
    desfazer?: string;
    q?: string;
    conta?: string;
    categoria?: string;
    situacao?: string;
    /** janela de novo lançamento: despesa | receita | transferencia | cartao */
    novo?: string;
    nconta?: string;
    ncartao?: string;
    /** janela de edição */
    editar?: string;
  }>;
}) {
  const sp = await searchParams;
  const today = todayIn('America/Sao_Paulo');
  const month = sp.mes && isValidMonth(sp.mes) ? sp.mes : today.slice(0, 7);
  const f: Filters = {
    type: (TYPES.find(([k]) => k === sp.filtro)?.[0] ?? 'todos') as TypeKey,
    q: (sp.q ?? '').slice(0, 80),
    account: sp.conta ?? '',
    category: sp.categoria ?? '',
    status: sp.situacao === 'pago' || sp.situacao === 'pendente' ? sp.situacao : '',
    mine: sp.meus === '1',
  };
  const here = `/lancamentos?mes=${month}`;

  const ctx = await getContext(here);
  const ws = ctx.active.id;
  const [data, accounts, categories, cards] = await Promise.all([
    api<TransactionList>(`/workspaces/${ws}/transactions?month=${month}`, { returnTo: here }),
    api<AccountSummary[]>(`/workspaces/${ws}/accounts`, { returnTo: here }),
    api<Category[]>(`/workspaces/${ws}/categories`, { returnTo: here }),
    api<CardSummary[]>(`/workspaces/${ws}/cards`, { returnTo: here }),
  ]);
  const shared = ctx.active.type === 'shared';
  const canWrite = ctx.active.role === 'owner' || ctx.active.role === 'editor';
  const items = data.items.filter((i) => matches(i, f, ctx.me.id));
  const activeFilters = [f.q, f.account, f.category, f.status, f.mine ? '1' : ''].filter(Boolean).length;
  const balanceNow = accounts.filter((a) => a.includeInTotal).reduce((s, a) => s + a.currentBalance, 0);

  const qs = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const base: Record<string, string> = { mes: month, filtro: f.type, q: f.q, conta: f.account, categoria: f.category, situacao: f.status, meus: f.mine ? '1' : '' };
    for (const [k, v] of Object.entries({ ...base, ...patch })) if (v) p.set(k, v);
    return `/lancamentos?${p.toString()}`;
  };

  // Rodapé de cada dia: saldo do final do dia no mês atual; nos outros meses, quanto se gastou.
  const isCurrent = month === today.slice(0, 7);
  const eod = isCurrent ? endOfDayBalances(data.items, accounts, today) : {};
  const dayFooter: Record<string, { label: string; value: number }> = {};
  for (const d of new Set(items.map((i) => i.date))) {
    const ofDay = (kind: 'income' | 'expense') => items.filter((t) => t.date === d && t.kind === kind && !t.ignored).reduce((s, t) => s + t.amount, 0);
    if (f.type === 'transferencias') continue;
    if (f.type === 'despesas' || (!isCurrent && f.type !== 'receitas')) {
      if (ofDay('expense') > 0) dayFooter[d] = { label: 'Neste dia você gastou', value: ofDay('expense') };
    } else if (f.type === 'receitas') {
      if (ofDay('income') > 0) dayFooter[d] = { label: 'Neste dia você recebeu', value: ofDay('income') };
    } else {
      dayFooter[d] = { label: d > today ? 'Saldo previsto do final do dia' : 'Saldo do final do dia', value: eod[d] ?? 0 };
    }
  }
  const editHref = (id: string) => qs({ editar: id });
  const rows = items.map((t) => toRow(t, month, today, editHref));

  // Janelas de lançamento (novo / editar) sobre a lista
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const newKind = canWrite && sp.novo && ['despesa', 'receita', 'transferencia', 'cartao'].includes(sp.novo) ? sp.novo : null;
  const editId = canWrite && sp.editar && UUID.test(sp.editar) ? sp.editar : null;
  let editing: TransactionItem | null = null;
  if (editId) {
    try {
      editing = await api<TransactionItem>(`/workspaces/${ws}/transactions/${editId}`, { returnTo: here });
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
    }
  }
  const days = new Map<string, TransactionItem[]>();
  for (const item of items) days.set(item.date, [...(days.get(item.date) ?? []), item]);
  const typeLabel = TYPES.find(([k]) => k === f.type)![1];

  // Como no Mobills: cada tipo tem cor e resumo próprios.
  const accent = f.type === 'receitas' ? 'income' : f.type === 'despesas' ? 'expense' : f.type === 'transferencias' ? 'transfer' : undefined;
  const sumOf = (pred: (t: TransactionItem) => boolean) => data.items.filter((t) => !t.ignored && pred(t)).reduce((s, t) => s + t.amount, 0);
  const summary: { label: string; value: number; color: string; icon: typeof ArrowUp; href: string }[] =
    f.type === 'receitas'
      ? [
          { label: 'Receitas pendentes', value: sumOf((t) => isAccountMovement(t) && t.kind === 'income' && t.status === 'pending'), color: 'bg-income', icon: Clock, href: qs({ filtro: 'receitas', situacao: 'pendente' }) },
          { label: 'Receitas recebidas', value: sumOf((t) => isAccountMovement(t) && t.kind === 'income' && t.status === 'paid'), color: 'bg-income', icon: CircleCheck, href: qs({ filtro: 'receitas', situacao: 'pago' }) },
          { label: 'Total', value: data.summary.income, color: 'bg-income', icon: Scale, href: qs({ filtro: 'receitas', situacao: '' }) },
        ]
      : f.type === 'despesas'
        ? [
            { label: 'Despesas pendentes', value: sumOf((t) => isAccountMovement(t) && t.kind === 'expense' && t.status === 'pending'), color: 'bg-expense', icon: Clock, href: qs({ filtro: 'despesas', situacao: 'pendente' }) },
            { label: 'Despesas pagas', value: sumOf((t) => isAccountMovement(t) && t.kind === 'expense' && t.status === 'paid'), color: 'bg-expense', icon: CircleCheck, href: qs({ filtro: 'despesas', situacao: 'pago' }) },
            { label: 'Total', value: data.summary.expense, color: 'bg-expense', icon: Scale, href: qs({ filtro: 'despesas', situacao: '' }) },
          ]
        : [
            { label: 'Saldo atual', value: balanceNow, color: 'bg-balance', icon: Landmark, href: '/contas' },
            { label: 'Receitas', value: data.summary.income, color: 'bg-income', icon: ArrowUp, href: qs({ filtro: 'receitas' }) },
            { label: 'Despesas', value: data.summary.expense, color: 'bg-expense', icon: ArrowDown, href: qs({ filtro: 'despesas' }) },
            { label: 'Balanço mensal', value: data.summary.result, color: 'bg-credit', icon: Scale, href: qs({ filtro: 'todos' }) },
          ];
  // Celular: dois números no topo da lista, como no Mobills (saldo atual e balanço do mês).
  const toneOf = (color: string) => (color === 'bg-income' ? 'text-income' : color === 'bg-expense' ? 'text-expense' : '');
  const mobileSummary = (f.type === 'receitas' || f.type === 'despesas' ? summary.slice(0, 2) : [summary[0]!, summary[3]!]).map((c) => ({ ...c, tone: toneOf(c.color), label: c.label.replace(/^(Despesas|Receitas) (\w)/, (_, _t: string, l: string) => l.toUpperCase()) }));
  const newButton =
    f.type === 'receitas'
      ? { label: 'Nova receita', href: qs({ novo: 'receita' }) }
      : f.type === 'despesas'
        ? { label: 'Nova despesa', href: qs({ novo: 'despesa' }) }
        : f.type === 'transferencias'
          ? { label: 'Nova transferência', href: qs({ novo: 'transferencia' }) }
          : null;
  const emptyText = 'Nenhum resultado';

  return (
    <AppShell {...ctx} current="/lancamentos" accent={accent}>
      <h1 className="hidden text-[32px] md:block">Transações</h1>

      {sp.desfazer ? (
        <form action={restoreTransactionsAction} className="flex items-center justify-between gap-3 rounded-[18px] bg-ink px-5 py-3 text-[15px] text-surface">
          <span>Transação excluída.</span>
          <input type="hidden" name="workspaceId" value={ws} />
          <input type="hidden" name="ids" value={sp.desfazer} />
          <input type="hidden" name="month" value={month} />
          <button className="font-semibold uppercase underline">Desfazer</button>
        </form>
      ) : null}

      {/* Barra de ações: tipo à esquerda; busca, filtros e mais opções à direita */}
      <div className="flex items-center justify-between gap-3">
        <details data-dropdown className="relative">
          <summary className="flex h-12 cursor-pointer list-none items-center gap-2 text-[26px] font-medium md:rounded-full md:bg-brand md:px-5 md:text-[16px] md:text-on-brand" style={{ fontFamily: 'var(--font-heading)' }}>
            <ChevronDown size={18} aria-hidden className="hidden md:block" />
            <span className="md:hidden">{f.type === 'todos' ? 'Transações' : typeLabel}</span>
            <span className="hidden md:inline">{typeLabel}</span>
            <ChevronDown size={24} aria-hidden className="md:hidden" />
          </summary>
          <div className="absolute left-0 z-30 mt-2 w-60 overflow-hidden rounded-[16px] border border-border bg-surface py-1.5 shadow-xl">
            {TYPES.map(([k, label]) => (
              <Link
                key={k}
                href={qs({ filtro: k })}
                aria-current={f.type === k ? 'true' : undefined}
                className="flex items-center gap-3.5 px-5 py-3 text-[16px] hover:bg-surface-2 aria-[current=true]:bg-surface-2 aria-[current=true]:font-semibold"
              >
                <span className="size-4 shrink-0 rounded-full" style={{ background: TYPE_DOT[k] }} aria-hidden />
                {k === 'todos' ? 'Transações' : label}
              </Link>
            ))}
          </div>
        </details>

        <div className="flex items-center gap-2">
          {newButton && canWrite ? (
            <Link href={newButton.href} className="hidden h-12 items-center gap-2 rounded-full bg-surface px-5 text-[13px] font-semibold uppercase tracking-[0.4px] text-brand-strong hover:bg-surface-2 sm:flex">
              <Plus size={18} aria-hidden /> {newButton.label}
            </Link>
          ) : null}
          <details data-dropdown className="relative">
            <summary className={iconBtn} aria-label="Buscar">
              <Search size={20} aria-hidden />
            </summary>
            <form action="/lancamentos" className={panel}>
              {Object.entries({ mes: month, filtro: f.type, conta: f.account, categoria: f.category, situacao: f.status, meus: f.mine ? '1' : '' })
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <input key={k} type="hidden" name={k} value={v} />
                ))}
              <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
                Buscar pela descrição ou observação
                <input name="q" defaultValue={f.q} placeholder="Ex.: mercado" className={field} />
              </label>
              <button className="mt-3 h-10 w-full rounded-full bg-brand text-[13px] font-semibold uppercase tracking-[0.3px] text-on-brand">Buscar</button>
            </form>
          </details>

          <details data-dropdown className="relative">
            <summary className={`${iconBtn} relative`} aria-label="Filtros">
              <Filter size={20} aria-hidden />
              {activeFilters > 0 ? <span className="absolute -right-0.5 -top-0.5 grid size-5 place-items-center rounded-full bg-brand text-[11px] font-bold text-on-brand">{activeFilters}</span> : null}
            </summary>
            <form action="/lancamentos" className={`${panel} flex flex-col gap-3`}>
              <input type="hidden" name="mes" value={month} />
              <input type="hidden" name="filtro" value={f.type} />
              {f.q ? <input type="hidden" name="q" value={f.q} /> : null}
              <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
                Conta ou cartão
                <select name="conta" defaultValue={f.account} className={field}>
                  <option value="">Todas</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                  {cards.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} (cartão)</option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
                Categoria
                <select name="categoria" defaultValue={f.category} className={field}>
                  <option value="">Todas</option>
                  {orderCategories(categories).sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'expense' ? -1 : 1)).map((c) => (
                    <option key={c.id} value={c.id}>{pickerLabel(c)} ({c.kind === 'expense' ? 'despesa' : 'receita'})</option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5 text-[13px] font-semibold">
                Situação
                <select name="situacao" defaultValue={f.status} className={field}>
                  <option value="">Todas</option>
                  <option value="pago">Pagas / recebidas</option>
                  <option value="pendente">Pendentes</option>
                </select>
              </label>
              {shared ? (
                <label className="flex items-center gap-2 text-[14px]">
                  <input type="checkbox" name="meus" value="1" defaultChecked={f.mine} className="size-4 accent-[var(--brand)]" /> Só as que eu lancei
                </label>
              ) : null}
              <div className="flex gap-2">
                <Link href={qs({ q: '', conta: '', categoria: '', situacao: '', meus: '' })} className="grid h-10 flex-1 place-items-center rounded-full border border-border text-[13px] font-semibold uppercase">Limpar</Link>
                <button className="h-10 flex-1 rounded-full bg-brand text-[13px] font-semibold uppercase tracking-[0.3px] text-on-brand">Aplicar</button>
              </div>
            </form>
          </details>

          <details data-dropdown className="relative">
            <summary className={iconBtn} aria-label="Mais opções">
              <EllipsisVertical size={20} aria-hidden />
            </summary>
            <div className="absolute right-0 z-30 mt-2 w-60 overflow-hidden rounded-[20px] border border-border bg-surface py-2 shadow-xl">
              {canWrite ? (
                <>
                  <Link href={qs({ novo: 'despesa' })} scroll={false} className="block px-5 py-2.5 text-[15px] hover:bg-surface-2">Nova despesa</Link>
                  <Link href={qs({ novo: 'receita' })} scroll={false} className="block px-5 py-2.5 text-[15px] hover:bg-surface-2">Nova receita</Link>
                  <Link href={qs({ novo: 'transferencia' })} scroll={false} className="block px-5 py-2.5 text-[15px] hover:bg-surface-2">Nova transferência</Link>
                </>
              ) : null}
              <Link href="/a-pagar" className="block px-5 py-2.5 text-[15px] hover:bg-surface-2">Contas a pagar e receber</Link>
              <Link href="/cartoes" className="block px-5 py-2.5 text-[15px] hover:bg-surface-2">Faturas de cartão</Link>
            </div>
          </details>
        </div>
      </div>

      {activeFilters > 0 ? (
        <p className="flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
          {f.q ? <span className="rounded-full bg-surface px-3 py-1.5">“{f.q}”</span> : null}
          {f.account ? <span className="rounded-full bg-surface px-3 py-1.5">{[...accounts, ...cards].find((a) => a.id === f.account)?.name ?? 'Conta'}</span> : null}
          {f.category ? <span className="rounded-full bg-surface px-3 py-1.5">{categories.find((c) => c.id === f.category)?.name ?? 'Categoria'}</span> : null}
          {f.status ? <span className="rounded-full bg-surface px-3 py-1.5">{f.status === 'pago' ? 'Pagas' : 'Pendentes'}</span> : null}
          {f.mine ? <span className="rounded-full bg-surface px-3 py-1.5">Só minhas</span> : null}
          <Link href={qs({ q: '', conta: '', categoria: '', situacao: '', meus: '' })} className="flex items-center gap-1 font-semibold text-brand-strong">
            <X size={14} aria-hidden /> Limpar filtros
          </Link>
        </p>
      ) : null}

      {/* Quatro lado a lado só quando cabem; senão 2×2 (valores nunca cortados). */}
      <div className="@container hidden md:block">
        <section className="grid grid-cols-2 gap-4 @[1100px]:grid-cols-4 @max-[1099px]:[&>*:last-child:nth-child(odd)]:col-span-2">
          {summary.map((c) => (
            <SummaryCard key={c.label} {...c} />
          ))}
        </section>
      </div>

      <section className="overflow-visible rounded-[25px] bg-surface shadow-[0_2px_1px_-1px_rgba(0,0,0,.2),0_1px_1px_0_rgba(0,0,0,.14),0_1px_3px_0_rgba(0,0,0,.12)]">
        <nav aria-label="Mês" className="flex items-center justify-center gap-6 px-4 py-5">
          <Link href={qs({ mes: shiftMonth(month, -1) })} aria-label="Mês anterior" className="grid size-10 place-items-center rounded-full text-brand hover:bg-surface-2">
            <ChevronLeft size={26} aria-hidden />
          </Link>
          <span className="rounded-full border border-brand px-5 py-2 text-[15px]">
            <span className="font-semibold text-brand-strong">{monthLabel(month).split(' de ')[0]}</span> <span className="text-ink-2">{month.slice(0, 4)}</span>
          </span>
          <Link href={qs({ mes: shiftMonth(month, 1) })} aria-label="Próximo mês" className="grid size-10 place-items-center rounded-full text-brand hover:bg-surface-2">
            <ChevronRight size={26} aria-hidden />
          </Link>
        </nav>

        {/* Computador: tabela */}
        <div className="hidden lg:block">
          <TransactionsTable
            rows={rows}
            dayFooter={dayFooter}
            workspaceId={ws}
            month={month}
            canWrite={canWrite}
            shared={shared}
            emptyText={emptyText}
            variant={f.type === 'transferencias' ? 'transfer' : 'default'}
          />
        </div>

        {/* Celular e tablet: lista por dia, como no Mobills */}
        <div className="flex flex-col pb-4 lg:hidden">
          <div className="mx-4 mb-2 grid grid-cols-2 gap-3 border-b border-border pb-4 md:hidden">
            {mobileSummary.map((c, i) => (
              <Link key={c.label} href={c.href} className="flex min-w-0 items-center gap-3">
                {i === 0 ? <Lock size={26} strokeWidth={1.25} className="shrink-0 text-ink-2" aria-hidden /> : <Wallet size={26} strokeWidth={1.25} className="shrink-0 text-ink-2" aria-hidden />}
                <span className="min-w-0">
                  <span className="block truncate text-[14px] text-ink-2" style={{ fontFamily: 'var(--font-heading)' }}>{c.label}</span>
                  <span className={`num sensitive block truncate text-[19px] font-medium ${c.value < 0 ? 'text-expense' : c.tone}`}>{formatBRL(c.value)}</span>
                </span>
              </Link>
            ))}
          </div>
          {items.length === 0 ? (
            <p className="flex flex-col items-center gap-3 py-10 text-center text-[15px]">
              <span className="grid size-16 place-items-center rounded-full bg-brand-tint text-brand" aria-hidden>
                <SearchX size={30} />
              </span>
              {emptyText}
              {canWrite && data.items.length === 0 ? (
                <>
                  {' '}
                  <Link href={qs({ novo: 'despesa' })} scroll={false} className="font-semibold text-brand">Lançar agora</Link>
                </>
              ) : null}
            </p>
          ) : (
            [...days.entries()].map(([date, list]) => (
              <section key={date} aria-label={weekdayLabel(date, today)} className="pt-3">
                <h2 className="px-4 pb-1 text-[19px] font-medium" style={{ fontFamily: 'var(--font-heading)' }}>{weekdayLabel(date, today)}</h2>
                <ul>
                  {list.map((t) => {
                    const r = toRow(t, month, today, editHref);
                    const sub = [r.categoryLabel, r.account, t.series?.type === 'recurring' ? 'Fixa' : null, shared ? r.who : null].filter(Boolean).join(' | ');
                    return (
                      <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                        <Link href={r.href} className="flex min-w-0 flex-1 items-center gap-3.5">
                          <CategoryIcon category={t.category} special={r.special} size={46} />
                          <span className="min-w-0 flex-1">
                            <span className="flex min-w-0 items-center gap-1.5">
                              <span className={`truncate text-[16px] ${t.ignored ? 'text-ink-3 line-through' : ''}`}>{r.title}</span>
                              {r.whatsapp ? <WhatsappMark size={18} /> : null}
                            </span>
                            <span className="block truncate text-[14px] text-ink-2">{sub}</span>
                          </span>
                        </Link>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          <Link href={r.href} className={`num sensitive whitespace-nowrap text-[16px] ${r.tone === 'income' ? 'text-income' : r.tone === 'expense' ? 'text-expense' : r.tone === 'muted' ? 'text-ink-3 line-through' : ''}`}>
                            {r.tone === 'income' ? '+ ' : ''}
                            {formatBRL(r.amount)}
                          </Link>
                          {r.toggle ? <MobileToggle row={r} ws={ws} canWrite={canWrite} /> : null}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </div>
      </section>

      {newKind ? (
        <Modal
          title={newKind === 'receita' ? 'Nova receita' : newKind === 'transferencia' ? 'Nova transferência' : newKind === 'cartao' ? 'Nova despesa no cartão' : 'Nova despesa'}
          closeHref={qs({ novo: '', nconta: '', ncartao: '' })}
          fit
          accent={newKind === 'receita' ? 'income' : newKind === 'transferencia' ? 'transfer' : 'expense'}
        >
          <TransactionForm
            variant="modal"
            fixedKind
            workspaceId={ws}
            accounts={accounts}
            categories={categories}
            cards={cards}
            today={today}
            defaultKind={newKind === 'receita' ? 'income' : newKind === 'transferencia' ? 'transfer' : 'expense'}
            defaultCardId={newKind === 'cartao' ? (sp.ncartao && UUID.test(sp.ncartao) ? sp.ncartao : cards[0]?.id) : undefined}
            defaultAccountId={sp.nconta}
            cancelHref={qs({ novo: '', nconta: '', ncartao: '' })}
          />
        </Modal>
      ) : null}

      {editing ? (
        <Modal title={editing.kind === 'income' ? 'Editar receita' : 'Editar despesa'} closeHref={qs({ editar: '' })} fit accent={editing.kind === 'income' ? 'income' : 'expense'}>
          <TransactionForm
            variant="modal"
            workspaceId={ws}
            accounts={accounts}
            categories={categories}
            today={today}
            existing={editing}
            cancelHref={qs({ editar: '' })}
          />
          <div id="excluir" className="mt-6 flex flex-wrap items-center gap-2 border-t border-border pt-4">
            <span className="mr-auto text-[13px] text-ink-2">
              Lançado por {editing.createdBy.name}
              {editing.series ? (editing.series.type === 'installment' ? ` · parcela ${editing.series.number} de ${editing.series.total}` : ' · repete todo mês') : ''}
            </span>
            <form action={deleteTransactionAction}>
              <input type="hidden" name="workspaceId" value={ws} />
              <input type="hidden" name="id" value={editing.id} />
              <input type="hidden" name="month" value={month} />
              <input type="hidden" name="scope" value="this" />
              <button className="h-10 rounded-full px-4 text-[13px] font-semibold uppercase tracking-[0.4px] text-expense hover:bg-expense-tint">
                {editing.series ? 'Excluir só este' : 'Excluir'}
              </button>
            </form>
            {editing.series ? (
              <form action={deleteTransactionAction}>
                <input type="hidden" name="workspaceId" value={ws} />
                <input type="hidden" name="id" value={editing.id} />
                <input type="hidden" name="month" value={month} />
                <input type="hidden" name="scope" value="future" />
                <button className="h-10 rounded-full px-4 text-[13px] font-semibold uppercase tracking-[0.4px] text-expense hover:bg-expense-tint">Este e os próximos</button>
              </form>
            ) : null}
          </div>
        </Modal>
      ) : null}
    </AppShell>
  );
}

function MobileToggle({ row, ws, canWrite }: { row: Row; ws: string; canWrite: boolean }) {
  const { paid, late, word } = row.toggle!;
  // Pendente: alfinete vermelho (como no Mobills); pago: visto verde discreto.
  const icon = paid ? (
    <span className="grid size-6 place-items-center rounded-full bg-income-tint text-income" aria-hidden>
      <CircleCheck size={16} strokeWidth={2.25} />
    </span>
  ) : (
    <span className={`grid size-6 place-items-center rounded-full text-white ${late ? 'bg-expense' : 'bg-expense/80'}`} aria-hidden>
      <Pin size={13} strokeWidth={2.25} />
    </span>
  );
  if (!canWrite) return <span title={word}>{icon}</span>;
  return (
    <form action={togglePaidAction}>
      <input type="hidden" name="workspaceId" value={ws} />
      <input type="hidden" name="id" value={row.id} />
      <input type="hidden" name="paid" value={paid ? '0' : '1'} />
      <button aria-label={`${word}. Alternar situação de ${row.title}`} title={word} className="-m-2 grid place-items-center rounded-full p-2 hover:bg-surface-2">
        {icon}
      </button>
    </form>
  );
}
