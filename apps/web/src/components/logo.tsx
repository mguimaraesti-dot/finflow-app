/** Logo do FinFlow: símbolo + nome ("Fin" na cor do tema, "Flow" em verde). */
export function LogoMark({ size = 40, className = '' }: { size?: number; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/logo-mark.png" alt="" width={size} height={size} className={`shrink-0 ${className}`} />;
}

export function Logo({ size = 40, subtitle = false, className = '' }: { size?: number; subtitle?: boolean; className?: string }) {
  return (
    <span className={`flex items-center gap-2.5 ${className}`}>
      <LogoMark size={size} />
      <span className="flex flex-col leading-none">
        <span className="font-bold tracking-[-0.02em]" style={{ fontFamily: 'var(--font-heading)', fontSize: size * 0.72 }}>
          <span style={{ color: 'var(--logo-ink)' }}>Fin</span>
          <span style={{ color: '#2fb344' }}>Flow</span>
        </span>
        {subtitle ? (
          <span className="mt-1 tracking-[0.06em] text-ink-2" style={{ fontSize: Math.max(11, size * 0.26) }}>
            Gestão Financeira
          </span>
        ) : null}
      </span>
    </span>
  );
}
