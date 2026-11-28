'use client';

import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

const KEY = 'ff_hide_values';

/** Olho do saldo: esconde os valores marcados com `.sensitive` (fica guardado neste aparelho). */
export function HideValuesButton() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    let v = false;
    try {
      v = localStorage.getItem(KEY) === '1';
    } catch {}
    setHidden(v);
    document.documentElement.toggleAttribute('data-hide-values', v);
  }, []);
  const toggle = () => {
    const v = !hidden;
    setHidden(v);
    document.documentElement.toggleAttribute('data-hide-values', v);
    try {
      localStorage.setItem(KEY, v ? '1' : '0');
    } catch {}
  };
  return (
    <button type="button" onClick={toggle} aria-label={hidden ? 'Mostrar valores' : 'Esconder valores'} aria-pressed={hidden} className="grid size-11 place-items-center rounded-full text-ink-2 hover:bg-surface-2">
      {hidden ? <EyeOff size={24} strokeWidth={1.5} aria-hidden /> : <Eye size={24} strokeWidth={1.5} aria-hidden />}
    </button>
  );
}
