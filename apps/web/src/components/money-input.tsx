'use client';

import { formatBRL } from '@finflow/shared';
import { useState } from 'react';
import { Calculator } from 'lucide-react';

/** Valor digitado da direita para a esquerda (centavos primeiro), como no caixa: 1-5-0-0 → R$ 15,00. */
export function MoneyInput({
  name,
  defaultCents = 0,
  tone = 'ink',
  error,
  autoFocus,
  label = 'Valor',
  size = 'lg',
  allowNegative = false,
}: {
  name: string;
  defaultCents?: number;
  tone?: 'ink' | 'income' | 'expense';
  error?: string;
  autoFocus?: boolean;
  label?: string;
  size?: 'lg' | 'md' | 'row';
  /** Mostra o botão ± para valores negativos (saldo de conta). */
  allowNegative?: boolean;
}) {
  const [cents, setCents] = useState(Math.abs(defaultCents));
  const [negative, setNegative] = useState(defaultCents < 0);
  const color = cents === 0 ? 'text-ink-3' : negative ? 'text-expense' : tone === 'income' ? 'text-income' : tone === 'expense' ? 'text-expense' : 'text-ink';
  if (size === 'row') {
    // Linha do formulário de lançamento (como no Mobills): calculadora, valor grande colorido, moeda.
    return (
      <div className="flex flex-col">
        <label className="flex items-center gap-4 border-b border-border pb-2 focus-within:border-brand">
          <Calculator size={22} className="shrink-0 text-ink-2" aria-hidden />
          <span className="sr-only">{label}</span>
          <input
            id={`f-${name}`}
            inputMode="numeric"
            autoComplete="off"
            autoFocus={autoFocus}
            aria-invalid={Boolean(error)}
            value={formatBRL(cents)}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 13);
              setCents(digits ? Number(digits) : 0);
            }}
            className={`num min-w-0 flex-1 bg-transparent text-[26px] font-medium outline-none focus-visible:outline-none ${cents === 0 ? 'text-ink-3' : tone === 'income' ? 'text-income' : tone === 'expense' ? 'text-expense' : 'text-brand-strong'}`}
          />
          <span className="text-[13px] font-semibold text-ink-2">BRL</span>
        </label>
        <input type="hidden" name={name} value={negative ? -cents : cents} />
        {error ? <span className="pt-1 text-[13px] text-expense">{error}</span> : null}
      </div>
    );
  }
  return (
    <div className={`flex flex-col gap-1 ${size === 'lg' ? 'items-center' : ''}`}>
      <label htmlFor={`f-${name}`} className={size === 'lg' ? 'text-[13px] text-ink-2' : 'text-[13px] font-semibold'}>{label}</label>
      <div className="flex w-full items-center gap-2">
      {allowNegative ? (
        <button
          type="button"
          onClick={() => setNegative((n) => !n)}
          aria-pressed={negative}
          aria-label={negative ? 'Valor negativo. Tornar positivo' : 'Valor positivo. Tornar negativo'}
          className="grid size-12 shrink-0 place-items-center rounded-full border border-border text-[18px] font-semibold aria-pressed:border-expense aria-pressed:text-expense"
        >
          {negative ? '−' : '+'}
        </button>
      ) : null}
      <input
        id={`f-${name}`}
        inputMode="numeric"
        autoComplete="off"
        autoFocus={autoFocus}
        aria-invalid={Boolean(error)}
        value={`${negative && cents > 0 ? '−' : ''}${formatBRL(cents)}`}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '').slice(0, 13);
          setCents(digits ? Number(digits) : 0);
        }}
        className={
          size === 'lg'
            ? `num w-full bg-transparent text-center text-[36px] font-semibold leading-[44px] tracking-[-0.5px] outline-none ${color}`
            : `num h-12 w-full rounded-[8px] border border-ink-3 bg-surface px-3 text-[15px] ${color}`
        }
      />
      </div>
      <input type="hidden" name={name} value={negative ? -cents : cents} />
      {error ? <span className="text-[13px] text-expense">{error}</span> : null}
    </div>
  );
}
