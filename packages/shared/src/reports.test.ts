import { describe, expect, it } from 'vitest';
import { monthsBetween, periodRange, reportRangeSchema } from './reports.js';

describe('relatórios', () => {
  it('conta meses e monta períodos atravessando o ano', () => {
    expect(monthsBetween('2026-11', '2026-11')).toBe(1);
    expect(monthsBetween('2025-12', '2026-11')).toBe(12);
    expect(periodRange('2026-02', 6)).toEqual({ from: '2025-09', to: '2026-02' });
  });
  it('recusa intervalo invertido ou maior que 24 meses', () => {
    expect(reportRangeSchema.safeParse({ from: '2026-11', to: '2026-10' }).success).toBe(false);
    expect(reportRangeSchema.safeParse({ from: '2024-01', to: '2026-11' }).success).toBe(false);
    expect(reportRangeSchema.safeParse({ from: '2024-12', to: '2026-11' }).success).toBe(true);
  });
});
