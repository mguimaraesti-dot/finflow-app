import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowDown, ArrowLeftRight, ArrowUp, ChevronRight, CreditCard, Landmark, PiggyBank, Wallet, type LucideIcon } from 'lucide-react';
import { ACCOUNT_TYPE_LABELS, formatBRL, todayIn, type AccountType } from '@finflow/shared';
import { AppShell } from '@/components/app-shell';
import { CategoryDonut, expenseSlices } from '@/components/category-donut';
import { CategoryIcon } from '@/components/category-icon';
import { InvoiceStatusChip, shortDate } from '@/components/invoice-status';
import { api } from '@/lib/api';
import { monthLabel } from '@/lib/format';
import { getContext } from '@/lib/session';
import type { AccountSummary, CardSummary, TransactionList } from '@/lib/types';
import { NewAccountForm } from './new-account-form';

export const metadata: Metadata = { title: 'Início' };

const ACCOUNT_ICON: Record<string, LucideIcon> = { savings: PiggyBank, cash: Wallet, investment: PiggyBank };
const ACCOUNT_COLORS = ['#1c7ed6', '#e8590c', '#7048e8', '#2f9e44', '#d6336c', '#0c8599'];

function accountColor(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return ACCOUNT_COLORS[h % ACCOUNT_COLORS.length]!;
}

function Card({ title, href, linkLabel = 'Ver tudo', children }: { title: string; href?: string; linkLabel?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-[25px] bg-surface p-4 md:p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[16px] font-semibold">{title}</h2>
        {href ? (
          <Link href={href} className="flex items-center text-[13px] font-semibold text-brand">
            {linkLabel} <ChevronRight size={16} aria-hidden />
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}

export default async function Page() {
  const ctx = await getContext('/inicio');
  const today = todayIn('America/Sao_Paulo');
  const [accounts, month, cards] = await Promise.all([
    api<AccountSummary[]>(`/workspaces/${ctx.active.id}/accounts`, { returnTo: '/inicio' }),
    api<TransactionList>(`/workspaces/${ctx.active.id}/transactions?month=${today.slice(0, 7)}`, { returnTo: '/inicio' }),
    api<CardSummary[]>(`/workspaces/${ctx.active.id}/cards`, { returnTo: '/inicio' }),
  ]);
  const invoicesDue = cards.flatMap((c) => c.due.map((d) => ({ ...d, card: c })));
  const invoicesOpen = cards.reduce(
    (s, c) => s + c.due.reduce((x, d) => x + d.remaining, 0) + Math.max(c.currentInvoice.total - c.currentInvoice.paid, 0),
    0,
  );
  const upcoming = month.items
    .filter((t) => t.status === 'pending' && !t.ignored && t.kind === 'expense' && !t.card)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 4);
  const counted = accounts.filter((a) => a.includeInTotal);
  const total = counted.reduce((s, a) => s + a.currentBalance, 0);
  const projected = counted.reduce((s, a) => s + a.projectedBalance, 0) - invoicesOpen;
  const canWrite = ctx.active.role === 'owner' || ctx.active.role === 'editor';
  const slices = expenseSlices(month.items);

  const quick: [string, string, LucideIcon, string][] = [
    ['Despesa', '/lancamentos/novo', ArrowDown, 'bg-expense'],
    ['Receita', '/lancamentos/novo?tipo=receita', ArrowUp, 'bg-income'],
    ['Transferência', '/lancamentos/novo?tipo=transferencia', ArrowLeftRight, 'bg-info'],
    ['Cartão', cards[0] ? `/lancamentos/novo?cartao=${cards[0].id}` : '/cartoes', CreditCard, 'bg-brand'],
  ];

  return (
    <AppShell {...ctx} current="/inicio">
      {/* Saldo em destaque */}
      <section className="rounded-[25px] bg-brand px-5 py-6 text-on-brand">
        <p className="text-[13px] opacity-80">Saldo geral · {ctx.active.name}</p>
        <p className="num mt-1 text-[34px] font-semibold leading-[40px] tracking-[-0.5px]">{formatBRL(total)}</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="flex items-center gap-2.5 rounded-[20px] bg-black/10 p-3">
            <span className="hidden size-9 shrink-0 place-items-center rounded-full bg-on-brand/15 sm:grid" aria-hidden>
              <ArrowUp size={18} strokeWidth={2.25} />
            </span>
            <span className="min-w-0">
              <span className="block text-[12px] opacity-80">Receitas</span>
              <span className="num block text-[15px] font-semibold">{formatBRL(month.summary.income)}</span>
            </span>
          </div>
          <div className="flex items-center gap-2.5 rounded-[20px] bg-black/10 p-3">
            <span className="hidden size-9 shrink-0 place-items-center rounded-full bg-on-brand/15 sm:grid" aria-hidden>
              <ArrowDown size={18} strokeWidth={2.25} />
            </span>
            <span className="min-w-0">
              <span className="block text-[12px] opacity-80">Despesas</span>
              <span className="num block text-[15px] font-semibold">{formatBRL(month.summary.expense)}</span>
            </span>
          </div>
        </div>
        <p className="mt-4 flex justify-between text-[13px] opacity-90">
          <span>Previsto no fim do mês{invoicesOpen > 0 ? ', com faturas' : ''}</span>
          <span className="num font-semibold">{formatBRL(projected)}</span>
        </p>
      </section>

      {/* Atalhos */}
      {canWrite ? (
        <nav aria-label="Atalhos" className="grid grid-cols-4 gap-2">
          {quick.map(([label, href, Icon, bg]) => (
            <Link key={label} href={href} className="flex flex-col items-center gap-1.5 rounded-[20px] bg-surface py-3 text-[12px] font-semibold hover:bg-surface-2/60">
              <span className={`grid size-[46px] place-items-center rounded-full text-white ${bg}`} aria-hidden>
                <Icon size={20} strokeWidth={2.25} />
              </span>
              {label}
            </Link>
          ))}
        </nav>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Contas">
          {accounts.length === 0 ? (
            <p className="text-[15px] text-ink-2">Cadastre sua primeira conta para ver seu saldo.</p>
          ) : (
            <ul className="flex flex-col">
              {accounts.map((a) => {
                const Icon = ACCOUNT_ICON[a.type] ?? Landmark;
                return (
                  <li key={a.id} className="flex items-center gap-3 border-t border-border py-2.5 first:border-t-0 first:pt-0">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full text-white" style={{ background: accountColor(a.name) }} aria-hidden>
                      <Icon size={18} strokeWidth={2} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px]">{a.name}</span>
                      <span className="block text-[12px] text-ink-2">
                        {ACCOUNT_TYPE_LABELS[a.type as AccountType] ?? 'Conta'}
                        {a.includeInTotal ? '' : ' · fora do total'}
                      </span>
                    </span>
                    <span className={`num text-[15px] font-semibold ${a.currentBalance < 0 ? 'text-expense' : ''}`}>{formatBRL(a.currentBalance)}</span>
                  </li>
                );
              })}
            </ul>
          )}
          {canWrite ? <NewAccountForm workspaceId={ctx.active.id} /> : <p className="text-[13px] text-ink-2">Você tem acesso só de leitura neste espaço.</p>}
        </Card>

        <Card title={`Despesas de ${monthLabel(today.slice(0, 7)).split(' de ')[0]!.toLowerCase()}`} href="/lancamentos?filtro=despesas" linkLabel="Ver">
          {slices.length === 0 ? <p className="text-[15px] text-ink-2">Nenhuma despesa neste mês ainda.</p> : <CategoryDonut slices={slices} />}
        </Card>

        <Card title="A pagar" href="/a-pagar">
          {upcoming.length === 0 && invoicesDue.length === 0 ? (
            <p className="text-[15px] text-ink-2">Nada pendente neste mês.</p>
          ) : (
            <ul className="flex flex-col">
              {invoicesDue.map((d) => (
                <li key={`${d.card.id}-${d.month}`} className="border-t border-border first:border-t-0">
                  <Link href={`/cartoes/${d.card.id}?mes=${d.month}`} className="flex items-center gap-3 py-2.5">
                    <CategoryIcon category={null} special="invoice" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px]">Fatura {d.card.name}</span>
                      <span className={`block text-[12px] ${d.dueDate < today ? 'font-semibold text-expense' : 'text-ink-2'}`}>
                        {d.dueDate < today ? 'Vencida em ' : 'Vence em '}
                        {shortDate(d.dueDate)}
                      </span>
                    </span>
                    <span className="num text-[15px] font-semibold text-expense">{formatBRL(d.remaining)}</span>
                  </Link>
                </li>
              ))}
              {upcoming.map((t) => (
                <li key={t.id} className="border-t border-border first:border-t-0">
                  <Link href={`/lancamentos/${t.id}`} className="flex items-center gap-3 py-2.5">
                    <CategoryIcon category={t.category} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px]">{t.description}</span>
                      <span className={`block text-[12px] ${t.date < today ? 'font-semibold text-expense' : 'text-ink-2'}`}>
                        {t.date < today ? 'Vencido em ' : 'Vence em '}
                        {shortDate(t.date)}
                      </span>
                    </span>
                    <span className="num text-[15px] font-semibold text-expense">{formatBRL(t.amount)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Cartões de crédito" href="/cartoes">
          {cards.length === 0 ? (
            <Link href="/cartoes" className="text-[15px] font-semibold text-brand">Cadastrar um cartão de crédito</Link>
          ) : (
            <ul className="flex flex-col">
              {cards.map((c) => {
                const pct = c.limit > 0 ? Math.min(100, Math.round((c.used / c.limit) * 100)) : 0;
                return (
                  <li key={c.id} className="border-t border-border first:border-t-0">
                    <Link href={`/cartoes/${c.id}`} className="flex flex-col gap-2 py-2.5">
                      <span className="flex items-center gap-3">
                        <CategoryIcon category={null} special="invoice" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px]">{c.name}</span>
                          <span className="block text-[12px] text-ink-2">
                            Fatura de {monthLabel(c.currentInvoice.month).split(' de ')[0]!.toLowerCase()} · vence {shortDate(c.currentInvoice.dueDate)}
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          <span className="num text-[15px] font-semibold">{formatBRL(Math.max(c.currentInvoice.total - c.currentInvoice.paid, 0))}</span>
                          <InvoiceStatusChip status={c.currentInvoice.status} />
                        </span>
                      </span>
                      <span className="flex items-center gap-2 text-[12px] text-ink-2">
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-track">
                          <span className={`block h-full rounded-full ${pct >= 90 ? 'bg-expense' : 'bg-brand'}`} style={{ width: `${pct}%` }} />
                        </span>
                        disponível <span className="num font-semibold text-ink">{formatBRL(c.available)}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
