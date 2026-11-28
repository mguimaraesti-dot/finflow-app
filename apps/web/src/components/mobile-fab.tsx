'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowLeftRight, CreditCard, Plus, TrendingDown, TrendingUp } from 'lucide-react';

// Em leque, como no Mobills: transferência e despesa nas pontas, receita e cartão no alto.
const ITEMS = [
  // dx: distância do centro da tela; bottom: altura a partir da base da tela.
  { href: '/lancamentos?novo=transferencia', label: 'Transferência', icon: ArrowLeftRight, tone: 'text-[#a78bfa]', dx: -118, bottom: 96 },
  { href: '/lancamentos?novo=receita', label: 'Receita', icon: TrendingUp, tone: 'text-income', dx: -54, bottom: 180 },
  { href: '/lancamentos?novo=cartao', label: 'Despesa cartão', icon: CreditCard, tone: 'text-credit', dx: 54, bottom: 180 },
  { href: '/lancamentos?novo=despesa', label: 'Despesa', icon: TrendingDown, tone: 'text-expense', dx: 118, bottom: 96 },
] as const;

/** Botão "+" do celular: abre as quatro opções sobre a tela escurecida. */
export function MobileFab() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      {open ? (
        <div className="fixed inset-0 z-40" role="dialog" aria-label="Novo lançamento">
          <button type="button" aria-label="Fechar" tabIndex={-1} className="absolute inset-0 bg-black/70" onClick={() => setOpen(false)} />
          {ITEMS.map(({ href, label, icon: Icon, tone, dx, bottom }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setOpen(false)}
              className="absolute flex w-[108px] flex-col items-center gap-2 text-center text-[14px] font-medium leading-tight text-white"
              style={{ left: `calc(50% + ${dx - 54}px)`, bottom }}
            >
              <span className={`grid size-[58px] place-items-center rounded-full bg-[#4a4a50] shadow-lg ${tone}`}>
                <Icon size={24} strokeWidth={2} aria-hidden />
              </span>
              {label}
            </Link>
          ))}
        </div>
      ) : null}
      <button
        type="button"
        aria-label={open ? 'Fechar' : 'Novo lançamento'}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="relative z-50 mx-auto -mt-6 grid size-[60px] place-items-center rounded-full bg-brand text-on-brand shadow-[0_4px_16px_rgba(124,77,255,0.45)]"
      >
        <Plus size={30} strokeWidth={2.25} aria-hidden className={`transition-transform ${open ? 'rotate-45' : ''}`} />
      </button>
    </>
  );
}
