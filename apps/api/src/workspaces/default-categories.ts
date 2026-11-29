import type { Tx } from '@finflow/db';

const EXPENSE = [
  ['Alimentação', 'utensils', '#e8590c'],
  ['Supermercado', 'shopping-cart', '#2f9e44'],
  ['Casa', 'house', '#1c7ed6'],
  ['Transporte', 'car', '#7048e8'],
  ['Saúde', 'heart-pulse', '#e03131'],
  ['Educação', 'graduation-cap', '#3b5bdb'],
  ['Lazer', 'party-popper', '#d6336c'],
  ['Assinaturas', 'repeat', '#0c8599'],
  ['Compras', 'shopping-bag', '#ae3ec9'],
  ['Outros', 'circle-ellipsis', '#868e96'],
] as const;

const INCOME = [
  ['Salário', 'wallet', '#2f9e44'],
  ['Renda extra', 'briefcase', '#7048e8'],
  ['Rendimentos', 'trending-up', '#0c8599'],
  ['Outros', 'circle-ellipsis', '#868e96'],
] as const;

export async function seedDefaultCategories(tx: Tx, workspaceId: string): Promise<void> {
  await tx.category.createMany({
    data: [
      ...EXPENSE.map(([name, icon, color]) => ({ workspaceId, name, icon, color, kind: 'expense' as const })),
      ...INCOME.map(([name, icon, color]) => ({ workspaceId, name, icon, color, kind: 'income' as const })),
    ],
  });
}
