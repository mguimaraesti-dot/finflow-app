import {
  ArrowLeftRight,
  Briefcase,
  Car,
  CircleEllipsis,
  CreditCard,
  GraduationCap,
  HeartPulse,
  House,
  PartyPopper,
  Repeat,
  ShoppingBag,
  ShoppingCart,
  Tag,
  TrendingUp,
  Utensils,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

/** Ícone e cor por categoria. A cor sai do ícone; categorias sem ícone ganham cor estável pelo nome. */
const ICONS: Record<string, [LucideIcon, string]> = {
  utensils: [Utensils, '#e8590c'],
  'shopping-cart': [ShoppingCart, '#2f9e44'],
  house: [House, '#1c7ed6'],
  car: [Car, '#7048e8'],
  'heart-pulse': [HeartPulse, '#e03131'],
  'graduation-cap': [GraduationCap, '#3b5bdb'],
  'party-popper': [PartyPopper, '#d6336c'],
  repeat: [Repeat, '#0c8599'],
  'shopping-bag': [ShoppingBag, '#ae3ec9'],
  'circle-ellipsis': [CircleEllipsis, '#868e96'],
  wallet: [Wallet, '#2b8a3e'],
  briefcase: [Briefcase, '#5f3dc4'],
  'trending-up': [TrendingUp, '#0b7285'],
};

const FALLBACK = ['#e8590c', '#2f9e44', '#1c7ed6', '#7048e8', '#d6336c', '#0c8599', '#ae3ec9', '#3b5bdb'];

export function categoryStyle(category: { icon: string | null; name: string } | null): { Icon: LucideIcon; color: string } {
  if (!category) return { Icon: Tag, color: '#868e96' };
  const known = category.icon ? ICONS[category.icon] : undefined;
  if (known) return { Icon: known[0], color: known[1] };
  let h = 0;
  for (const ch of category.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { Icon: Tag, color: FALLBACK[h % FALLBACK.length]! };
}

export type IconSpecial = 'transfer' | 'invoice';

export function CategoryIcon({
  category,
  special,
  size = 36,
}: {
  category: { icon: string | null; name: string } | null;
  special?: IconSpecial;
  size?: number;
}) {
  const { Icon, color } =
    special === 'transfer'
      ? { Icon: ArrowLeftRight, color: '#495057' }
      : special === 'invoice'
        ? { Icon: CreditCard, color: '#495057' }
        : categoryStyle(category);
  return (
    <span className="grid shrink-0 place-items-center rounded-full text-white" style={{ width: size, height: size, background: color }} aria-hidden>
      <Icon size={Math.round(size * 0.5)} strokeWidth={2} />
    </span>
  );
}
