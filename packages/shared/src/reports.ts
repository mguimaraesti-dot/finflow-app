import { z } from 'zod';
import { isValidMonth, shiftMonth } from './transactions.js';

/** Maior intervalo de um relatório, em meses. */
export const MAX_REPORT_MONTHS = 24;

/** Quantos meses de `from` a `to`, contando os dois (0 se invertido). */
export function monthsBetween(from: string, to: string): number {
  const [fy, fm] = from.split('-').map(Number) as [number, number];
  const [ty, tm] = to.split('-').map(Number) as [number, number];
  return Math.max(0, (ty - fy) * 12 + (tm - fm) + 1);
}

export const reportRangeSchema = z
  .object({
    from: z.string().refine(isValidMonth, 'Use o formato AAAA-MM'),
    to: z.string().refine(isValidMonth, 'Use o formato AAAA-MM'),
  })
  .refine((r) => r.from <= r.to, { message: 'O início precisa vir antes do fim', path: ['from'] })
  .refine((r) => monthsBetween(r.from, r.to) <= MAX_REPORT_MONTHS, { message: `Escolha até ${MAX_REPORT_MONTHS} meses`, path: ['from'] });
export type ReportRange = z.infer<typeof reportRangeSchema>;

/** Períodos prontos da tela de relatórios, terminando no mês `end`. */
export const REPORT_PERIODS = [
  ['1', 'Mês'],
  ['3', '3 meses'],
  ['6', '6 meses'],
  ['12', '12 meses'],
] as const;

export function periodRange(end: string, months: number): ReportRange {
  return { from: shiftMonth(end, -(months - 1)), to: end };
}
