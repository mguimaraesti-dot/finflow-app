import { Banknote, Landmark, PiggyBank, Smartphone, TrendingUp, Utensils, Wallet, type LucideIcon } from 'lucide-react';

export const ACCOUNT_TYPE_ICON: Record<string, LucideIcon> = {
  checking: Landmark,
  savings: PiggyBank,
  cash: Banknote,
  digital: Smartphone,
  investment: TrendingUp,
  meal_voucher: Utensils,
  other: Wallet,
};
const FALLBACK = ['#7c4dff', '#42a5f5', '#26a69a', '#ff9800', '#ec407a', '#66bb6a'];

export interface InstitutionRef {
  id: string;
  name: string;
  code: string | null;
  color: string | null;
}

/** Cor escolhida pela pessoa; sem cor, uma estável pelo nome. */
export function accountColor(a: { name: string; color?: string | null }) {
  if (a.color) return a.color;
  let h = 0;
  for (const ch of a.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FALLBACK[h % FALLBACK.length]!;
}

function initials(name: string) {
  const words = name.split(/\s+/).filter((w) => !['do', 'da', 'de', 'dos'].includes(w.toLowerCase()));
  if (words.length === 1) return words[0]!.slice(0, 2);
  return (words[0]![0]! + words[1]![0]!).toUpperCase();
}

/** Texto escuro sobre cores claras (ex.: amarelo), claro sobre o resto. */
function inkOn(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 160 ? '#1c1c1e' : '#ffffff';
}

/** Círculo da instituição: iniciais na cor da marca (sem logotipo de terceiros). */
export function InstitutionBadge({ institution, size = 36 }: { institution: Pick<InstitutionRef, 'name' | 'color'>; size?: number }) {
  const bg = institution.color ?? '#78909c';
  return (
    <span
      className="grid shrink-0 place-items-center rounded-full font-bold"
      style={{ width: size, height: size, background: bg, color: inkOn(bg), fontSize: Math.round(size * 0.36), fontFamily: 'var(--font-heading)' }}
      aria-hidden
    >
      {initials(institution.name)}
    </span>
  );
}

export function AccountIcon({
  account,
  size = 36,
}: {
  account: { name: string; type: string; color?: string | null; institution?: Pick<InstitutionRef, 'name' | 'color'> | null };
  size?: number;
}) {
  if (account.institution) return <InstitutionBadge institution={account.institution} size={size} />;
  const Icon = ACCOUNT_TYPE_ICON[account.type] ?? Wallet;
  return (
    <span className="grid shrink-0 place-items-center rounded-full text-white" style={{ width: size, height: size, background: accountColor(account) }} aria-hidden>
      <Icon size={Math.round(size * 0.5)} strokeWidth={2} />
    </span>
  );
}
