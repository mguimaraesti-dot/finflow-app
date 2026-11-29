import type { CSSProperties } from 'react';

export type Accent = 'income' | 'expense' | 'transfer' | 'credit';

/** Recolore a "marca" de um trecho da tela: verde receitas, vermelho despesas, azul transferências, verde-água cartões. */
export function accentStyle(accent?: Accent | null): CSSProperties | undefined {
  const color = accent === 'income' ? 'var(--income)' : accent === 'expense' ? 'var(--expense)' : accent === 'transfer' ? 'var(--info)' : accent === 'credit' ? 'var(--credit)' : null;
  if (!color) return undefined;
  return {
    '--brand': color,
    '--brand-strong': `color-mix(in srgb, ${color} 75%, var(--ink))`,
    '--brand-tint': `color-mix(in srgb, ${color} 18%, transparent)`,
    '--on-brand': '#ffffff',
  } as CSSProperties;
}
