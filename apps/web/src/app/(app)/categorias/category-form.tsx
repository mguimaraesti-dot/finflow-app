'use client';

import { useActionState, useState } from 'react';
import { Check } from 'lucide-react';
import { CATEGORY_COLORS, CATEGORY_ICONS, type CategoryIconName } from '@finflow/shared';
import { saveCategoryAction } from '@/app/category-actions';
import { CategoryIcon, ICON_COMPONENTS, categoryStyle } from '@/components/category-icon';
import { FormMessage } from '@/components/ui';
import type { CategoryAdmin } from '@/lib/types';

export function CategoryForm({
  workspaceId,
  kind,
  existing,
  parents,
  defaultParentId,
  hasChildren,
  closeHref,
}: {
  workspaceId: string;
  kind: 'expense' | 'income';
  existing?: CategoryAdmin;
  /** Categorias de primeiro nível do mesmo tipo, para virar mãe. */
  parents: CategoryAdmin[];
  defaultParentId?: string;
  /** Categoria que já tem subcategorias não pode virar subcategoria. */
  hasChildren?: boolean;
  closeHref: string;
}) {
  const [state, action] = useActionState(saveCategoryAction, null);
  const initial = existing ? categoryStyle(existing) : null;
  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState<string>(existing?.icon ?? 'tag');
  const parentLook = parents.find((p) => p.id === defaultParentId);
  const [color, setColor] = useState<string>(existing?.color ?? initial?.color ?? (parentLook ? categoryStyle(parentLook).color : CATEGORY_COLORS[0]));
  const [parentId, setParentId] = useState(existing?.parentId ?? defaultParentId ?? '');
  const f = state?.fields ?? {};
  const options = parents.filter((p) => p.id !== existing?.id);

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="workspaceId" value={workspaceId} />
      <input type="hidden" name="kind" value={kind} />
      {existing ? <input type="hidden" name="id" value={existing.id} /> : null}
      <input type="hidden" name="icon" value={icon} />
      <input type="hidden" name="color" value={color} />
      <input type="hidden" name="closeHref" value={closeHref} />

      <div className="flex items-center gap-4">
        <CategoryIcon category={{ name: name || 'Categoria', icon, color }} size={56} />
        <label className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-[13px] text-ink-2">Nome</span>
          <input
            name="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={40}
            autoFocus
            placeholder={kind === 'expense' ? 'Ex.: Pets' : 'Ex.: Freelas'}
            className="h-11 rounded-[12px] border border-border bg-surface px-3 text-[16px] placeholder:text-ink-3"
          />
          {f.name ? <span className="text-[13px] text-expense">{f.name}</span> : null}
        </label>
      </div>
      <FormMessage state={state} />

      {hasChildren ? (
        <p className="text-[13px] text-ink-2">Esta categoria tem subcategorias, então continua sendo uma categoria principal.</p>
      ) : (
        <label className="flex flex-col gap-1">
          <span className="text-[13px] text-ink-2">Subcategoria de</span>
          <select name="parentId" value={parentId} onChange={(e) => setParentId(e.target.value)} className="h-11 rounded-[12px] border border-border bg-surface px-3 text-[15px]">
            <option value="">Nenhuma (categoria principal)</option>
            {options.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[13px] text-ink-2">Cor</legend>
        <div className="flex flex-wrap gap-2.5">
          {CATEGORY_COLORS.map((c) => (
            <button key={c} type="button" onClick={() => setColor(c)} aria-label={`Cor ${c}`} aria-pressed={color === c} className="grid size-9 place-items-center rounded-full text-white" style={{ background: c }}>
              {color === c ? <Check size={18} strokeWidth={3} aria-hidden /> : null}
            </button>
          ))}
          <label className="grid size-9 cursor-pointer place-items-center overflow-hidden rounded-full border border-border" title="Escolher qualquer cor">
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Escolher qualquer cor" className="size-12 cursor-pointer border-0 bg-transparent" />
          </label>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-[13px] text-ink-2">Ícone</legend>
        <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-10">
          {CATEGORY_ICONS.map((name: CategoryIconName) => {
            const I = ICON_COMPONENTS[name];
            const on = icon === name;
            return (
              <button
                key={name}
                type="button"
                onClick={() => setIcon(name)}
                aria-label={`Ícone ${name}`}
                aria-pressed={on}
                className={`grid aspect-square place-items-center rounded-full transition-colors ${on ? 'text-white' : 'text-ink-2 hover:bg-surface-2'}`}
                style={on ? { background: color } : undefined}
              >
                <I size={18} aria-hidden />
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="flex justify-end">
        <button className="h-12 rounded-full bg-brand px-10 text-[14px] font-semibold uppercase tracking-[0.4px] text-on-brand hover:brightness-110">Salvar</button>
      </div>
    </form>
  );
}
