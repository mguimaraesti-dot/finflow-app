import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Landmark,
  LayoutGrid,
  PieChart,
  Plus,
  type LucideIcon,
  Target,
} from 'lucide-react';
import { ACCOUNT_TYPE_LABELS, formatBRL, isValidMonth, shiftMonth, todayIn, type AccountType } from '@finflow/shared';
import { setHomeWidgetsAction } from '@/app/actions';
import { AccountIcon } from '@/components/account-icon';
import { AppShell } from '@/components/app-shell';
import { SummaryCard } from '@/components/summary-card';
import { HideValuesButton } from '@/components/hide-values';
import { CategoryDonut, categorySlices } from '@/components/category-donut';
import { CategoryIcon } from '@/components/category-icon';
import { InvoiceStatusChip, shortDate } from '@/components/invoice-status';
import { api } from '@/lib/api';
import { monthLabel } from '@/lib/format';
import { HOME_WIDGETS, type HomeWidget } from '@/lib/home';
import { getContext } from '@/lib/session';
import type { AccountSummary, BudgetView, CardSummary, TransactionList } from '@/lib/types';
import { BudgetBar } from '@/components/budget-bar';

export const metadata: Metadata = { title: 'Dashboard' };

const shadow = 'shadow-[0_2px_1px_-1px_rgba(0,0,0,.2),0_1px_1px_0_rgba(0,0,0,.14),0_1px_3px_0_rgba(0,0,0,.12)]';

function Panel({ title, href, linkLabel = 'Ver mais', action, children }: { title: string; href?: string; linkLabel?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[16px] font-semibold" style={{ fontFamily: 'var(--font-heading)' }}>{title}</h2>
        {action}
      </div>
      <div className={`overflow-hidden rounded-[25px] bg-surface ${shadow}`}>
        <div className="p-4 md:p-5">{children}</div>
        {href ? (
          <Link href={href} className="block border-t border-border py-3.5 text-center text-[13px] font-semibold uppercase tracking-[0.4px] text-brand hover:bg-surface-2/50">
            {linkLabel}
          </Link>
        ) : null}
      </div>
    </section>
  );
}

function Empty({ icon: Icon, title, hint, cta }: { icon: LucideIcon; title: string; hint: string; cta?: { label: string; href: string } }) {
  return (
    <div className="flex flex-col items-center gap-2 py-4 text-center">
      <Icon size={30} strokeWidth={1.25} className="text-ink-2" aria-hidden />
      <p className="text-[14px] font-semibold">{title}</p>
      <p className="max-w-[340px] text-[13px] text-ink-2">{hint}</p>
      {cta ? (
        <Link href={cta.href} className="mt-1 rounded-full bg-brand px-4 py-2 text-[12px] font-semibold uppercase tracking-[0.4px] text-on-brand">
          {cta.label}
        </Link>
      ) : null}
    </div>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const sp = await searchParams;
  const ctx = await getContext('/inicio');
  const today = todayIn('America/Sao_Paulo');
  const thisMonth = today.slice(0, 7);
  const month = sp.mes && isValidMonth(sp.mes) ? sp.mes : thisMonth;
  const here = `/inicio?mes=${month}`;
  const ws = `/workspaces/${ctx.active.id}`;
  const hidden = new Set(((await cookies()).get('ff_home')?.value ?? '').split(','));
  const show = (w: HomeWidget) => !hidden.has(w);
  const [accounts, list, cards, budget] = await Promise.all([
    api<AccountSummary[]>(`${ws}/accounts?month=${month}`, { returnTo: here }),
    api<TransactionList>(`${ws}/transactions?month=${month}`, { returnTo: here }),
    api<CardSummary[]>(`${ws}/cards`, { returnTo: here }),
    show('planejamento') ? api<BudgetView>(`${ws}/budgets?month=${month}`, { returnTo: here }) : Promise.resolve(null),
  ]);
  const canWrite = ctx.active.role === 'owner' || ctx.active.role === 'editor';
  const monthName = monthLabel(month).split(' de ')[0]!.toLowerCase();

  const counted = accounts.filter((a) => a.includeInTotal);
  const balance = counted.reduce(
    (s, a) => s + (month === thisMonth ? a.currentBalance : month < thisMonth ? (a.monthEndBalance ?? a.currentBalance) : (a.monthEndProjected ?? a.projectedBalance)),
    0,
  );
  const balanceLabel = month === thisMonth ? 'Saldo atual' : month < thisMonth ? 'Saldo no fim do mês' : 'Saldo previsto';
  const cardSpend = list.items.filter((t) => t.card && t.kind === 'expense' && !t.ignored).reduce((s, t) => s + t.amount, 0);
  const { income, expense } = list.summary;
  const expenseSlices = categorySlices(list.items, 'expense', 6);
  const incomeSlices = categorySlices(list.items, 'income', 6);

  const invoicesDue = cards.flatMap((c) => c.due.map((d) => ({ ...d, card: c })));
  const upcoming = list.items
    .filter((t) => t.status === 'pending' && !t.ignored && t.kind === 'expense' && !t.card)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5);

  const steps: [string, boolean, string][] = [
    ['Cadastre uma conta', accounts.length > 0, '/contas?nova=1'],
    ['Registre um lançamento', list.items.length > 0 || accounts.some((a) => a.currentBalance !== a.initialBalance), '/lancamentos?novo=despesa'],
    ['Cadastre um cartão de crédito', cards.length > 0, '/cartoes'],
    ['Crie um espaço compartilhado', ctx.workspaces.some((w) => w.type === 'shared'), '/espacos'],
  ];
  const done = steps.filter((s) => s[1]).length;

  // "Pendências e alertas" do celular, como no Mobills.
  const pendingOf = (kind: 'expense' | 'income') => list.items.filter((t) => t.kind === kind && t.status === 'pending' && !t.ignored && !t.card);
  const alerts = [
    { label: 'Despesas pendentes', items: pendingOf('expense'), tone: 'text-expense', icon: ArrowDown, href: `/lancamentos?mes=${month}&filtro=despesas&situacao=pendente` },
    { label: 'Receitas pendentes', items: pendingOf('income'), tone: 'text-income', icon: ArrowUp, href: `/lancamentos?mes=${month}&filtro=receitas&situacao=pendente` },
  ]
    .map((a) => ({ ...a, count: a.items.length, total: a.items.reduce((sum, t) => sum + t.amount, 0) }))
    .filter((a) => a.count > 0);
  if (invoicesDue.length > 0) {
    alerts.push({ label: 'Faturas em aberto', items: [], tone: 'text-credit', icon: CreditCard, href: '/cartoes', count: invoicesDue.length, total: invoicesDue.reduce((sum, d) => sum + d.remaining, 0) });
  }
  const pct = Math.round((done / steps.length) * 100);

  const nav = (m: string) => `/inicio?mes=${m}`;
  const maxBar = Math.max(income, expense, 1);

  const passos =
    show('passos') && canWrite && done < steps.length ? (
      <Panel title="Primeiros passos">
        <p className="text-[14px] font-semibold">Comece a organizar sua vida financeira por aqui</p>
        <div className="mt-3 flex items-center gap-3">
          <span className="num text-[12px] font-semibold">{pct}%</span>
          <span className="h-4 flex-1 overflow-hidden rounded-full bg-track">
            <span className="block h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
          </span>
        </div>
        <ul className="mt-3 flex flex-col">
          {steps.map(([label, ok, href]) => (
            <li key={label}>
              <Link href={href} className="flex items-center gap-3 rounded-[12px] py-2.5 hover:bg-surface-2/50" aria-disabled={ok}>
                <span className={`grid size-7 shrink-0 place-items-center rounded-full ${ok ? 'bg-income text-white' : 'border border-border'}`} aria-hidden>
                  {ok ? <Check size={16} strokeWidth={3} /> : null}
                </span>
                <span className={`text-[14px] font-semibold ${ok ? 'text-ink-2 line-through' : ''}`}>{label}</span>
                <span className="sr-only">{ok ? '(feito)' : '(pendente)'}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Panel>
    ) : null;

  const despesas = show('despesas') ? (
    <Panel title="Despesas por categoria" href={expenseSlices.length ? `/lancamentos?mes=${month}&filtro=despesas` : undefined}>
      {expenseSlices.length ? (
        <CategoryDonut slices={expenseSlices} big />
      ) : (
        <Empty icon={PieChart} title={`Nenhuma despesa em ${monthName}.`} hint="Registre seus gastos pelo botão Novo para ver para onde vai o seu dinheiro." />
      )}
    </Panel>
  ) : null;

  const receitas = show('receitas') ? (
    <Panel title="Receitas por categoria" href={`/lancamentos?mes=${month}&filtro=receitas`}>
      {incomeSlices.length ? (
        <CategoryDonut slices={incomeSlices} big label="Receitas por categoria" />
      ) : (
        <Empty icon={PieChart} title={`Nenhuma receita em ${monthName}.`} hint="Registre o que você recebe pelo botão Novo para ver de onde vem o seu dinheiro." />
      )}
    </Panel>
  ) : null;

  const balanco = show('balanco') ? (
    <Panel title="Balanço mensal" href={`/lancamentos?mes=${month}`}>
      <div className="flex items-stretch gap-6 md:gap-10">
        <div className="flex h-[128px] items-end gap-2 pl-2" aria-hidden>
          <span className="w-4 rounded-full bg-income" style={{ height: `${Math.max(6, (income / maxBar) * 100)}%` }} />
          <span className="w-4 rounded-full bg-expense" style={{ height: `${Math.max(6, (expense / maxBar) * 100)}%` }} />
        </div>
        <dl className="flex min-w-0 flex-1 flex-col justify-center gap-2 text-[14px]">
          <div className="flex justify-between gap-3">
            <dt className="font-semibold">Receitas</dt>
            <dd className="num text-income">{formatBRL(income)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="font-semibold">Despesas</dt>
            <dd className="num text-expense">{formatBRL(expense)}</dd>
          </div>
          <div className="mt-1 flex justify-between gap-3 border-t border-border pt-3">
            <dt className="font-semibold">Balanço</dt>
            <dd className={`num font-semibold ${income - expense < 0 ? 'text-expense' : ''}`}>{formatBRL(income - expense)}</dd>
          </div>
        </dl>
      </div>
    </Panel>
  ) : null;

  const contas = show('contas') ? (
    <Panel title="Contas" href="/contas">
      {accounts.length === 0 ? (
        <Empty icon={Landmark} title="Você ainda não tem contas." hint="Cadastre sua conta bancária ou carteira para acompanhar o saldo." cta={canWrite ? { label: 'Adicionar conta', href: '/contas?nova=1' } : undefined} />
      ) : (
        <ul className="flex flex-col">
          {accounts.map((a) => (
            <li key={a.id} className="border-t border-border first:border-t-0">
              <Link href={`/contas?conta=${a.id}`} className="flex items-center gap-3 py-2.5">
                <AccountIcon account={a} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px]">{a.name}</span>
                  <span className="block text-[12px] text-ink-2">
                    {ACCOUNT_TYPE_LABELS[a.type as AccountType] ?? 'Conta'}
                    {a.includeInTotal ? '' : ' · fora do total'}
                  </span>
                </span>
                <span className={`num text-[15px] font-semibold ${a.currentBalance < 0 ? 'text-expense' : ''}`}>{formatBRL(a.currentBalance)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  ) : null;

  const cartoes = show('cartoes') ? (
    <Panel title="Cartões de crédito" href={cards.length ? '/cartoes' : undefined}>
      {cards.length === 0 ? (
        <Empty icon={CreditCard} title="Você ainda não tem cartões de crédito." hint="Cadastre seus cartões para acompanhar faturas e limite." cta={canWrite ? { label: 'Adicionar cartão', href: '/cartoes' } : undefined} />
      ) : (
        <ul className="flex flex-col">
          {cards.map((c) => {
            const used = c.limit > 0 ? Math.min(100, Math.round((c.used / c.limit) * 100)) : 0;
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
                      <span className={`block h-full rounded-full ${used >= 90 ? 'bg-expense' : 'bg-credit'}`} style={{ width: `${used}%` }} />
                    </span>
                    disponível <span className="num font-semibold text-ink">{formatBRL(c.available)}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  ) : null;

  const apagar = show('apagar') ? (
    <Panel title="A pagar" href="/a-pagar">
      {upcoming.length === 0 && invoicesDue.length === 0 ? (
        <Empty icon={Check} title={`Nada pendente em ${monthName}.`} hint="Contas e faturas em aberto aparecem aqui." />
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
              <Link href={`/lancamentos?mes=${month}&editar=${t.id}`} className="flex items-center gap-3 py-2.5">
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
    </Panel>
  ) : null;

  // Mostra primeiro as categorias mais perto (ou além) do limite.
  const budgetRows = budget ? [...budget.items].sort((a, b) => b.spent / b.planned - a.spent / a.planned).slice(0, 4) : [];
  const planejamento = budget ? (
    <Panel title="Planejamento do mês" href={`/planejamento?mes=${month}`} linkLabel={budget.items.length ? 'Ver mais' : 'Planejar'}>
      {budget.items.length === 0 ? (
        <Empty icon={Target} title="Sem planejamento neste mês" hint="Defina quanto quer gastar por categoria e acompanhe aqui o quanto já foi." />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex items-baseline justify-between text-[13px] text-ink-2">
            <span>
              Gasto <span className="sensitive num font-semibold text-ink">{formatBRL(budget.totals.spentPlanned)}</span> de{' '}
              <span className="sensitive num">{formatBRL(budget.totals.planned)}</span>
            </span>
            <span className="num">{budget.items.length} {budget.items.length === 1 ? 'categoria' : 'categorias'}</span>
          </div>
          <ul className="flex flex-col gap-4">
            {budgetRows.map((i) => (
              <li key={i.category.id} className="flex">
                <BudgetBar category={i.category} planned={i.planned} spent={i.spent} compact />
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  ) : null;

  const left = [passos, despesas, balanco, contas].filter(Boolean);
  const right = [receitas, planejamento, cartoes, apagar].filter(Boolean);

  return (
    <AppShell {...ctx} current="/inicio">
      <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-5 md:gap-7">
        {/* Celular: topo no estilo do Mobills */}
        <section aria-label="Saldo do mês" className="-mx-4 -mt-4 flex flex-col items-center rounded-b-[32px] bg-surface px-5 pb-6 pt-1 shadow-[0_2px_8px_rgba(0,0,0,.25)] md:hidden">
          <nav aria-label="Mês" className="flex items-center gap-1">
            <Link href={nav(shiftMonth(month, -1))} aria-label="Mês anterior" className="grid size-10 place-items-center rounded-full text-ink-2">
              <ChevronLeft size={22} aria-hidden />
            </Link>
            <span className="min-w-[130px] text-center text-[22px] font-medium capitalize" style={{ fontFamily: 'var(--font-heading)' }}>
              {monthName}
              {month.slice(0, 4) !== today.slice(0, 4) ? <span className="text-ink-2"> {month.slice(0, 4)}</span> : null}
            </span>
            <Link href={nav(shiftMonth(month, 1))} aria-label="Próximo mês" className="grid size-10 place-items-center rounded-full text-ink-2">
              <ChevronRight size={22} aria-hidden />
            </Link>
          </nav>
          {month !== thisMonth ? (
            <Link href="/inicio" className="text-[12px] font-semibold text-brand">Voltar para o mês atual</Link>
          ) : null}
          <p className="mt-3 text-[16px] text-ink-2" style={{ fontFamily: 'var(--font-heading)' }}>{balanceLabel === 'Saldo atual' ? 'Saldo em contas' : balanceLabel}</p>
          <p className={`num sensitive text-[38px] font-medium leading-tight ${balance < 0 ? 'text-expense' : ''}`}>{formatBRL(balance)}</p>
          <HideValuesButton />
          <div className="mt-2 grid w-full grid-cols-2 gap-2">
            <Link href={`/lancamentos?mes=${month}&filtro=receitas`} className="flex min-w-0 items-center gap-2.5">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-income text-white" aria-hidden>
                <ArrowUp size={22} />
              </span>
              <span className="min-w-0">
                <span className="block text-[14px] text-ink-2" style={{ fontFamily: 'var(--font-heading)' }}>Receitas</span>
                <span className="num sensitive block whitespace-nowrap text-[clamp(14px,4.4vw,19px)] font-medium text-income">{formatBRL(income)}</span>
              </span>
            </Link>
            <Link href={`/lancamentos?mes=${month}&filtro=despesas`} className="flex min-w-0 items-center gap-2.5">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-expense text-white" aria-hidden>
                <ArrowDown size={22} />
              </span>
              <span className="min-w-0">
                <span className="block text-[14px] text-ink-2" style={{ fontFamily: 'var(--font-heading)' }}>Despesas</span>
                <span className="num sensitive block whitespace-nowrap text-[clamp(14px,4.4vw,19px)] font-medium text-expense">{formatBRL(expense)}</span>
              </span>
            </Link>
          </div>
        </section>

        {alerts.length > 0 ? (
          <section aria-label="Pendências e alertas" className="flex flex-col gap-3 md:hidden">
            <h2 className="px-1 text-[20px] font-medium" style={{ fontFamily: 'var(--font-heading)' }}>Pendências e alertas</h2>
            <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
              {alerts.map((a) => (
                <Link key={a.label} href={a.href} className="relative flex w-[160px] shrink-0 snap-start flex-col gap-6 rounded-[22px] bg-surface p-4">
                  <a.icon size={28} strokeWidth={1.25} className="text-ink-2" aria-hidden />
                  <span className="absolute right-3 top-3 grid h-7 min-w-7 place-items-center rounded-full bg-expense px-2 text-[12px] font-bold text-white">+{a.count}</span>
                  <span>
                    <span className="block text-[14px] text-ink-2">{a.label}</span>
                    <span className={`num sensitive block text-[18px] font-medium ${a.tone}`}>{formatBRL(a.total)}</span>
                  </span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {show('contas') ? (
          <section aria-label="Contas" className="flex flex-col gap-3 md:hidden">
            <h2 className="px-1 text-[20px] font-medium" style={{ fontFamily: 'var(--font-heading)' }}>Contas</h2>
            <div className="overflow-hidden rounded-[22px] bg-surface">
              {accounts.length === 0 ? (
                <Empty icon={Landmark} title="Você ainda não tem contas." hint="Cadastre sua conta bancária ou carteira para acompanhar o saldo." cta={canWrite ? { label: 'Adicionar conta', href: '/contas?nova=1' } : undefined} />
              ) : (
                <ul>
                  {accounts.map((a) => (
                    <li key={a.id} className="flex items-center gap-3 border-t border-border px-4 py-3 first:border-t-0">
                      <Link href={`/contas?conta=${a.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                        <AccountIcon account={a} />
                        <span className="min-w-0">
                          <span className="block truncate text-[16px]">{a.name}</span>
                          <span className={`num sensitive block text-[15px] ${a.currentBalance < 0 ? 'text-expense' : 'text-income'}`}>{formatBRL(a.currentBalance)}</span>
                        </span>
                      </Link>
                      {canWrite ? (
                        <Link href={`/lancamentos?novo=despesa&nconta=${a.id}`} aria-label={`Lançar em ${a.name}`} className="grid size-11 place-items-center rounded-full text-brand hover:bg-surface-2">
                          <Plus size={26} aria-hidden />
                        </Link>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        ) : null}

        <nav aria-label="Mês" className="hidden items-center justify-center gap-3 md:flex">
          <Link href={nav(shiftMonth(month, -1))} aria-label="Mês anterior" className="grid size-10 place-items-center rounded-full text-brand hover:bg-surface">
            <ChevronLeft size={24} aria-hidden />
          </Link>
          <span className="min-w-[150px] rounded-full border border-border px-5 py-2 text-center text-[14px]">
            <span className="font-semibold">{monthName}</span>
            {month.slice(0, 4) !== today.slice(0, 4) ? <span className="text-ink-2"> {month.slice(0, 4)}</span> : null}
          </span>
          <Link href={nav(shiftMonth(month, 1))} aria-label="Próximo mês" className="grid size-10 place-items-center rounded-full text-brand hover:bg-surface">
            <ChevronRight size={24} aria-hidden />
          </Link>
        </nav>
        {month !== thisMonth ? (
          <Link href="/inicio" className="-mt-3 hidden self-center text-[13px] font-semibold text-brand md:block">Voltar para o mês atual</Link>
        ) : null}

        <h1 className="hidden text-[26px] font-medium md:block" style={{ fontFamily: 'var(--font-heading)' }}>Dashboard</h1>

        <div className="@container hidden md:block">
        <section aria-label="Resumo do mês" className="grid grid-cols-2 gap-4 @[1100px]:grid-cols-4">
          <SummaryCard label={balanceLabel} value={balance} icon={Landmark} color="bg-balance" href="/contas" />
          <SummaryCard label="Receitas" value={income} icon={ArrowUp} color="bg-income" href={`/lancamentos?mes=${month}&filtro=receitas`} />
          <SummaryCard label="Despesas" value={expense} icon={ArrowDown} color="bg-expense" href={`/lancamentos?mes=${month}&filtro=despesas`} />
          <SummaryCard label="Cartão de crédito" value={cardSpend} icon={CreditCard} color="bg-credit" href="/cartoes" />
        </section>
        </div>

        {/* Celular: uma coluna na ordem de importância; computador: duas colunas como no painel. */}
        <div className="flex flex-col gap-5 lg:hidden">
          {[passos, despesas, planejamento, receitas, balanco, apagar, cartoes].filter(Boolean).map((el, i) => (
            <div key={i}>{el}</div>
          ))}
        </div>
        <div className="hidden items-start gap-5 lg:grid lg:grid-cols-2">
          <div className="flex flex-col gap-6">{left.map((el, i) => <div key={i}>{el}</div>)}</div>
          <div className="flex flex-col gap-6">{right.map((el, i) => <div key={i}>{el}</div>)}</div>
        </div>

        <details className="group self-center">
          <summary className="flex cursor-pointer list-none flex-col items-center gap-2 rounded-[20px] px-4 py-3 text-[13px] font-semibold uppercase tracking-[0.4px] text-ink-2 hover:bg-surface">
            <LayoutGrid size={28} strokeWidth={1.25} aria-hidden />
            Gerenciar tela inicial
          </summary>
          <form action={setHomeWidgetsAction} className={`mt-2 flex w-[300px] flex-col gap-1 rounded-[20px] bg-surface p-4 ${shadow}`}>
            <p className="pb-1 text-[13px] text-ink-2">Escolha o que aparece no Dashboard:</p>
            {HOME_WIDGETS.map(([key, label]) => (
              <label key={key} className="flex items-center gap-3 rounded-[12px] px-1 py-2 text-[14px] hover:bg-surface-2/50">
                <input type="checkbox" name="show" value={key} defaultChecked={show(key)} className="size-4 accent-[var(--brand)]" />
                {label}
              </label>
            ))}
            <button className="mt-2 rounded-full bg-brand py-2.5 text-[13px] font-semibold uppercase tracking-[0.4px] text-on-brand">Salvar</button>
          </form>
        </details>

      </div>
    </AppShell>
  );
}
