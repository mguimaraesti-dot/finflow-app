import Link from 'next/link';
import { ChevronRight, type LucideIcon } from 'lucide-react';
import { formatBRL } from '@finflow/shared';

const shadow = 'shadow-[0_2px_1px_-1px_rgba(0,0,0,.2),0_1px_1px_0_rgba(0,0,0,.14),0_1px_3px_0_rgba(0,0,0,.12)]';

// O valor encolhe com a largura do próprio cartão (unidade cqi), para nunca ser cortado:
// largura útil = cartão − ícone, espaços e seta; ~7,8 "letras" de largura no maior valor comum.
export const FIT_VALUE = 'text-[clamp(12px,calc((100cqi_-_74px)/7.2),17px)] md:text-[clamp(13px,calc((100cqi_-_124px)/7.8),22px)]';
export const FIT_LABEL = 'text-[12px] md:text-[clamp(13px,calc((100cqi_-_124px)/8.5),18px)]';

/** Cartão de resumo das telas (saldo, receitas, despesas...): ícone colorido, rótulo e valor. */
export function SummaryCard({
  label,
  value,
  color,
  icon: Icon,
  href,
  tone,
}: {
  label: string;
  value: number;
  color: string;
  icon: LucideIcon;
  href?: string;
  /** Cor do valor; negativo fica sempre vermelho. */
  tone?: string;
}) {
  const body = (
    <>
      <span className={`grid size-9 shrink-0 place-items-center rounded-full text-white md:size-[46px] ${color}`} aria-hidden>
        <Icon size={20} strokeWidth={2.25} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-ink-2 ${FIT_LABEL}`} style={{ fontFamily: 'var(--font-heading)' }} title={label}>{label}</span>
        <span className={`num sensitive block truncate font-medium ${FIT_VALUE} ${value < 0 ? 'text-expense' : tone ?? ''}`} title={formatBRL(value)}>{formatBRL(value)}</span>
      </span>
      {href ? <ChevronRight size={18} className="hidden shrink-0 self-start text-ink-2 md:block" aria-hidden /> : null}
    </>
  );
  const cls = `@container flex items-center gap-2.5 rounded-[20px] bg-surface p-3 md:gap-4 md:rounded-[25px] md:p-5 ${shadow}`;
  return href ? (
    <Link href={href} className={`${cls} hover:bg-surface-2/50`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}
