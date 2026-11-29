import { describe, expect, it } from 'vitest';
import { budgetStatus, setBudgetSchema } from './budgets.js';

describe('planejamento', () => {
  it('situação por faixa de uso', () => {
    expect(budgetStatus(10000, 7999)).toBe('ok');
    expect(budgetStatus(10000, 8000)).toBe('warning');
    expect(budgetStatus(10000, 10000)).toBe('warning');
    expect(budgetStatus(10000, 10001)).toBe('over');
  });
  it('valida mês e valor', () => {
    expect(setBudgetSchema.safeParse({ month: '2026-11', amount: 50000 }).success).toBe(true);
    expect(setBudgetSchema.safeParse({ month: '2026-13', amount: 50000 }).success).toBe(false);
    expect(setBudgetSchema.safeParse({ month: '2026-11', amount: 0 }).success).toBe(false);
  });
});
