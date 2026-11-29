import type { Category } from './types';

/** Mãe seguida das subcategorias, em ordem alfabética; subcategoria órfã (mãe arquivada) vai para o fim. */
export function orderCategories<T extends Pick<Category, 'id' | 'name' | 'parentId'>>(list: T[]): (T & { depth: 0 | 1; parentName?: string })[] {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, 'pt-BR');
  const ids = new Set(list.map((c) => c.id));
  const tops = list.filter((c) => !c.parentId || !ids.has(c.parentId)).sort(byName);
  const out: (T & { depth: 0 | 1; parentName?: string })[] = [];
  for (const top of tops) {
    out.push({ ...top, depth: 0 });
    for (const child of list.filter((c) => c.parentId === top.id).sort(byName)) out.push({ ...child, depth: 1, parentName: top.name });
  }
  return out;
}

/** "Mãe › Filha" para listas sem recuo (selects). */
export function categoryLabel(c: { name: string; depth?: number; parentName?: string }) {
  return c.depth && c.parentName ? `${c.parentName} › ${c.name}` : c.name;
}
