import Link from 'next/link';
import { CalendarClock, CreditCard, Home, List, LogOut, Plus, Users } from 'lucide-react';
import { logoutAction, switchWorkspaceAction } from '@/app/actions';
import type { Me, WorkspaceSummary } from '@/lib/types';
import { ThemeButton } from './theme-button';

const NAV = [
  { href: '/inicio', label: 'Início', short: 'Início', icon: Home },
  { href: '/lancamentos', label: 'Lançamentos', short: 'Lançamentos', icon: List },
  { href: '/a-pagar', label: 'A pagar e receber', short: 'A pagar', icon: CalendarClock },
  { href: '/cartoes', label: 'Cartões', short: 'Cartões', icon: CreditCard },
  { href: '/espacos', label: 'Espaços', short: 'Espaços', icon: Users },
] as const;

// No celular cabem quatro destinos ao redor do botão de lançar; "A pagar" fica no Início.
const MOBILE_LEFT = [NAV[0], NAV[1]];
const MOBILE_RIGHT = [NAV[3], NAV[4]];

export function AppShell({
  me,
  workspaces,
  active,
  current,
  children,
}: {
  me: Me;
  workspaces: WorkspaceSummary[];
  active: WorkspaceSummary;
  current: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh">
      {/* Computador: trilho estreito só com ícones (rótulo pequeno embaixo) */}
      <aside className="sticky top-0 hidden h-dvh w-[90px] shrink-0 flex-col items-center gap-1 bg-surface py-5 md:flex">
        <Link href="/inicio" aria-label="FinFlow, início" className="mb-3 grid size-10 place-items-center rounded-[14px] bg-brand-tint text-[17px] font-bold text-brand-strong" style={{ fontFamily: 'var(--font-heading)' }}>
          FF
        </Link>
        <Link
          href="/lancamentos/novo"
          aria-label="Novo lançamento"
          title="Novo lançamento"
          className="mb-4 grid size-[52px] place-items-center rounded-full bg-brand text-on-brand shadow-[0_3px_5px_-1px_rgba(0,0,0,.2),0_6px_10px_0_rgba(0,0,0,.14),0_1px_18px_0_rgba(0,0,0,.12)] hover:brightness-110"
        >
          <Plus size={26} strokeWidth={2.25} aria-hidden />
        </Link>
        {NAV.map(({ href, label, short, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            title={label}
            aria-current={current === href ? 'page' : undefined}
            className="flex w-[74px] flex-col items-center gap-1 rounded-[18px] py-2.5 text-[11px] font-medium text-ink-2 hover:bg-surface-2 aria-[current=page]:bg-brand-tint aria-[current=page]:text-brand-strong"
          >
            <Icon size={22} strokeWidth={1.75} aria-hidden />
            {short}
          </Link>
        ))}
        <div className="mt-auto flex flex-col items-center gap-2">
          <ThemeButton />
          <form action={logoutAction}>
            <button aria-label="Sair" title="Sair" className="grid size-11 place-items-center rounded-full bg-surface-2 text-ink-2">
              <LogOut size={20} strokeWidth={1.5} aria-hidden />
            </button>
          </form>
        </div>
      </aside>

      <div className="mx-auto flex w-full min-w-0 max-w-[1160px] flex-col">
        <header className="flex flex-col gap-3 px-4 pt-6 md:px-8">
          <div className="flex items-center justify-between">
            <p className="text-[13px] text-ink-2">Olá, {me.name.split(' ')[0]}</p>
            <div className="flex gap-2 md:hidden">
              <ThemeButton />
              <form action={logoutAction}>
                <button aria-label="Sair" className="grid size-11 place-items-center rounded-full bg-surface-2 text-ink-2">
                  <LogOut size={20} strokeWidth={1.5} aria-hidden />
                </button>
              </form>
            </div>
          </div>
          {workspaces.length > 1 ? (
            <form action={switchWorkspaceAction} role="tablist" aria-label="Espaço" className="grid max-w-[420px] auto-cols-fr grid-flow-col gap-[3px] rounded-[8px] bg-surface-2 p-[3px]">
              {workspaces.map((w) => (
                <button
                  key={w.id}
                  role="tab"
                  name="workspaceId"
                  value={w.id}
                  aria-selected={w.id === active.id}
                  className="truncate rounded-[6px] px-2 py-2 text-[13px] font-semibold text-ink-2 aria-selected:bg-surface aria-selected:text-ink"
                >
                  {w.name}
                </button>
              ))}
            </form>
          ) : null}
        </header>
        <main className="flex flex-col gap-4 px-4 pb-28 pt-4 md:px-8 md:pb-10">{children}</main>
      </div>

      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 grid h-[72px] grid-cols-[1fr_1fr_72px_1fr_1fr] border-t border-border bg-surface pb-2 md:hidden">
        {MOBILE_LEFT.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={current === href ? 'page' : undefined}
            className="flex flex-col items-center justify-center gap-0.5 text-[12px] font-semibold text-ink-2 aria-[current=page]:text-brand"
          >
            <Icon size={24} strokeWidth={1.5} aria-hidden />
            {label}
          </Link>
        ))}
        <Link
          href="/lancamentos/novo"
          aria-label="Novo lançamento"
          className="mx-auto -mt-5 grid size-14 place-items-center rounded-full bg-brand text-on-brand shadow-[0_-4px_24px_rgba(14,20,19,0.10)]"
        >
          <Plus size={28} strokeWidth={2} aria-hidden />
        </Link>
        {MOBILE_RIGHT.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={current === href ? 'page' : undefined}
            className="flex flex-col items-center justify-center gap-0.5 text-[12px] font-semibold text-ink-2 aria-[current=page]:text-brand"
          >
            <Icon size={24} strokeWidth={1.5} aria-hidden />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
