import type { Metadata } from 'next';
import Link from 'next/link';
import { CircleDollarSign, CreditCard, EllipsisVertical, Plus, Wallet, type LucideIcon } from 'lucide-react';
import { CARD_BRAND_LABELS, formatBRL, invoiceForPurchase, todayIn } from '@finflow/shared';
import { AppShell } from '@/components/app-shell';
import { CardForm } from '@/components/card-form';
import { InstitutionBadge } from '@/components/account-icon';
import { InvoiceStatusChip, shortDate } from '@/components/invoice-status';
import { Modal } from '@/components/modal';
import { api } from '@/lib/api';
import { monthLabel } from '@/lib/format';
import { getContext } from '@/lib/session';
import type { AccountSummary, CardSummary, InvoiceStatus } from '@/lib/types';

export const metadata: Metadata = { title: 'Cartões de crédito' };

const shadow = 'shadow-[0_2px_1px_-1px_rgba(0,0,0,.2),0_1px_1px_0_rgba(0,0,0,.14),0_1px_3px_0_rgba(0,0,0,.12)]';

/** Uma fatura mostrada como quadro: a aberta de cada cartão, ou uma fechada esperando pagamento. */
interface Tile {
  card: CardSummary;
  month: string;
  status: InvoiceStatus;
  amount: number;
  closingDate: string | null;
  dueDate: string;
}

function Stat({ label, value, icon: Icon, hint }: { label: string; value: string; icon: LucideIcon; hint?: string }) {
  return (
    <div className={`@container flex items-center gap-3 rounded-[25px] bg-surface p-5 ${shadow}`}>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] text-ink-2" style={{ fontFamily: 'var(--font-heading)' }}>{label}</p>
        <p className="num sensitive truncate text-[clamp(15px,calc((100cqi_-_110px)/7.8),22px)] font-medium" title={value}>{value}</p>
        {hint ? <p className="truncate text-[12px] text-ink-2">{hint}</p> : null}
      </div>
      <span className="grid size-[52px] shrink-0 place-items-center rounded-full bg-credit text-white" aria-hidden>
        <Icon size={24} strokeWidth={1.75} />
      </span>
    </div>
  );
}

function InvoiceTile({ tile, today, canWrite }: { tile: Tile; today: string; canWrite: boolean }) {
  const { card, status } = tile;
  const usedPct = card.limit > 0 ? Math.min(100, Math.round((card.used / card.limit) * 100)) : 0;
  const closed = status === 'closed' || status === 'overdue';
  const late = tile.dueDate < today && closed;
  return (
    <article className={`flex flex-col gap-5 rounded-[25px] bg-surface p-5 md:p-6 ${shadow}`}>
      <header className="flex items-center gap-3">
        <InstitutionBadge institution={{ name: card.name, color: null }} size={44} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[18px] font-medium" style={{ fontFamily: 'var(--font-heading)' }}>{card.name}</h2>
          <p className="text-[13px] text-ink-2">
            {CARD_BRAND_LABELS[card.brand]} · paga pela {card.paymentAccount.name}
          </p>
        </div>
        <InvoiceStatusChip status={status} />
      </header>

      <div>
        <p className="text-[14px] text-ink-2">
          {closed ? 'Valor a pagar' : 'Valor parcial'} · fatura de {monthLabel(tile.month).split(' de ')[0]!.toLowerCase()}
        </p>
        <p className={`num sensitive text-[30px] font-medium leading-tight ${late ? 'text-expense' : ''}`}>{formatBRL(tile.amount)}</p>
      </div>

      <dl className="grid grid-cols-2 gap-3 text-[14px]">
        <div>
          <dt className="text-ink-2">{tile.closingDate && tile.closingDate > today ? 'Fecha em' : 'Fechou em'}</dt>
          <dd className="num font-semibold">{tile.closingDate ? shortDate(tile.closingDate) : '—'}</dd>
        </div>
        <div>
          <dt className="text-ink-2">{late ? 'Venceu em' : 'Vence em'}</dt>
          <dd className={`num font-semibold ${late ? 'text-expense' : ''}`}>{shortDate(tile.dueDate)}</dd>
        </div>
      </dl>

      <div className="flex flex-col gap-1.5">
        <div className="h-2.5 overflow-hidden rounded-full bg-track" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={usedPct} aria-label="Limite usado">
          <div className={`h-full rounded-full ${usedPct >= 90 ? 'bg-expense' : 'bg-credit'}`} style={{ width: `${usedPct}%` }} />
        </div>
        <p className="flex justify-between gap-3 text-[13px] text-ink-2">
          <span>
            Disponível <span className={`num sensitive font-semibold ${card.available < 0 ? 'text-expense' : 'text-ink'}`}>{formatBRL(card.available)}</span>
          </span>
          <span className="num sensitive">de {formatBRL(card.limit)}</span>
        </p>
      </div>

      <footer className="flex flex-wrap gap-2 border-t border-border pt-4">
        <Link href={`/cartoes/${card.id}?mes=${tile.month.slice(0, 7)}`} className="flex h-10 flex-1 items-center justify-center rounded-full border border-border px-4 text-[13px] font-semibold uppercase tracking-[0.4px] text-brand hover:bg-surface-2">
          Ver fatura
        </Link>
        {canWrite ? (
          closed ? (
            <Link href={`/cartoes/${card.id}?mes=${tile.month.slice(0, 7)}#pagar`} className="flex h-10 flex-1 items-center justify-center rounded-full bg-credit px-4 text-[13px] font-semibold uppercase tracking-[0.4px] text-white">
              Pagar fatura
            </Link>
          ) : (
            <Link href={`/lancamentos?novo=cartao&ncartao=${card.id}`} className="flex h-10 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-credit px-3 text-[13px] font-semibold uppercase tracking-[0.4px] text-white">
              <Plus size={16} aria-hidden /> Nova compra
            </Link>
          )
        ) : null}
      </footer>
    </article>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ faturas?: string; novo?: string }> }) {
  const sp = await searchParams;
  const tab = sp.faturas === 'fechadas' ? 'fechadas' : 'abertas';
  const here = `/cartoes?faturas=${tab}`;
  const ctx = await getContext(here);
  const [cards, accounts] = await Promise.all([
    api<CardSummary[]>(`/workspaces/${ctx.active.id}/cards`, { returnTo: here }),
    api<AccountSummary[]>(`/workspaces/${ctx.active.id}/accounts`, { returnTo: here }),
  ]);
  const today = todayIn('America/Sao_Paulo');
  const canWrite = ctx.active.role === 'owner' || ctx.active.role === 'editor';
  const tabHref = (t: string) => `/cartoes?faturas=${t}`;
  const newHref = `${tabHref(tab)}&novo=1`;

  const open: Tile[] = cards.map((c) => ({
    card: c,
    month: c.currentInvoice.month,
    status: c.currentInvoice.status,
    amount: Math.max(c.currentInvoice.total - c.currentInvoice.paid, 0),
    closingDate: c.currentInvoice.closingDate,
    dueDate: c.currentInvoice.dueDate,
  }));
  const closed: Tile[] = cards.flatMap((c) =>
    c.due.map((d) => ({ card: c, month: d.month, status: (d.dueDate < today ? 'overdue' : 'closed') as InvoiceStatus, amount: d.remaining, closingDate: null, dueDate: d.dueDate })),
  );
  const tiles = tab === 'abertas' ? open : closed;

  // Melhor cartão para comprar hoje: aquele em que a compra de hoje vence mais tarde.
  const best = cards
    .map((c) => ({ card: c, due: invoiceForPurchase({ closingDay: c.closingDay, dueDay: c.dueDay }, today).dueDate }))
    .sort((a, b) => b.due.localeCompare(a.due))[0];
  const available = cards.reduce((s, c) => s + c.available, 0);
  const total = tiles.reduce((s, t) => s + t.amount, 0);

  return (
    <AppShell {...ctx} current="/cartoes" accent="credit">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-[26px] font-medium md:text-[32px]" style={{ fontFamily: 'var(--font-heading)' }}>Cartões de crédito</h1>
        <nav aria-label="Faturas" className="order-last grid w-full grid-cols-2 rounded-full bg-surface p-[3px] text-[13px] font-semibold md:order-none md:w-auto">
          {[
            ['abertas', 'Faturas abertas'],
            ['fechadas', 'Faturas fechadas'],
          ].map(([key, label]) => (
            <Link key={key} href={tabHref(key!)} aria-current={tab === key ? 'page' : undefined} className="rounded-full px-4 py-2.5 text-center text-ink-2 aria-[current=page]:bg-credit aria-[current=page]:text-white md:px-6">
              {label}
            </Link>
          ))}
        </nav>
        {canWrite ? (
          <Link href={newHref} scroll={false} aria-label="Novo cartão de crédito" className="grid size-11 place-items-center rounded-full bg-surface text-ink hover:bg-surface-2">
            <Plus size={22} aria-hidden />
          </Link>
        ) : null}
        <details data-dropdown className="relative">
          <summary aria-label="Mais opções" className="grid size-11 cursor-pointer list-none place-items-center rounded-full bg-surface text-ink hover:bg-surface-2">
            <EllipsisVertical size={20} aria-hidden />
          </summary>
          <div className="absolute right-0 z-30 mt-2 w-64 overflow-hidden rounded-[20px] border border-border bg-surface py-2 shadow-xl">
            {canWrite ? <Link href={newHref} scroll={false} className="block px-5 py-2.5 text-[15px] hover:bg-surface-2">Novo cartão de crédito</Link> : null}
            {canWrite && cards.length > 0 ? <Link href="/lancamentos?novo=cartao" className="block px-5 py-2.5 text-[15px] hover:bg-surface-2">Nova despesa no cartão</Link> : null}
            <Link href="/a-pagar" className="block px-5 py-2.5 text-[15px] hover:bg-surface-2">Contas a pagar e receber</Link>
          </div>
        </details>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_340px]">
        <aside aria-label="Resumo dos cartões" className="order-2 grid gap-3 sm:grid-cols-3 xl:grid-cols-1">
          <Stat
            label="Melhor cartão para comprar hoje"
            value={best ? best.card.name : '—'}
            hint={best ? `compras de hoje vencem em ${shortDate(best.due)}` : 'cadastre um cartão'}
            icon={CreditCard}
          />
          <Stat label="Limite disponível" value={formatBRL(available)} icon={CircleDollarSign} />
          <Stat label={tab === 'abertas' ? 'Valor total das faturas abertas' : 'Valor total a pagar'} value={formatBRL(total)} icon={Wallet} />
        </aside>

        <section aria-label={tab === 'abertas' ? 'Faturas abertas' : 'Faturas fechadas'} className="order-1 grid gap-4 md:grid-cols-2">
          {tiles.map((t) => (
            <InvoiceTile key={`${t.card.id}-${t.month}`} tile={t} today={today} canWrite={canWrite} />
          ))}

          {tiles.length === 0 && cards.length > 0 ? (
            <div className={`flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-[25px] bg-surface p-6 text-center ${shadow}`}>
              <CreditCard size={40} strokeWidth={1.25} className="text-ink-2" aria-hidden />
              <p className="max-w-[300px] text-[14px] text-ink-2">
                {tab === 'fechadas' ? 'Nenhuma fatura fechada esperando pagamento.' : 'Você não possui faturas abertas no momento.'}
              </p>
            </div>
          ) : null}

          {canWrite && tab === 'abertas' ? (
            <Link
              href={newHref}
              scroll={false}
              className={`flex min-h-[260px] flex-col items-center justify-center gap-4 rounded-[25px] bg-surface p-6 text-credit hover:bg-surface-2/50 ${shadow}`}
            >
              <span className="grid size-20 place-items-center rounded-full border-2 border-credit" aria-hidden>
                <Plus size={30} strokeWidth={1.75} />
              </span>
              <span className="text-[20px] font-medium" style={{ fontFamily: 'var(--font-heading)' }}>Novo cartão de crédito</span>
            </Link>
          ) : null}

          {cards.length === 0 ? (
            <div className={`flex min-h-[260px] flex-col items-center justify-center gap-3 rounded-[25px] bg-surface p-6 text-center ${shadow}`}>
              <CreditCard size={40} strokeWidth={1.25} className="text-ink-2" aria-hidden />
              <p className="max-w-[320px] text-[14px] text-ink-2">Você ainda não tem cartões. Cadastre um para lançar compras, acompanhar a fatura e o limite.</p>
            </div>
          ) : null}
        </section>
      </div>

      {sp.novo && canWrite ? (
        <Modal title="Novo cartão de crédito" closeHref={tabHref(tab)} accent="credit">
          <CardForm workspaceId={ctx.active.id} accounts={accounts} />
        </Modal>
      ) : null}
    </AppShell>
  );
}
