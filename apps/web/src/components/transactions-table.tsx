'use client';

import Link from 'next/link';
import { Fragment, useMemo, useState } from 'react';
import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Clock, EllipsisVertical, Pencil, Trash2 } from 'lucide-react';
import { formatBRL } from '@finflow/shared';
import { bulkDeleteAction, bulkPaidAction, togglePaidAction } from '@/app/transaction-actions';
import { CategoryIcon, type IconSpecial } from './category-icon';

export interface Row {
  id: string;
  href: string;
  date: string;
  title: string;
  note: string | null;
  category: { icon: string | null; name: string } | null;
  special?: IconSpecial;
  categoryLabel: string;
  account: string;
  who: string | null;
  amount: number;
  sign: '+' | '−' | '';
  tone: 'income' | 'expense' | 'neutral' | 'muted';
  /** pago/pendente alternável na própria linha e nas ações em lote */
  toggle: { paid: boolean; late: boolean; word: string } | null;
  badge: { text: string; tone: 'ok' | 'warn' | 'neutral' } | null;
}

const PAGE_SIZES = [25, 50, 100] as const;
const TONE = { income: 'text-income', expense: 'text-expense', neutral: 'text-ink', muted: 'text-ink-3 line-through' } as const;
const BADGE = { ok: 'bg-income-tint text-income', warn: 'bg-warning-tint text-warning', neutral: 'bg-surface-2 text-ink-2' } as const;

const fullDate = (iso: string) => iso.split('-').reverse().join('/');

function StatusCell({ row, workspaceId, canWrite }: { row: Row; workspaceId: string; canWrite: boolean }) {
  if (row.badge) {
    return <span className={`inline-flex h-7 items-center rounded-full px-2.5 text-[12px] font-semibold ${BADGE[row.badge.tone]}`}>{row.badge.text}</span>;
  }
  if (!row.toggle) return null;
  const { paid, late, word } = row.toggle;
  const Icon = paid ? CircleCheck : late ? CircleAlert : Clock;
  const color = paid ? 'text-income' : late ? 'text-expense' : 'text-warning';
  const icon = <Icon size={24} strokeWidth={2} className={color} aria-hidden />;
  if (!canWrite) return <span title={word}>{icon}</span>;
  return (
    <form action={togglePaidAction}>
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="id" value={row.id} />
      <input type="hidden" name="paid" value={paid ? '0' : '1'} />
      <button title={`${word} — clique para alternar`} aria-label={`${word}. Alternar situação de ${row.title}`} className="grid size-9 place-items-center rounded-full hover:bg-surface-2">
        {icon}
      </button>
    </form>
  );
}

function RowMenu({ href, label }: { href: string; label: string }) {
  return (
    <details className="relative inline-block text-left">
      <summary className="grid size-9 cursor-pointer list-none place-items-center rounded-full text-ink-2 hover:bg-surface-2" aria-label={`Ações de ${label}`}>
        <EllipsisVertical size={18} aria-hidden />
      </summary>
      <div className="absolute right-0 z-20 mt-1 w-44 overflow-hidden rounded-[14px] border border-border bg-surface py-1 shadow-lg">
        <Link href={href} className="flex items-center gap-2 px-3 py-2.5 text-[14px] hover:bg-surface-2">
          <Pencil size={16} aria-hidden /> Editar
        </Link>
        <Link href={`${href}#excluir`} className="flex items-center gap-2 px-3 py-2.5 text-[14px] text-expense hover:bg-surface-2">
          <Trash2 size={16} aria-hidden /> Deletar
        </Link>
      </div>
    </details>
  );
}

export function TransactionsTable({
  rows,
  dayFooter,
  workspaceId,
  month,
  canWrite,
  shared,
  emptyText,
}: {
  rows: Row[];
  /** Pílula ao fim de cada dia: saldo do final do dia (mês atual) ou gasto do dia. */
  dayFooter: Record<string, { label: string; value: number }>;
  workspaceId: string;
  month: string;
  canWrite: boolean;
  shared: boolean;
  emptyText: string;
}) {
  const [size, setSize] = useState<(typeof PAGE_SIZES)[number]>(50);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(page, pages - 1);
  const visible = useMemo(() => rows.slice(current * size, current * size + size), [rows, current, size]);
  const selectable = visible.filter((r) => r.toggle);
  const allChecked = selectable.length > 0 && selectable.every((r) => selected.has(r.id));
  const chosen = rows.filter((r) => selected.has(r.id));

  function toggle(id: string) {
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  const hidden = (extra: Record<string, string>) => (
    <>
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="month" value={month} />
      {Object.entries(extra).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {chosen.map((r) => (
        <input key={r.id} type="hidden" name="ids" value={r.id} />
      ))}
    </>
  );

  return (
    <div>
      {chosen.length > 0 && canWrite ? (
        <div className="flex flex-wrap items-center gap-2 border-b border-border bg-brand-tint px-6 py-3 text-[14px]">
          <span className="mr-2 font-semibold text-brand-strong">
            {chosen.length} {chosen.length === 1 ? 'selecionado' : 'selecionados'}
          </span>
          <form action={bulkPaidAction}>
            {hidden({ paid: '1' })}
            <button className="h-9 rounded-full bg-brand px-4 text-[13px] font-semibold uppercase tracking-[0.3px] text-on-brand">Marcar como pago</button>
          </form>
          <form action={bulkPaidAction}>
            {hidden({ paid: '0' })}
            <button className="h-9 rounded-full border border-border bg-surface px-4 text-[13px] font-semibold uppercase tracking-[0.3px]">Marcar como pendente</button>
          </form>
          <form action={bulkDeleteAction}>
            {hidden({})}
            <button className="h-9 rounded-full border border-border bg-surface px-4 text-[13px] font-semibold uppercase tracking-[0.3px] text-expense">Deletar</button>
          </form>
          <button type="button" onClick={() => setSelected(new Set())} className="ml-auto text-[13px] font-semibold text-brand-strong">
            Limpar seleção
          </button>
        </div>
      ) : null}

      <table className="w-full table-fixed text-left text-[14px]">
        <thead className="bg-surface-2/60">
          <tr className="text-[13px] font-semibold">
            <th scope="col" className="w-[64px] py-4 pl-6">
              {canWrite ? (
                <input
                  type="checkbox"
                  aria-label="Selecionar todos desta página"
                  checked={allChecked}
                  onChange={() =>
                    setSelected((s) => {
                      const n = new Set(s);
                      for (const r of selectable) (allChecked ? n.delete(r.id) : n.add(r.id));
                      return n;
                    })
                  }
                  className="size-[18px] accent-[var(--brand)]"
                />
              ) : null}
            </th>
            <th scope="col" className="w-[9%] py-4">Situação</th>
            <th scope="col" className="w-[12%] py-4">Data</th>
            <th scope="col" className="py-4">Descrição</th>
            <th scope="col" className="w-[19%] py-4">Categoria</th>
            <th scope="col" className="w-[16%] py-4">Conta</th>
            {shared ? <th scope="col" className="w-[9%] py-4">Quem</th> : null}
            <th scope="col" className="w-[13%] py-4 pr-4 text-right">Valor</th>
            <th scope="col" className="w-[76px] py-4 pr-6 text-right">Ações</th>
          </tr>
        </thead>
        <tbody>
          {visible.length === 0 ? (
            <tr>
              <td colSpan={shared ? 9 : 8} className="px-6 py-10 text-center text-ink-2">{emptyText}</td>
            </tr>
          ) : (
            visible.map((r, i) => {
              const lastOfDay = visible[i + 1]?.date !== r.date;
              const footer = lastOfDay ? dayFooter[r.date] : undefined;
              return (
                <Fragment key={r.id}>
                  <tr className={`hover:bg-surface-2/40 ${selected.has(r.id) ? 'bg-brand-tint/60' : ''}`}>
                    <td className="py-3 pl-6">
                      {canWrite && r.toggle ? (
                        <input type="checkbox" aria-label={`Selecionar ${r.title}`} checked={selected.has(r.id)} onChange={() => toggle(r.id)} className="size-[18px] accent-[var(--brand)]" />
                      ) : null}
                    </td>
                    <td className="py-3">
                      <StatusCell row={r} workspaceId={workspaceId} canWrite={canWrite} />
                    </td>
                    <td className="num py-3 text-ink-2">{fullDate(r.date)}</td>
                    <td className="py-3 pr-3">
                      <Link href={r.href} className={`block truncate hover:underline ${r.tone === 'muted' ? 'text-ink-3 line-through' : ''}`}>
                        {r.title}
                      </Link>
                      {r.note ? <span className="block truncate text-[12px] text-ink-2">{r.note}</span> : null}
                    </td>
                    <td className="py-3 pr-3">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <CategoryIcon category={r.category} special={r.special} size={30} />
                        <span className="truncate">{r.categoryLabel}</span>
                      </span>
                    </td>
                    <td className="truncate py-3 pr-3 text-ink-2" title={r.account}>{r.account}</td>
                    {shared ? <td className="truncate py-3 text-ink-2">{r.who}</td> : null}
                    <td className={`num py-3 pr-4 text-right font-semibold whitespace-nowrap ${TONE[r.tone]}`}>
                      {r.sign ? `${r.sign} ` : ''}
                      {formatBRL(r.amount)}
                    </td>
                    <td className="py-3 pr-6 text-right">{canWrite ? <RowMenu href={r.href} label={r.title} /> : null}</td>
                  </tr>
                  {footer ? (
                    <tr>
                      <td colSpan={shared ? 9 : 8} className="pb-3 text-center">
                        <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-surface-2 px-4 text-[13px]">
                          {footer.label} <span className={`num font-semibold ${footer.value < 0 ? 'text-expense' : ''}`}>{formatBRL(footer.value)}</span>
                        </span>
                      </td>
                    </tr>
                  ) : (
                    <tr aria-hidden>
                      <td colSpan={shared ? 9 : 8} className="h-px bg-border p-0" />
                    </tr>
                  )}
                </Fragment>
              );
            })
          )}
        </tbody>
      </table>

      <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-2 border-t border-border px-6 py-3 text-[13px]">
        <label className="flex items-center gap-2 text-ink-2">
          Linhas por página:
          <select
            value={size}
            onChange={(e) => {
              setSize(Number(e.target.value) as (typeof PAGE_SIZES)[number]);
              setPage(0);
            }}
            className="rounded-[8px] bg-transparent py-1 text-ink"
          >
            {PAGE_SIZES.map((s) => (
              <option key={s} value={s} className="bg-surface">{s}</option>
            ))}
          </select>
        </label>
        <span className="num text-ink-2">
          {rows.length === 0 ? '0' : `${current * size + 1}–${Math.min(rows.length, current * size + size)}`} de {rows.length}
        </span>
        <span className="flex items-center gap-1">
          {(
            [
              [ChevronFirst, 0, 'Primeira página'],
              [ChevronLeft, current - 1, 'Página anterior'],
              [ChevronRight, current + 1, 'Próxima página'],
              [ChevronLast, pages - 1, 'Última página'],
            ] as const
          ).map(([Icon, target, label]) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              disabled={target < 0 || target >= pages || target === current}
              onClick={() => setPage(target)}
              className="grid size-9 place-items-center rounded-full text-ink-2 hover:bg-surface-2 disabled:opacity-30"
            >
              <Icon size={18} aria-hidden />
            </button>
          ))}
        </span>
      </div>
    </div>
  );
}
