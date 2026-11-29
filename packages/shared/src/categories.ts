import { z } from 'zod';

/**
 * Ícones disponíveis para categorias (nomes do lucide). A tela mostra todos em grade; o banco
 * guarda só o nome. Manter em ordem de "assunto" para a grade ficar organizada.
 */
export const CATEGORY_ICONS = [
  // casa e contas
  'house', 'lightbulb', 'droplets', 'flame', 'wifi', 'smartphone', 'tv', 'sofa', 'wrench', 'hammer',
  // comida
  'utensils', 'shopping-cart', 'coffee', 'pizza', 'beer', 'wine', 'apple', 'croissant',
  // transporte
  'car', 'fuel', 'bus', 'bike', 'plane', 'parking-meter',
  // saúde e cuidado
  'heart-pulse', 'pill', 'stethoscope', 'dumbbell', 'scissors', 'sparkles',
  // educação e trabalho
  'graduation-cap', 'book-open', 'briefcase', 'laptop', 'pen-tool',
  // lazer e compras
  'party-popper', 'gamepad-2', 'film', 'music', 'ticket', 'palmtree', 'shopping-bag', 'shirt', 'gift', 'gem',
  // família e pets
  'baby', 'dog', 'cat', 'users', 'church',
  // dinheiro
  'wallet', 'piggy-bank', 'trending-up', 'landmark', 'banknote', 'coins', 'hand-coins', 'receipt', 'percent', 'shield',
  // outros
  'repeat', 'tag', 'star', 'circle-ellipsis',
] as const;
export type CategoryIconName = (typeof CATEGORY_ICONS)[number];

/** Paleta de cores das categorias (mesmo tom do restante do app). */
export const CATEGORY_COLORS = [
  '#e8590c', '#f59f00', '#2f9e44', '#66bb6a', '#0c8599', '#26a69a', '#1c7ed6', '#42a5f5',
  '#3b5bdb', '#7048e8', '#7c4dff', '#ae3ec9', '#d6336c', '#e03131', '#8d6e63', '#868e96',
] as const;

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor inválida');
const name = z.string().trim().min(1, 'Informe o nome').max(40, 'Use até 40 caracteres');

export const createCategorySchema = z.object({
  name,
  kind: z.enum(['expense', 'income']),
  icon: z.enum(CATEGORY_ICONS).nullable().default(null),
  color: hex.nullable().default(null),
  /** Categoria-mãe (um nível só: subcategoria não tem filhas). */
  parentId: z.string().uuid().nullable().default(null),
});
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;

export const updateCategorySchema = z.object({
  name: name.optional(),
  icon: z.enum(CATEGORY_ICONS).nullable().optional(),
  color: hex.nullable().optional(),
  parentId: z.string().uuid().nullable().optional(),
});
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
