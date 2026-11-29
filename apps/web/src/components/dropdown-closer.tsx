'use client';

import { useEffect } from 'react';

/**
 * Menus feitos com <details data-dropdown>: fecham ao escolher uma opção (link ou envio de
 * formulário), ao tocar fora e com Esc. Sem isso o menu continua aberto depois da navegação.
 */
export function DropdownCloser() {
  useEffect(() => {
    const openMenus = () => document.querySelectorAll<HTMLDetailsElement>('details[data-dropdown][open]');
    const onClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      for (const d of openMenus()) {
        if (!d.contains(target)) d.open = false;
        else if (target.closest('a') && !target.closest('summary')) d.open = false;
      }
    };
    const onSubmit = (e: Event) => {
      const d = (e.target as Element | null)?.closest<HTMLDetailsElement>('details[data-dropdown]');
      if (d) d.open = false;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') for (const d of openMenus()) d.open = false;
    };
    document.addEventListener('click', onClick);
    document.addEventListener('submit', onSubmit, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('submit', onSubmit, true);
      document.removeEventListener('keydown', onKey);
    };
  }, []);
  return null;
}
