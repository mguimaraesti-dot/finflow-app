import type { Metadata } from 'next';
import Link from 'next/link';
import { CircleAlert, CircleCheck, Clock, Scale, type LucideIcon } from 'lucide-react';
import { addDays, formatBRL } from '@finflow/shared';
import { togglePaidAction } from '@/app/transaction-actions';
import { AppShell } from '@/components/app-shell';
import { CategoryIcon } from '@/components/category-icon';
import { shortDate } from '@/components/invoice-status';
import { api } from '@/lib/api';
import { getContext } from '@/lib/session';
import type { Bills } from '@/lib/types';

export const metadata: Metadata = { title: 'A pagar e receber' };

const PERIODS = [7, 30, 60] as const;

interface Entry {
  key: string;
  date: string;
  title: string;
  subtitle: string;
  amount: number;
  href: string;
  /** Lançamento que pode ser quitado direto da lista; fatura abre a tela do cartão. */
  payId: string | null;
  isCard: boolean;
  category: { icon: string | null; name: string } | null;
}

function groupOf(date: string, today: string) {
  if (date < today) return 'Vencidas';
  if (date === today) return 'Hoje';
  if (date <= addDays(today, 7)) return 'Próximos 7 dias';
  return 'Mais adiante';
}

export default async function Page({ searchParams }: { searchParams: Promise<{ tipo?: string; dias?: string }> }) {
  const sp = await searchParams;
  const receivable = sp.tipo === 'receber';
  const days = PERIODS.find((p) => String(p) === sp.dias) ?? 30;
  const here = `/a-pagar?tipo=${receivable ? 'receber' : 'pagar'}&dias=${days}`;
  const ctx = await getContext(here);
  const data = await api<Bills>(`/workspaces/${ctx.active.id}/bills?days=${days}`, { returnTo: here });
  const canWrite = ctx.active.role === 'owner' || ctx.active.role === 'editor';
  const { today } = data;

  const entries: Entry[] = [
    ...data.items
      .filter((i) => i.kind === (receivable ? 'income' : 'expense'))
      .map((i) => ({
        key: i.id,
        date: i.date,
        title: `${i.description}${i.series?.type === 'installment' ? ` ${i.series.number}/${i.series.total}` : ''}`,
        subtitle: [i.category?.name ?? 'Sem categoria', i.account?.name].filter(Boolean).join(' | '),
        amount: i.amount,
        href: `/lancamentos?mes=${i.date.slice(0, 7)}&editar=${i.id}`,
        payId: i.id,
        isCard: false,
        category: i.category,
      })),
    ...(receivable
      ? []
      : data.invoices.map((v) => ({
          key: `${v.cardId}-${v.month}`,
          date: v.dueDate,
          title: `Fatura ${v.cardName}`,
          subtitle: 'Cartão de crédito',
          amount: v.remaining,
          href: `/cartoes/${v.cardId}?mes=${v.month}`,
          payId: null,
          isCard: true,
          category: null,
        }))),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const groups = new Map<string, Entry[]>();
  for (const e of entries) {
    const g = groupOf(e.date, today);
    groups.set(g, [...(groups.get(g) ?? []), e]);
  }
  const sum = (list: Entry[]) => list.reduce((s, e) => s + e.amount, 0);
  const overdue = sum(groups.get('Vencidas') ?? []);
  const week = sum([...(groups.get('Hoje') ?? []), ...(groups.get('Próximos 7 dias') ?? [])]);
  const qs = (patch: Record<string, string>) => `/a-pagar?${new URLSearchParams({ tipo: receivable ? 'receber' : 'pagar', dias: String(days), ...patch })}`;
  const tone = receivable ? 'text-income' : 'text-expense';
  const verb = receivable ? 'Receber' : 'Pagar';

  const shadow = 'shadow-[0_2px_1px_-1px_rgba(0,0,0,.2),0_1px_1px_0_rgba(0,0,0,.14),0_1px_3px_0_rgba(0,0,0,.12)]';
  const cards: { label: string; value: number; color: string; icon: LucideIcon; red?: boolean }[] = [
    { label: receivable ? 'Atrasadas' : 'Vencidas', value: overdue, color: 'bg-expense', icon: CircleAlert, red: overdue > 0 },
    { label: 'Próximos 7 dias', value: week, color: receivable ? 'bg-income' : 'bg-warning', icon: Clock },
    { label: `Total em ${days} dias`, value: sum(entries), color: 'bg-balance', icon: Scale },
  ];

  return (
    <AppShell {...ctx} current="/a-pagar" accent={receivable ? 'income' : 'expense'}>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-[26px] font-medium md:text-[32px]" style={{ fontFamily: 'var(--font-heading)' }}>A pagar e receber</h1>
        <nav aria-label="Tipo" className="grid w-full grid-cols-2 rounded-full bg-surface p-[3px] text-[13px] font-semibold max-md:order-1 md:w-auto">
          {[
            ['pagar', 'A pagar'],
            ['receber', 'A receber'],
          ].map(([k, label]) => (
            <Link
              key={k}
              href={qs({ tipo: k! })}
              aria-current={(k === 'receber') === receivable ? 'page' : undefined}
              className="rounded-full px-4 py-2.5 text-center text-ink-2 aria-[current=page]:bg-brand aria-[current=page]:text-on-brand md:px-8"
            >
              {label}
            </Link>
          ))}
        </nav>
        <nav aria-label="Período" className="grid grid-cols-3 rounded-full bg-surface p-[3px] text-[13px] font-semibold max-md:order-2">
          {PERIODS.map((p) => (
            <Link key={p} href={qs({ dias: String(p) })} aria-current={p === days ? 'true' : undefined} className="rounded-full px-3.5 py-2.5 text-center text-ink-2 aria-[current=true]:bg-surface-2 aria-[current=true]:text-ink">
              {p} dias
            </Link>
          ))}
        </nav>
      </div>

      <section aria-label="Resumo" className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-4 max-md:[&>*:last-child]:col-span-2">
        {cards.map(({ label, value, color, icon: Icon, red }) => (
          <div key={label} className={`flex items-center gap-2.5 rounded-[20px] bg-surface p-3 md:gap-4 md:rounded-[25px] md:p-5 ${shadow}`}>
            <span className={`grid size-9 shrink-0 place-items-center rounded-full text-white md:size-[46px] ${color}`} aria-hidden>
              <Icon size={20} strokeWidth={2} />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[12px] text-ink-2 md:text-[15px]" style={{ fontFamily: 'var(--font-heading)' }}>{label}</span>
              <span className={`num sensitive block truncate text-[15px] font-medium md:text-[20px] ${red ? 'text-expense' : ''}`}>{formatBRL(value)}</span>
            </span>
          </div>
        ))}
      </section>

      <section className={`overflow-hidden rounded-[25px] bg-surface ${shadow}`}>
        {entries.length === 0 ? (
          <p className="flex flex-col items-center gap-3 px-6 py-12 text-center text-[15px] text-ink-2">
            <span className="grid size-16 place-items-center rounded-full bg-brand-tint text-brand" aria-hidden>
              <CircleCheck size={30} />
            </span>
            {receivable ? 'Nada a receber' : 'Nada a pagar'} nos próximos {days} dias.
          </p>
        ) : (
          ['Vencidas', 'Hoje', 'Próximos 7 dias', 'Mais adiante'].map((g) => {
            const list = groups.get(g);
            if (!list) return null;
            return (
              <section key={g} aria-label={g} className="pt-4">
                <h2 className={`flex items-baseline justify-between gap-3 px-4 pb-1 text-[19px] font-medium md:px-6 ${g === 'Vencidas' ? 'text-expense' : ''}`} style={{ fontFamily: 'var(--font-heading)' }}>
                  {g === 'Vencidas' && receivable ? 'Atrasadas' : g}
                  <span className="num sensitive text-[15px]">{formatBRL(sum(list))}</span>
                </h2>
                <ul>
                  {list.map((e) => (
                    <li key={e.key} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2/40 md:px-6">
                      <Link href={e.href} className="flex min-w-0 flex-1 items-center gap-3.5">
                        <CategoryIcon category={e.category} special={e.isCard ? 'invoice' : undefined} size={46} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[16px]">{e.title}</span>
                          <span className="block truncate text-[14px] text-ink-2">
                            <span className={e.date < today ? 'font-semibold text-expense' : ''}>
                              {e.date < today ? 'Venceu' : 'Vence'} {e.date === today ? 'hoje' : `em ${shortDate(e.date)}`}
                            </span>
                            {' | '}
                            {e.subtitle}
                          </span>
                        </span>
                      </Link>
                      <div className="flex shrink-0 flex-col items-end gap-1.5 md:flex-row md:items-center md:gap-4">
                        <Link href={e.href} className={`num sensitive whitespace-nowrap text-[16px] ${tone}`}>{formatBRL(e.amount)}</Link>
                        {canWrite ? (
                          e.payId ? (
                            <form action={togglePaidAction}>
                              <input type="hidden" name="workspaceId" value={ctx.active.id} />
                              <input type="hidden" name="id" value={e.payId} />
                              <input type="hidden" name="paid" value="1" />
                              <button aria-label={`${verb} ${e.title}`} className="h-8 rounded-full bg-brand px-3.5 text-[12px] font-semibold uppercase tracking-[0.4px] text-on-brand md:h-10 md:px-5 md:text-[13px]">
                                {verb}
                              </button>
                            </form>
                          ) : (
                            <Link href={e.href} className="grid h-8 place-items-center whitespace-nowrap rounded-full border border-border px-3.5 text-[12px] font-semibold uppercase tracking-[0.4px] text-brand md:h-10 md:px-4 md:text-[13px]">
                              Ver fatura
                            </Link>
                          )
                        ) : null}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )
          })
        )}
        <p className="border-t border-border px-4 py-4 text-[13px] text-ink-2 md:px-6">
          Ao tocar em {verb.toLowerCase()}, o lançamento é baixado com a data de hoje e o saldo da conta é atualizado.
        </p>
      </section>
    </AppShell>
  );
}
