import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowDown, ArrowUp, ChevronDown, ChevronLeft, ChevronRight, Landmark, Scale, TrendingDown, TrendingUp } from 'lucide-react';
import { REPORT_PERIODS, formatBRL, isValidMonth, periodRange, shiftMonth, todayIn } from '@finflow/shared';
import { AppShell } from '@/components/app-shell';
import { CategoryIcon, categoryStyle } from '@/components/category-icon';
import { BalanceLine, MonthlyBars } from '@/components/report-charts';
import { SummaryCard } from '@/components/summary-card';
import { api } from '@/lib/api';
import { monthLabel } from '@/lib/format';
import { getContext } from '@/lib/session';
import type { CategoryReport, MonthlyReport } from '@/lib/types';

export const metadata: Metadata = { title: 'Relatórios' };

const card = 'rounded-[25px] bg-surface shadow-[0_2px_1px_-1px_rgba(0,0,0,.2),0_1px_1px_0_rgba(0,0,0,.14),0_1px_3px_0_rgba(0,0,0,.12)]';
const TABS = [
  ['categorias', 'Categorias', 'Categorias'],
  ['mensal', 'Receitas x despesas', 'Mensal'],
  ['saldo', 'Saldo', 'Saldo'],
] as const;
type Tab = (typeof TABS)[number][0];

function pct(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

function periodText(from: string, to: string) {
  const a = monthLabel(from).toLowerCase();
  const b = monthLabel(to).toLowerCase();
  if (from === to) return a;
  return from.slice(0, 4) === to.slice(0, 4) ? `${a.split(' de ')[0]} a ${b}` : `${a} a ${b}`;
}

function TableView({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="group mt-2 border-t border-border pt-3">
      <summary className="flex cursor-pointer list-none items-center gap-1 text-[13px] font-semibold text-brand">
        Ver em tabela <ChevronDown size={16} className="transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[420px] text-[13px]">
          <thead>
            <tr className="text-left text-ink-2">
              {head.map((h, i) => (
                <th key={h} className={`py-1.5 font-medium ${i ? 'text-right' : ''}`}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={String(r[0])} className="border-t border-border">
                {r.map((c, i) => (
                  <td key={i} className={`py-1.5 ${i ? 'num text-right' : 'capitalize'}`}>{c}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ aba?: string; periodo?: string; ate?: string; tipo?: string }> }) {
  const sp = await searchParams;
  const tab: Tab = TABS.some(([k]) => k === sp.aba) ? (sp.aba as Tab) : 'categorias';
  const today = todayIn('America/Sao_Paulo');
  const end = sp.ate && isValidMonth(sp.ate) ? sp.ate : today.slice(0, 7);
  const defaultPeriod = tab === 'categorias' ? '1' : '6';
  const period = REPORT_PERIODS.some(([k]) => k === sp.periodo) ? sp.periodo! : defaultPeriod;
  const kind = sp.tipo === 'receitas' ? 'income' : 'expense';
  const { from, to } = periodRange(end, Number(period));
  const qs = (over: Record<string, string>) => {
    const p = new URLSearchParams({ aba: tab, periodo: period, ate: end, ...(tab === 'categorias' ? { tipo: kind === 'income' ? 'receitas' : 'despesas' } : {}), ...over });
    return `/relatorios?${p.toString()}`;
  };
  const here = qs({});
  const ctx = await getContext(here);
  const ws = `/workspaces/${ctx.active.id}`;
  const [monthly, cats] = await Promise.all([
    tab !== 'categorias' ? api<MonthlyReport>(`${ws}/reports/monthly?from=${from}&to=${to}`, { returnTo: here }) : Promise.resolve(null),
    tab === 'categorias' ? api<CategoryReport>(`${ws}/reports/categories?from=${from}&to=${to}&kind=${kind}`, { returnTo: here }) : Promise.resolve(null),
  ]);
  const step = Number(period);

  return (
    <AppShell {...ctx} current="/relatorios">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-[26px] font-medium md:text-[32px]" style={{ fontFamily: 'var(--font-heading)' }}>Relatórios</h1>
        <nav aria-label="Relatório" className="order-last grid w-full grid-cols-3 rounded-full bg-surface p-[3px] text-[12px] font-semibold sm:text-[13px] md:order-none md:w-auto">
          {TABS.map(([key, label, short]) => (
            <Link
              key={key}
              href={`/relatorios?aba=${key}&ate=${end}`}
              aria-current={tab === key ? 'page' : undefined}
              className="rounded-full px-2 py-2.5 text-center text-ink-2 aria-[current=page]:bg-brand aria-[current=page]:text-on-brand md:px-5"
            >
              <span className="sm:hidden">{short}</span>
              <span className="hidden sm:inline">{label}</span>
            </Link>
          ))}
        </nav>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Período" className="flex gap-1.5">
          {REPORT_PERIODS.map(([key, label]) => (
            <Link key={key} href={qs({ periodo: key })} aria-current={period === key ? 'page' : undefined} className="rounded-full border border-border px-3.5 py-1.5 text-[13px] text-ink-2 aria-[current=page]:border-brand aria-[current=page]:bg-brand-tint aria-[current=page]:font-semibold aria-[current=page]:text-ink">
              {label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1">
          <Link href={qs({ ate: shiftMonth(end, -step) })} aria-label="Período anterior" className="grid size-9 place-items-center rounded-full text-ink-2 hover:bg-surface">
            <ChevronLeft size={20} aria-hidden />
          </Link>
          <span className="min-w-[150px] text-center text-[14px]">{periodText(from, to)}</span>
          <Link href={qs({ ate: shiftMonth(end, step) })} aria-label="Próximo período" className="grid size-9 place-items-center rounded-full text-ink-2 hover:bg-surface">
            <ChevronRight size={20} aria-hidden />
          </Link>
        </div>
      </div>

      {cats ? (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <nav aria-label="Tipo" className="grid grid-cols-2 rounded-full bg-surface p-[3px] text-[13px] font-semibold">
              {(
                [
                  ['despesas', 'Despesas', 'expense'],
                  ['receitas', 'Receitas', 'income'],
                ] as const
              ).map(([key, label, k]) => (
                <Link
                  key={key}
                  href={qs({ tipo: key })}
                  aria-current={kind === k ? 'page' : undefined}
                  className={`rounded-full px-6 py-2 text-center text-ink-2 aria-[current=page]:text-white ${k === 'income' ? 'aria-[current=page]:bg-income' : 'aria-[current=page]:bg-expense'}`}
                >
                  {label}
                </Link>
              ))}
            </nav>
            <p className="text-[14px] text-ink-2">
              Total: <span className={`sensitive num text-[18px] font-semibold ${kind === 'income' ? 'text-income' : 'text-expense'}`}>{formatBRL(cats.total)}</span>
            </p>
          </div>
          <section aria-label={kind === 'income' ? 'Receitas por categoria' : 'Despesas por categoria'} className={`${card} overflow-hidden`}>
            {cats.items.length === 0 ? (
              <p className="p-6 text-[15px] text-ink-2">Nenhuma {kind === 'income' ? 'receita' : 'despesa'} em {periodText(from, to)}.</p>
            ) : (
              <ul>
                {cats.items.map((i) => {
                  const color = categoryStyle(i.category).color;
                  const share = pct(i.total, cats.total);
                  const href =
                    from === to && i.category
                      ? `/lancamentos?mes=${to}&filtro=${kind === 'income' ? 'receitas' : 'despesas'}&categoria=${i.category.id}`
                      : undefined;
                  const row = (
                    <div className="flex items-center gap-3">
                      <CategoryIcon category={i.category} size={40} />
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="truncate text-[15px] font-medium">{i.category?.name ?? 'Sem categoria'}</span>
                          <span className="sensitive num shrink-0 text-[15px] font-semibold">{formatBRL(i.total)}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                          <div className="h-full rounded-full" style={{ width: `${Math.max(share, 1)}%`, background: color }} />
                        </div>
                        <div className="flex justify-between text-[12px] text-ink-2">
                          <span>{i.count === 1 ? '1 lançamento' : `${i.count} lançamentos`}{step > 1 ? ` · média ${formatBRL(Math.round(i.total / step))}/mês` : ''}</span>
                          <span className="num">{share.toLocaleString('pt-BR')}%</span>
                        </div>
                      </div>
                    </div>
                  );
                  return (
                    <li key={i.category?.id ?? 'none'} className="border-b border-border px-4 py-3.5 last:border-b-0 md:px-6">
                      {href ? <Link href={href} className="block">{row}</Link> : row}
                      {i.children.length ? (
                        <details className="group ml-[52px] mt-2">
                          <summary className="flex cursor-pointer list-none items-center gap-1 text-[12px] font-semibold text-brand">
                            {i.children.length === 1 ? '1 subcategoria' : `${i.children.length} subcategorias`}
                            <ChevronDown size={14} className="transition-transform group-open:rotate-180" aria-hidden />
                          </summary>
                          <ul className="mt-2 flex flex-col gap-2">
                            {i.children.map((c) => (
                              <li key={c.category.id} className="flex items-center gap-2.5 text-[13px]">
                                <CategoryIcon category={c.category} size={24} />
                                <span className="min-w-0 flex-1 truncate">{c.category.name}</span>
                                <span className="num text-ink-2">{pct(c.total, i.total).toLocaleString('pt-BR')}%</span>
                                <span className="sensitive num w-[96px] text-right font-medium">{formatBRL(c.total)}</span>
                              </li>
                            ))}
                          </ul>
                        </details>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      ) : null}

      {monthly && tab === 'mensal' ? (
        <>
          <div className="@container">
            <section aria-label="Resumo do período" className="grid grid-cols-2 gap-4 @[1100px]:grid-cols-4">
              <SummaryCard label="Receitas" value={monthly.totals.income} icon={ArrowUp} color="bg-income" />
              <SummaryCard label="Despesas" value={monthly.totals.expense} icon={ArrowDown} color="bg-expense" />
              <SummaryCard label="Resultado" value={monthly.totals.result} icon={Scale} color={monthly.totals.result >= 0 ? 'bg-income' : 'bg-expense'} />
              <SummaryCard label="Média de despesas/mês" value={monthly.totals.avgExpense} icon={TrendingDown} color="bg-balance" />
            </section>
          </div>
          <section aria-label="Receitas e despesas por mês" className={`${card} p-4 md:p-6`}>
            <h2 className="mb-3 text-[16px] font-semibold" style={{ fontFamily: 'var(--font-heading)' }}>Receitas x despesas</h2>
            <MonthlyBars months={monthly.months} />
            <TableView
              head={['Mês', 'Receitas', 'Despesas', 'Resultado']}
              rows={monthly.months.map((m) => [monthLabel(m.month).toLowerCase(), formatBRL(m.income), formatBRL(m.expense), formatBRL(m.result)])}
            />
          </section>
        </>
      ) : null}

      {monthly && tab === 'saldo' ? (
        (() => {
          const first = monthly.months[0]!;
          const last = monthly.months.at(-1)!;
          const hasFuture = monthly.months.some((m) => m.projected !== m.balance);
          return (
            <>
              <div className="@container">
                <section aria-label="Resumo do saldo" className="grid grid-cols-2 gap-4 @[1100px]:grid-cols-3">
                  <SummaryCard label={`Saldo no fim de ${monthLabel(first.month).split(' de ')[0]!.toLowerCase()}`} value={first.balance} icon={Landmark} color="bg-balance" />
                  <SummaryCard label={`Saldo no fim de ${monthLabel(last.month).split(' de ')[0]!.toLowerCase()}`} value={last.balance} icon={Landmark} color="bg-brand" />
                  <SummaryCard
                    label="Variação no período"
                    value={last.balance - first.balance}
                    icon={last.balance >= first.balance ? TrendingUp : TrendingDown}
                    color={last.balance >= first.balance ? 'bg-income' : 'bg-expense'}
                  />
                </section>
              </div>
              <section aria-label="Evolução do saldo" className={`${card} p-4 md:p-6`}>
                <h2 className="mb-1 text-[16px] font-semibold" style={{ fontFamily: 'var(--font-heading)' }}>Evolução do saldo</h2>
                <p className="mb-3 text-[13px] text-ink-2">Soma das contas incluídas na tela inicial, no último dia de cada mês.</p>
                <BalanceLine months={monthly.months} showProjected={hasFuture} />
                <TableView
                  head={hasFuture ? ['Mês', 'Saldo', 'Previsto'] : ['Mês', 'Saldo']}
                  rows={monthly.months.map((m) => [monthLabel(m.month).toLowerCase(), formatBRL(m.balance), ...(hasFuture ? [formatBRL(m.projected)] : [])])}
                />
              </section>
            </>
          );
        })()
      ) : null}
    </AppShell>
  );
}
