import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Copy, Pencil, PiggyBank, Plus, Target, Trash2, TrendingDown, Wallet } from 'lucide-react';
import { formatBRL, isValidMonth, shiftMonth, todayIn } from '@finflow/shared';
import { copyBudgetsAction, removeBudgetAction } from '@/app/budget-actions';
import { AppShell } from '@/components/app-shell';
import { BudgetBar } from '@/components/budget-bar';
import { CategoryIcon } from '@/components/category-icon';
import { Modal } from '@/components/modal';
import { SummaryCard } from '@/components/summary-card';
import { api } from '@/lib/api';
import { monthLabel } from '@/lib/format';
import { getContext } from '@/lib/session';
import type { BudgetView } from '@/lib/types';
import { BudgetForm } from './budget-form';

export const metadata: Metadata = { title: 'Planejamento' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const card = 'rounded-[25px] bg-surface shadow-[0_2px_1px_-1px_rgba(0,0,0,.2),0_1px_1px_0_rgba(0,0,0,.14),0_1px_3px_0_rgba(0,0,0,.12)]';

/** "outubro" ou, se for de outro ano, "outubro de 2025". */
function copyLabel(from: string, current: string) {
  const label = monthLabel(from).toLowerCase();
  return from.slice(0, 4) === current.slice(0, 4) ? label.split(' de ')[0]! : label;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ mes?: string; novo?: string; cat?: string; editar?: string }> }) {
  const sp = await searchParams;
  const today = todayIn('America/Sao_Paulo');
  const month = sp.mes && isValidMonth(sp.mes) ? sp.mes : today.slice(0, 7);
  const base = `/planejamento?mes=${month}`;
  const ctx = await getContext(base);
  const ws = ctx.active.id;
  const data = await api<BudgetView>(`/workspaces/${ws}/budgets?month=${month}`, { returnTo: base });
  const canWrite = ctx.active.role === 'owner' || ctx.active.role === 'editor';
  const prev = shiftMonth(month, -1);
  const { planned, spentPlanned, spent } = data.totals;
  const available = planned - spentPlanned;

  const creating = canWrite && sp.novo === '1';
  const preset = creating && sp.cat && UUID.test(sp.cat) ? sp.cat : undefined;
  const editing = canWrite && sp.editar && UUID.test(sp.editar) ? data.items.find((i) => i.category.id === sp.editar) : undefined;

  return (
    <AppShell {...ctx} current="/planejamento" accent="expense">
      <nav aria-label="Mês" className="flex items-center justify-center gap-4">
        <Link href={`/planejamento?mes=${prev}`} aria-label="Mês anterior" className="grid size-10 place-items-center rounded-full text-ink-2 hover:bg-surface">
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <span className="min-w-[170px] rounded-full border border-border px-6 py-2 text-center text-[15px] lowercase">{monthLabel(month)}</span>
        <Link href={`/planejamento?mes=${shiftMonth(month, 1)}`} aria-label="Próximo mês" className="grid size-10 place-items-center rounded-full text-ink-2 hover:bg-surface">
          <ChevronRight size={22} aria-hidden />
        </Link>
      </nav>

      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-[26px] font-medium md:text-[32px]" style={{ fontFamily: 'var(--font-heading)' }}>Planejamento</h1>
        {canWrite && data.items.length > 0 && data.available.length > 0 ? (
          <Link href={`${base}&novo=1`} scroll={false} className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-5 text-[13px] font-semibold uppercase tracking-[0.4px] text-on-brand hover:brightness-110">
            <Plus size={18} aria-hidden /> Categoria
          </Link>
        ) : null}
      </div>

      {data.items.length > 0 ? (
        <div className="@container">
          <section aria-label="Resumo do planejamento" className="grid grid-cols-2 gap-4 @[1100px]:grid-cols-4">
            <SummaryCard label="Planejado" value={planned} icon={Target} color="bg-brand" />
            <SummaryCard label="Gasto" value={spentPlanned} icon={TrendingDown} color="bg-expense" />
            <SummaryCard label={available >= 0 ? 'Ainda disponível' : 'Passou do planejado'} value={Math.abs(available)} icon={PiggyBank} color={available >= 0 ? 'bg-income' : 'bg-expense'} />
            <SummaryCard label="Despesas do mês" value={spent} icon={Wallet} color="bg-balance" href={`/lancamentos?mes=${month}&filtro=despesas`} />
          </section>
        </div>
      ) : null}

      {data.items.length === 0 ? (
        <section className={`${card} flex flex-col items-center gap-3 px-6 py-10 text-center`}>
          <span className="grid size-16 place-items-center rounded-full bg-brand-tint text-brand" aria-hidden>
            <Target size={30} />
          </span>
          <h2 className="text-[18px] font-medium">Nenhum planejamento para {monthLabel(month).toLowerCase()}</h2>
          <p className="max-w-[440px] text-[14px] text-ink-2">
            Defina quanto quer gastar em cada categoria. O FinFlow acompanha o gasto do mês, contando também as compras no cartão e as subcategorias.
          </p>
          {canWrite ? (
            <div className="mt-2 flex flex-wrap justify-center gap-3">
              <Link href={`${base}&novo=1`} scroll={false} className="inline-flex h-11 items-center gap-2 rounded-full bg-brand px-6 text-[13px] font-semibold uppercase tracking-[0.4px] text-on-brand hover:brightness-110">
                <Plus size={18} aria-hidden /> Planejar categoria
              </Link>
              {data.copyFrom ? (
                <form action={copyBudgetsAction}>
                  <input type="hidden" name="workspaceId" value={ws} />
                  <input type="hidden" name="from" value={data.copyFrom} />
                  <input type="hidden" name="to" value={month} />
                  <input type="hidden" name="closeHref" value={base} />
                  <button className="inline-flex h-11 items-center gap-2 rounded-full border border-border px-6 text-[13px] font-semibold uppercase tracking-[0.4px] hover:bg-surface-2">
                    <Copy size={16} aria-hidden /> Copiar de {copyLabel(data.copyFrom, month)}
                  </button>
                </form>
              ) : null}
            </div>
          ) : null}
        </section>
      ) : (
        <section aria-label="Categorias planejadas" className={`${card} overflow-hidden`}>
          <ul>
            {data.items.map((i) => (
              <li key={i.category.id} className="flex items-center gap-2 border-b border-border px-4 py-4 last:border-b-0 md:px-6">
                <Link href={`/lancamentos?mes=${month}&filtro=despesas&categoria=${i.category.id}`} className="flex min-w-0 flex-1" title="Ver lançamentos">
                  <BudgetBar category={i.category} planned={i.planned} spent={i.spent} />
                </Link>
                {canWrite ? (
                  <span className="flex shrink-0 items-center">
                    <Link href={`${base}&editar=${i.category.id}`} scroll={false} aria-label={`Editar planejamento de ${i.category.name}`} title="Editar" className="grid size-9 place-items-center rounded-full text-ink-2 hover:bg-surface-2">
                      <Pencil size={18} aria-hidden />
                    </Link>
                    <form action={removeBudgetAction}>
                      <input type="hidden" name="workspaceId" value={ws} />
                      <input type="hidden" name="categoryId" value={i.category.id} />
                      <input type="hidden" name="month" value={month} />
                      <input type="hidden" name="closeHref" value={base} />
                      <button aria-label={`Tirar ${i.category.name} do planejamento`} title="Tirar do planejamento" className="grid size-9 place-items-center rounded-full text-ink-2 hover:bg-surface-2">
                        <Trash2 size={18} aria-hidden />
                      </button>
                    </form>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.unplanned.length > 0 ? (
        <section aria-label="Gastos fora do planejamento" className="flex flex-col gap-3">
          <h2 className="px-1 text-[16px] font-semibold" style={{ fontFamily: 'var(--font-heading)' }}>Gastos sem planejamento</h2>
          <ul className={`${card} overflow-hidden`}>
            {data.unplanned.map((u) => (
              <li key={u.category?.id ?? 'none'} className="flex items-center gap-3 border-b border-border px-4 py-3 last:border-b-0 md:px-6">
                <CategoryIcon category={u.category} size={36} />
                <span className="min-w-0 flex-1 truncate text-[15px]">{u.category?.name ?? 'Sem categoria'}</span>
                <span className="sensitive num text-[15px] font-semibold text-expense">{formatBRL(u.spent)}</span>
                {canWrite && u.category && !u.category.archived ? (
                  <Link href={`${base}&novo=1&cat=${u.category.id}`} scroll={false} className="rounded-full px-3 py-1.5 text-[12px] font-semibold uppercase text-brand-strong hover:bg-brand-tint">
                    Planejar
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {creating ? (
        <Modal title="Planejar categoria" closeHref={base} accent="expense">
          <BudgetForm workspaceId={ws} month={month} categories={data.available} categoryId={preset} closeHref={base} />
        </Modal>
      ) : null}
      {editing ? (
        <Modal title={`Planejamento de ${editing.category.name}`} closeHref={base} accent="expense">
          <BudgetForm
            workspaceId={ws}
            month={month}
            categories={[editing.category]}
            categoryId={editing.category.id}
            planned={editing.planned}
            spentHint={`Gasto até agora em ${monthLabel(month).toLowerCase()}: ${formatBRL(editing.spent)}`}
            closeHref={base}
          />
        </Modal>
      ) : null}
    </AppShell>
  );
}
