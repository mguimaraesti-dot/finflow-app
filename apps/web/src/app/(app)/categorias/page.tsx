import type { Metadata } from 'next';
import Link from 'next/link';
import { Archive, ArchiveRestore, CornerDownRight, EllipsisVertical, Pencil, Plus } from 'lucide-react';
import { setCategoryArchivedAction } from '@/app/category-actions';
import { AppShell } from '@/components/app-shell';
import { CategoryIcon } from '@/components/category-icon';
import { Modal } from '@/components/modal';
import { api } from '@/lib/api';
import { orderCategories } from '@/lib/categories';
import { getContext } from '@/lib/session';
import type { CategoryAdmin } from '@/lib/types';
import { CategoryForm } from './category-form';

export const metadata: Metadata = { title: 'Categorias' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const card = 'rounded-[25px] bg-surface shadow-[0_2px_1px_-1px_rgba(0,0,0,.2),0_1px_1px_0_rgba(0,0,0,.14),0_1px_3px_0_rgba(0,0,0,.12)]';
const iconBtn = 'grid size-11 cursor-pointer list-none place-items-center rounded-full bg-surface text-ink hover:bg-surface-2';

function uses(n: number) {
  return n === 0 ? 'Sem lançamentos' : n === 1 ? '1 lançamento' : `${n} lançamentos`;
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ tipo?: string; arquivadas?: string; nova?: string; mae?: string; editar?: string }>;
}) {
  const sp = await searchParams;
  const kind = sp.tipo === 'receitas' ? 'income' : 'expense';
  const archivedView = sp.arquivadas === '1';
  const base = `/categorias?tipo=${kind === 'income' ? 'receitas' : 'despesas'}${archivedView ? '&arquivadas=1' : ''}`;
  const ctx = await getContext(base);
  const all = await api<CategoryAdmin[]>(`/workspaces/${ctx.active.id}/categories?archived=1`, { returnTo: base });
  const canWrite = ctx.active.role === 'owner' || ctx.active.role === 'editor';
  const ofKind = all.filter((c) => c.kind === kind);
  const shown = orderCategories(ofKind.filter((c) => c.archived === archivedView));
  const activeParents = ofKind.filter((c) => !c.archived && !c.parentId);
  const archivedCount = ofKind.filter((c) => c.archived).length;

  const creating = canWrite && sp.nova === '1' && !archivedView;
  const parentForNew = creating && sp.mae && UUID.test(sp.mae) ? activeParents.find((p) => p.id === sp.mae) : undefined;
  const editing = canWrite && sp.editar && UUID.test(sp.editar) ? ofKind.find((c) => c.id === sp.editar) : undefined;
  const hasChildren = (id: string) => ofKind.some((c) => c.parentId === id && !c.archived);
  const tabHref = (t: 'despesas' | 'receitas') => `/categorias?tipo=${t}${archivedView ? '&arquivadas=1' : ''}`;
  const kindWord = kind === 'expense' ? 'despesa' : 'receita';

  return (
    <AppShell {...ctx} current="/categorias" accent={kind === 'income' ? 'income' : 'expense'}>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-[26px] font-medium md:text-[32px]" style={{ fontFamily: 'var(--font-heading)' }}>
          {archivedView ? 'Categorias arquivadas' : 'Categorias'}
        </h1>
        <nav aria-label="Tipo" className="order-last grid w-full grid-cols-2 rounded-full bg-surface p-[3px] text-[13px] font-semibold md:order-none md:w-auto">
          {(
            [
              ['despesas', 'Despesas', 'expense'],
              ['receitas', 'Receitas', 'income'],
            ] as const
          ).map(([key, label, k]) => (
            <Link
              key={key}
              href={tabHref(key)}
              aria-current={kind === k ? 'page' : undefined}
              className={`rounded-full px-4 py-2.5 text-center text-ink-2 aria-[current=page]:text-white md:px-8 ${k === 'income' ? 'aria-[current=page]:bg-income' : 'aria-[current=page]:bg-expense'}`}
            >
              {label}
            </Link>
          ))}
        </nav>
        {canWrite && !archivedView ? (
          <Link href={`${base}&nova=1`} scroll={false} aria-label={`Nova categoria de ${kindWord}`} title="Nova categoria" className={`${iconBtn} text-brand`}>
            <Plus size={22} aria-hidden />
          </Link>
        ) : null}
        <details data-dropdown className="relative">
          <summary aria-label="Mais opções" className={iconBtn}>
            <EllipsisVertical size={20} aria-hidden />
          </summary>
          <div className="absolute right-0 z-30 mt-2 w-64 overflow-hidden rounded-[20px] border border-border bg-surface py-2 shadow-xl">
            <Link href={archivedView ? `/categorias?tipo=${kind === 'income' ? 'receitas' : 'despesas'}` : `${base}&arquivadas=1`} className="block px-5 py-2.5 text-[15px] hover:bg-surface-2">
              {archivedView ? 'Ver categorias ativas' : `Ver arquivadas${archivedCount ? ` (${archivedCount})` : ''}`}
            </Link>
          </div>
        </details>
      </div>

      <section aria-label={`Categorias de ${kindWord}`} className={`${card} overflow-hidden`}>
        {shown.length === 0 ? (
          <p className="p-6 text-[15px] text-ink-2">{archivedView ? 'Nenhuma categoria arquivada.' : 'Nenhuma categoria ainda.'}</p>
        ) : (
          <ul>
            {shown.map((c) => (
              <li key={c.id} className={`flex items-center gap-3 border-b border-border px-4 py-3 last:border-b-0 md:px-6 ${c.depth ? 'pl-10 md:pl-14' : ''}`}>
                {c.depth ? <CornerDownRight size={16} className="-ml-6 shrink-0 text-ink-3" aria-hidden /> : null}
                <CategoryIcon category={c} size={c.depth ? 34 : 42} />
                <span className="min-w-0 flex-1">
                  <span className={`block truncate ${c.depth ? 'text-[15px]' : 'text-[16px] font-medium'}`}>{c.name}</span>
                  <span className="block text-[12px] text-ink-2">
                    {archivedView && c.depth && c.parentName ? `Subcategoria de ${c.parentName} · ` : ''}
                    {uses(c.uses)}
                  </span>
                </span>
                {canWrite ? (
                  <span className="flex shrink-0 items-center gap-1">
                    {!archivedView && !c.depth ? (
                      <Link href={`${base}&nova=1&mae=${c.id}`} scroll={false} title="Nova subcategoria" aria-label={`Nova subcategoria de ${c.name}`} className="hidden h-9 items-center gap-1 rounded-full px-3 text-[12px] font-semibold uppercase text-brand-strong hover:bg-brand-tint sm:inline-flex">
                        <Plus size={16} aria-hidden /> Subcategoria
                      </Link>
                    ) : null}
                    {!archivedView ? (
                      <Link href={`${base}&editar=${c.id}`} scroll={false} aria-label={`Editar ${c.name}`} title="Editar" className="grid size-9 place-items-center rounded-full text-ink-2 hover:bg-surface-2">
                        <Pencil size={18} aria-hidden />
                      </Link>
                    ) : null}
                    <form action={setCategoryArchivedAction}>
                      <input type="hidden" name="workspaceId" value={ctx.active.id} />
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="archive" value={archivedView ? '0' : '1'} />
                      <input type="hidden" name="closeHref" value={base} />
                      <button
                        aria-label={archivedView ? `Reativar ${c.name}` : `Arquivar ${c.name}`}
                        title={archivedView ? 'Reativar' : hasChildren(c.id) ? 'Arquivar (leva as subcategorias junto)' : 'Arquivar'}
                        className="grid size-9 place-items-center rounded-full text-ink-2 hover:bg-surface-2"
                      >
                        {archivedView ? <ArchiveRestore size={18} aria-hidden /> : <Archive size={18} aria-hidden />}
                      </button>
                    </form>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
      {!archivedView ? (
        <p className="px-2 text-[13px] text-ink-2">
          Arquivar tira a categoria das listas de escolha, mas os lançamentos antigos continuam com ela. Dá para reativar depois.
        </p>
      ) : null}

      {creating ? (
        <Modal title={parentForNew ? `Nova subcategoria de ${parentForNew.name}` : `Nova categoria de ${kindWord}`} closeHref={base} accent={kind === 'income' ? 'income' : 'expense'}>
          <CategoryForm workspaceId={ctx.active.id} kind={kind} parents={activeParents} defaultParentId={parentForNew?.id} closeHref={base} />
        </Modal>
      ) : null}
      {editing ? (
        <Modal title="Editar categoria" closeHref={base} accent={kind === 'income' ? 'income' : 'expense'}>
          <CategoryForm workspaceId={ctx.active.id} kind={kind} existing={editing} parents={activeParents} hasChildren={hasChildren(editing.id)} closeHref={base} />
        </Modal>
      ) : null}
    </AppShell>
  );
}
