export const HOME_WIDGETS = [
  ['passos', 'Primeiros passos'],
  ['despesas', 'Despesas por categoria'],
  ['receitas', 'Receitas por categoria'],
  ['balanco', 'Balanço mensal'],
  ['planejamento', 'Planejamento do mês'],
  ['contas', 'Contas'],
  ['cartoes', 'Cartões de crédito'],
  ['apagar', 'A pagar'],
] as const;

export type HomeWidget = (typeof HOME_WIDGETS)[number][0];
