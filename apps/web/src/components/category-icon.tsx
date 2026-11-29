import {
  Apple,
  ArrowLeftRight,
  Baby,
  Banknote,
  Beer,
  Bike,
  BookOpen,
  Briefcase,
  Bus,
  Car,
  Cat,
  Church,
  CircleEllipsis,
  Coffee,
  Coins,
  CreditCard,
  Croissant,
  Dog,
  Droplets,
  Dumbbell,
  Film,
  Flame,
  Fuel,
  Gamepad2,
  Gem,
  Gift,
  GraduationCap,
  Hammer,
  HandCoins,
  HeartPulse,
  House,
  Landmark,
  Laptop,
  Lightbulb,
  Music,
  Palmtree,
  ParkingMeter,
  PartyPopper,
  PenTool,
  Percent,
  PiggyBank,
  Pill,
  Pizza,
  Plane,
  Receipt,
  Repeat,
  Scissors,
  Shield,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sofa,
  Sparkles,
  Star,
  Stethoscope,
  Tag,
  Ticket,
  TrendingUp,
  Tv,
  Users,
  Utensils,
  Wallet,
  Wifi,
  Wine,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { CategoryIconName } from '@finflow/shared';

/** Todos os ícones que a pessoa pode escolher (mesma lista de `CATEGORY_ICONS`). */
export const ICON_COMPONENTS: Record<CategoryIconName, LucideIcon> = {
  'house': House,
  'lightbulb': Lightbulb,
  'droplets': Droplets,
  'flame': Flame,
  'wifi': Wifi,
  'smartphone': Smartphone,
  'tv': Tv,
  'sofa': Sofa,
  'wrench': Wrench,
  'hammer': Hammer,
  'utensils': Utensils,
  'shopping-cart': ShoppingCart,
  'coffee': Coffee,
  'pizza': Pizza,
  'beer': Beer,
  'wine': Wine,
  'apple': Apple,
  'croissant': Croissant,
  'car': Car,
  'fuel': Fuel,
  'bus': Bus,
  'bike': Bike,
  'plane': Plane,
  'parking-meter': ParkingMeter,
  'heart-pulse': HeartPulse,
  'pill': Pill,
  'stethoscope': Stethoscope,
  'dumbbell': Dumbbell,
  'scissors': Scissors,
  'sparkles': Sparkles,
  'graduation-cap': GraduationCap,
  'book-open': BookOpen,
  'briefcase': Briefcase,
  'laptop': Laptop,
  'pen-tool': PenTool,
  'party-popper': PartyPopper,
  'gamepad-2': Gamepad2,
  'film': Film,
  'music': Music,
  'ticket': Ticket,
  'palmtree': Palmtree,
  'shopping-bag': ShoppingBag,
  'shirt': Shirt,
  'gift': Gift,
  'gem': Gem,
  'baby': Baby,
  'dog': Dog,
  'cat': Cat,
  'users': Users,
  'church': Church,
  'wallet': Wallet,
  'piggy-bank': PiggyBank,
  'trending-up': TrendingUp,
  'landmark': Landmark,
  'banknote': Banknote,
  'coins': Coins,
  'hand-coins': HandCoins,
  'receipt': Receipt,
  'percent': Percent,
  'shield': Shield,
  'repeat': Repeat,
  'tag': Tag,
  'star': Star,
  'circle-ellipsis': CircleEllipsis,
};

/** Cor padrão das categorias criadas automaticamente, que nascem sem cor. */
const DEFAULT_COLORS: Partial<Record<string, string>> = {
  'utensils': '#e8590c',
  'shopping-cart': '#2f9e44',
  'house': '#1c7ed6',
  'car': '#7048e8',
  'heart-pulse': '#e03131',
  'graduation-cap': '#3b5bdb',
  'party-popper': '#d6336c',
  'repeat': '#0c8599',
  'shopping-bag': '#ae3ec9',
  'circle-ellipsis': '#868e96',
  'wallet': '#2f9e44',
  'briefcase': '#7048e8',
  'trending-up': '#0c8599',
};

const FALLBACK = ['#e8590c', '#2f9e44', '#1c7ed6', '#7048e8', '#d6336c', '#0c8599', '#ae3ec9', '#3b5bdb'];

export interface CategoryLook {
  icon: string | null;
  name: string;
  color?: string | null;
}

/** Cor escolhida > cor padrão do ícone > cor estável pelo nome. */
export function categoryStyle(category: CategoryLook | null): { Icon: LucideIcon; color: string } {
  if (!category) return { Icon: Tag, color: '#868e96' };
  const Icon = (category.icon && ICON_COMPONENTS[category.icon as CategoryIconName]) || Tag;
  if (category.color) return { Icon, color: category.color };
  const preset = category.icon ? DEFAULT_COLORS[category.icon] : undefined;
  if (preset) return { Icon, color: preset };
  let h = 0;
  for (const ch of category.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { Icon, color: FALLBACK[h % FALLBACK.length]! };
}

export type IconSpecial = 'transfer' | 'invoice';

export function CategoryIcon({ category, special, size = 36 }: { category: CategoryLook | null; special?: IconSpecial; size?: number }) {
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
