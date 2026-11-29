'use client';

import { useEffect, useRef, useState } from 'react';
import { formatBRL } from '@finflow/shared';

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "nov" ou, em janeiro e no primeiro mês do gráfico, "jan 27". */
function monthTick(month: string, first: boolean) {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const name = MONTHS[m - 1]!;
  return first || m === 1 ? `${name} ${String(y).slice(2)}` : name;
}

function monthLong(month: string) {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return `${MONTHS[m - 1]} ${y}`;
}

/** Valor curto para o eixo: R$ 950, R$ 12 mil, R$ 1,2 mi. */
export function compactBRL(cents: number) {
  const v = cents / 100;
  const a = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (a >= 1_000_000) return `${sign}R$ ${(a / 1_000_000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`;
  if (a >= 1_000) return `${sign}R$ ${(a / 1_000).toLocaleString('pt-BR', { maximumFractionDigits: a >= 10_000 ? 0 : 1 })} mil`;
  return `${sign}R$ ${Math.round(a)}`;
}

/** Escala "redonda" com 4 linhas de grade. */
function niceScale(min: number, max: number) {
  const lo = Math.min(0, min);
  const hi = Math.max(0, max);
  const span = hi - lo || 100;
  const raw = span / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * pow).find((s) => s >= raw)!;
  const top = Math.ceil(hi / step) * step;
  const bottom = Math.floor(lo / step) * step;
  const ticks: number[] = [];
  for (let t = bottom; t <= top + step / 2; t += step) ticks.push(t);
  return { bottom, top, ticks };
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e!.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-ink-2">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-2">
          {i.dashed ? (
            <svg width="18" height="4" aria-hidden>
              <line x1="0" y1="2" x2="18" y2="2" stroke={i.color} strokeWidth="2" strokeDasharray="4 3" />
            </svg>
          ) : (
            <span className="size-3 rounded-[3px]" style={{ background: i.color }} aria-hidden />
          )}
          {i.label}
        </li>
      ))}
    </ul>
  );
}

function Tooltip({ x, width, children }: { x: number; width: number; children: React.ReactNode }) {
  const left = Math.min(Math.max(x - 90, 0), Math.max(width - 180, 0));
  return (
    <div className="pointer-events-none absolute top-0 z-10 w-[180px] rounded-[12px] border border-border bg-surface px-3 py-2 text-[12px] shadow-xl" style={{ left }}>
      {children}
    </div>
  );
}

const H = 240;
const PAD = { top: 12, right: 8, bottom: 28, left: 64 };

export interface MonthPoint {
  month: string;
  income: number;
  expense: number;
  result: number;
  balance: number;
  projected: number;
}

/** Receitas x despesas por mês: barras lado a lado, receita sempre à esquerda. */
export function MonthlyBars({ months }: { months: MonthPoint[] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const { bottom, top, ticks } = niceScale(0, Math.max(...months.map((m) => Math.max(m.income, m.expense)), 0));
  const plotW = Math.max(width - PAD.left - PAD.right, 0);
  const plotH = H - PAD.top - PAD.bottom;
  const y = (v: number) => PAD.top + plotH - ((v - bottom) / (top - bottom || 1)) * plotH;
  const band = months.length ? plotW / months.length : 0;
  const barW = Math.max(Math.min((band - 12) / 2 - 1, 28), 3);
  const showEvery = band < 34 ? Math.ceil(34 / band) : 1;

  const bar = (x: number, v: number, color: string) => {
    if (v <= 0) return null;
    const y0 = y(0);
    const y1 = y(v);
    const r = Math.min(4, barW / 2, y0 - y1);
    return <path d={`M${x},${y0} V${y1 + r} Q${x},${y1} ${x + r},${y1} H${x + barW - r} Q${x + barW},${y1} ${x + barW},${y1 + r} V${y0} Z`} fill={color} />;
  };

  return (
    <div className="flex flex-col gap-3">
      <Legend items={[{ label: 'Receitas', color: 'var(--chart-income)' }, { label: 'Despesas', color: 'var(--chart-expense)' }]} />
      <div ref={ref} className="relative w-full" onMouseLeave={() => setHover(null)}>
        {width > 0 ? (
          <svg width={width} height={H} role="img" aria-label="Receitas e despesas por mês">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeWidth="1" />
                <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--ink-2)">{compactBRL(t)}</text>
              </g>
            ))}
            {months.map((m, i) => {
              const x0 = PAD.left + i * band;
              const cx = x0 + band / 2;
              return (
                <g key={m.month}>
                  {hover === i ? <rect x={x0} y={PAD.top} width={band} height={plotH} fill="var(--surface-2)" opacity="0.6" /> : null}
                  {bar(cx - barW - 1, m.income, 'var(--chart-income)')}
                  {bar(cx + 1, m.expense, 'var(--chart-expense)')}
                  {i % showEvery === 0 ? (
                    <text x={cx} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--ink-2)">{monthTick(m.month, i === 0)}</text>
                  ) : null}
                  <rect x={x0} y={0} width={band} height={H} fill="transparent" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)} />
                </g>
              );
            })}
          </svg>
        ) : (
          <div style={{ height: H }} />
        )}
        {hover !== null && months[hover] ? (
          <Tooltip x={PAD.left + hover * band + band / 2} width={width}>
            <p className="mb-1 font-semibold capitalize">{monthLong(months[hover].month)}</p>
            <p className="flex justify-between gap-2"><span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-[var(--chart-income)]" />Receitas</span><span className="num">{formatBRL(months[hover].income)}</span></p>
            <p className="flex justify-between gap-2"><span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-[var(--chart-expense)]" />Despesas</span><span className="num">{formatBRL(months[hover].expense)}</span></p>
            <p className="mt-1 flex justify-between gap-2 border-t border-border pt-1 font-semibold"><span>Resultado</span><span className="num">{formatBRL(months[hover].result)}</span></p>
          </Tooltip>
        ) : null}
      </div>
    </div>
  );
}

/** Saldo das contas no fim de cada mês: linha cheia (pago) e tracejada (com pendentes). */
export function BalanceLine({ months, showProjected }: { months: MonthPoint[]; showProjected: boolean }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const values = months.flatMap((m) => (showProjected ? [m.balance, m.projected] : [m.balance]));
  const { bottom, top, ticks } = niceScale(Math.min(...values, 0), Math.max(...values, 0));
  const plotW = Math.max(width - PAD.left - PAD.right, 0);
  const plotH = H - PAD.top - PAD.bottom;
  const y = (v: number) => PAD.top + plotH - ((v - bottom) / (top - bottom || 1)) * plotH;
  const step = months.length > 1 ? plotW / (months.length - 1) : 0;
  const x = (i: number) => PAD.left + (months.length > 1 ? i * step : plotW / 2);
  const path = (key: 'balance' | 'projected') => months.map((m, i) => `${i ? 'L' : 'M'}${x(i)},${y(m[key])}`).join(' ');
  const showEvery = months.length > 1 && step < 34 ? Math.ceil(34 / step) : 1;
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = months.length > 1 ? Math.round((e.clientX - r.left - PAD.left) / step) : 0;
    setHover(Math.max(0, Math.min(months.length - 1, i)));
  };

  return (
    <div className="flex flex-col gap-3">
      <Legend items={[{ label: 'Saldo (pago)', color: 'var(--brand)' }, ...(showProjected ? [{ label: 'Previsto (com pendentes)', color: 'var(--brand)', dashed: true }] : [])]} />
      <div ref={ref} className="relative w-full" onMouseLeave={() => setHover(null)}>
        {width > 0 ? (
          <svg
            width={width}
            height={H}
            role="img"
            aria-label="Saldo no fim de cada mês"
            onPointerMove={pick}
            onPointerDown={pick}
          >
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? 'var(--ink-3)' : 'var(--border)'} strokeWidth="1" />
                <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--ink-2)">{compactBRL(t)}</text>
              </g>
            ))}
            {showProjected ? <path d={path('projected')} fill="none" stroke="var(--brand)" strokeWidth="2" strokeDasharray="5 4" opacity="0.75" /> : null}
            <path d={path('balance')} fill="none" stroke="var(--brand)" strokeWidth="2" strokeLinejoin="round" />
            {months.map((m, i) =>
              i % showEvery === 0 ? (
                <text key={m.month} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--ink-2)">{monthTick(m.month, i === 0)}</text>
              ) : null,
            )}
            {hover !== null && months[hover] ? (
              <g>
                <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={PAD.top + plotH} stroke="var(--ink-3)" strokeWidth="1" />
                <circle cx={x(hover)} cy={y(months[hover].balance)} r="5" fill="var(--brand)" stroke="var(--surface)" strokeWidth="2" />
              </g>
            ) : months.length ? (
              <circle cx={x(months.length - 1)} cy={y(months.at(-1)!.balance)} r="4" fill="var(--brand)" stroke="var(--surface)" strokeWidth="2" />
            ) : null}
          </svg>
        ) : (
          <div style={{ height: H }} />
        )}
        {hover !== null && months[hover] ? (
          <Tooltip x={x(hover)} width={width}>
            <p className="mb-1 font-semibold capitalize">{monthLong(months[hover].month)}</p>
            <p className="flex justify-between gap-2"><span>Saldo</span><span className="num font-semibold">{formatBRL(months[hover].balance)}</span></p>
            {showProjected ? <p className="flex justify-between gap-2 text-ink-2"><span>Previsto</span><span className="num">{formatBRL(months[hover].projected)}</span></p> : null}
          </Tooltip>
        ) : null}
      </div>
    </div>
  );
}
