import { z } from 'zod';
import { isValidMonth } from './transactions.js';

const month = z.string().refine(isValidMonth, 'Use o formato AAAA-MM');

/** Valor planejado de uma categoria num mês. */
export const setBudgetSchema = z.object({
  month,
  amount: z.number().int().positive('Informe um valor maior que zero').refine(Number.isSafeInteger, 'Valor fora do limite'),
});
export type SetBudgetInput = z.infer<typeof setBudgetSchema>;

/** Copia o planejamento de um mês para outro (só as categorias que ainda não têm valor no destino). */
export const copyBudgetsSchema = z.object({ from: month, to: month });
export type CopyBudgetsInput = z.infer<typeof copyBudgetsSchema>;

/** Situação de um orçamento: até 80% ok, até 100% atenção, acima estourou. */
export function budgetStatus(planned: number, spent: number): 'ok' | 'warning' | 'over' {
  if (spent > planned) return 'over';
  if (spent >= planned * 0.8) return 'warning';
  return 'ok';
}
