import { Banknote, Landmark, PiggyBank, Smartphone, TrendingUp, Wallet, type LucideIcon } from 'lucide-react';

const ICON: Record<string, LucideIcon> = {
  checking: Landmark,
  savings: PiggyBank,
  cash: Banknote,
  digital: Smartphone,
  investment: TrendingUp,
  other: Wallet,
};
const FALLBACK = ['#7c4dff', '#42a5f5', '#26a69a', '#ff9800', '#ec407a', '#66bb6a'];

/** Cor escolhida pela pessoa; sem cor, uma estável pelo nome. */
export function accountColor(a: { name: string; color?: string | null }) {
  if (a.color) return a.color;
  let h = 0;
  for (const ch of a.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FALLBACK[h % FALLBACK.length]!;
}

export function AccountIcon({ account, size = 36 }: { account: { name: string; type: string; color?: string | null }; size?: number }) {
  const Icon = ICON[account.type] ?? Wallet;
  return (
    <span className="grid shrink-0 place-items-center rounded-full text-white" style={{ width: size, height: size, background: accountColor(account) }} aria-hidden>
      <Icon size={Math.round(size * 0.5)} strokeWidth={2} />
    </span>
  );
}
