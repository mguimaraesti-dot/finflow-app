'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

export interface ChipOption {
  value: string;
  label: string;
  icon?: React.ReactNode;
  /** Cor da borda do chip escolhido (cor da categoria/conta). */
  color?: string;
}

/** Seleção em "chip" com lista de ícones, como no Mobills (categoria, conta). Envia o valor num campo escondido. */
export function ChipSelect({
  name,
  options,
  defaultValue,
  value: controlled,
  onChange,
  label,
  placeholder = 'Escolher',
}: {
  name: string;
  options: ChipOption[];
  defaultValue?: string;
  value?: string;
  onChange?: (v: string) => void;
  label: string;
  placeholder?: string;
}) {
  const [inner, setInner] = useState(defaultValue ?? '');
  const value = controlled ?? inner;
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  function pick(v: string) {
    if (controlled === undefined) setInner(v);
    onChange?.(v);
    setOpen(false);
  }

  return (
    <div ref={ref} className="relative min-w-0 flex-1">
      <input type="hidden" name={name} value={value} />
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${selected?.label ?? placeholder}`}
        className="flex h-12 w-full items-center gap-3 text-left"
      >
        {selected ? (
          <span className="inline-flex max-w-full items-center gap-2 truncate rounded-full border py-1 pl-1 pr-3 text-[14px]" style={{ borderColor: selected.color ?? 'var(--border)' }}>
            {selected.icon}
            <span className="truncate">{selected.label}</span>
          </span>
        ) : (
          <span className="text-[15px] text-ink-3">{placeholder}</span>
        )}
        <ChevronDown size={20} className={`ml-auto shrink-0 text-ink-2 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open ? (
        <ul role="listbox" aria-label={label} className="absolute inset-x-0 top-full z-30 mt-1 max-h-[300px] overflow-y-auto rounded-[16px] border border-border bg-surface py-1 shadow-xl">
          {options.map((o) => (
            <li key={o.value}>
              <button
                type="button"
                role="option"
                aria-selected={o.value === value}
                onClick={() => pick(o.value)}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[15px] hover:bg-surface-2 aria-selected:bg-surface-2"
              >
                {o.icon}
                {o.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
