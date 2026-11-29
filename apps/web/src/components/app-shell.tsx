import Link from 'next/link';
import { Logo, LogoMark } from './logo';
import { ArrowDown, ArrowLeftRight, ArrowUp, CalendarClock, ChevronDown, ChevronLeft, ChevronRight, CreditCard, Ellipsis, Home, Landmark, List, LogOut, MessageCircle, Plus, Users, Tags, Target, ChartColumn } from 'lucide-react';
import { cookies } from 'next/headers';
import { logoutAction, setNavAction, switchWorkspaceAction } from '@/app/actions';
import type { Me, WorkspaceSummary } from '@/lib/types';
import { accentStyle, type Accent } from './accent';
import { WhatsappGlyph } from './whatsapp-mark';
import { ThemeButton } from './theme-button';
import { MobileFab } from './mobile-fab';
import { DropdownCloser } from './dropdown-closer';

const NAV = [
  { href: '/inicio', label: 'Dashboard', short: 'Início', icon: Home },
  { href: '/contas', label: 'Contas', short: 'Contas', icon: Landmark },
  { href: '/lancamentos', label: 'Transações', short: 'Transações', icon: List },
  { href: '/cartoes', label: 'Cartões de crédito', short: 'Cartões', icon: CreditCard },
  { href: '/a-pagar', label: 'A pagar e receber', short: 'A pagar', icon: CalendarClock },
  { href: '/planejamento', label: 'Planejamento', short: 'Planejamento', icon: Target },
  { href: '/relatorios', label: 'Relatórios', short: 'Relatórios', icon: ChartColumn },
  { href: '/categorias', label: 'Categorias', short: 'Categorias', icon: Tags },
  { href: '/espacos', label: 'Espaços e convites', short: 'Espaços', icon: Users },
  { href: '/whatsapp', label: 'WhatsApp', short: 'WhatsApp', icon: MessageCircle },
] as const;

// Celular, como no Mobills: Principal, Transações, +, Cartões e "Mais" com o resto.
const MOBILE_LEFT = [
  { href: '/inicio', label: 'Principal', icon: Home },
  { href: '/lancamentos', label: 'Transações', icon: List },
] as const;
const MORE = NAV.filter((n) => !['/inicio', '/lancamentos', '/cartoes'].includes(n.href));

const NEW_ITEMS = [
  { href: '/lancamentos?novo=despesa', label: 'Despesa', icon: ArrowDown, color: 'bg-expense' },
  { href: '/lancamentos?novo=receita', label: 'Receita', icon: ArrowUp, color: 'bg-income' },
  { href: '/lancamentos?novo=cartao', label: 'Despesa no cartão', icon: CreditCard, color: 'bg-credit' },
  { href: '/lancamentos?novo=transferencia', label: 'Transferência', icon: ArrowLeftRight, color: 'bg-info' },
] as const;

/** Menu do botão "Novo": despesa, receita, compra no cartão ou transferência. */
function NewMenu({ placement }: { placement: 'right' | 'below' | 'above' }) {
  const pos = placement === 'right' ? 'left-full top-0 ml-3' : placement === 'below' ? 'left-0 top-full mt-2' : 'bottom-full left-1/2 mb-3 -translate-x-1/2';
  return (
    <div className={`absolute z-50 w-60 overflow-hidden rounded-[20px] border border-border bg-surface py-2 shadow-xl ${pos}`}>
      {NEW_ITEMS.map(({ href, label, icon: Icon, color }) => (
        <Link key={href} href={href} className="flex items-center gap-3 px-4 py-2.5 text-[15px] text-ink hover:bg-surface-2">
          <span className={`grid size-8 place-items-center rounded-full text-white ${color}`} aria-hidden>
            <Icon size={16} strokeWidth={2.25} />
          </span>
          {label}
        </Link>
      ))}
    </div>
  );
}

export async function AppShell({
  me,
  workspaces,
  active,
  current,
  children,
  accent,
}: {
  me: Me;
  workspaces: WorkspaceSummary[];
  active: WorkspaceSummary;
  current: string;
  children: React.ReactNode;
  /** Troca a cor de destaque da tela (como no Mobills: verde receitas, vermelho despesas, azul transferências). */
  accent?: Accent;
}) {
  const style = accentStyle(accent);
  // Barra lateral aberta (com nomes) por padrão; a pessoa pode recolher para só ícones.
  const full = (await cookies()).get('ff_nav')?.value !== 'rail';
  return (
    <div className="flex min-h-dvh" style={style}>
      {/* Computador: barra lateral aberta (ícone + nome) ou recolhida (só ícones) */}
      <aside className={`sticky top-0 hidden h-dvh shrink-0 flex-col gap-1 bg-surface py-5 transition-[width] md:flex ${full ? 'w-[260px] px-4' : 'w-[90px] items-center'}`}>
        <form action={setNavAction} className="absolute -right-3.5 top-[100px] z-10">
          <input type="hidden" name="nav" value={full ? 'rail' : 'full'} />
          <button
            aria-label={full ? 'Recolher menu' : 'Abrir menu'}
            title={full ? 'Recolher menu' : 'Abrir menu'}
            className="grid size-7 place-items-center rounded-full border border-border bg-surface text-ink-2 shadow hover:text-ink"
          >
            {full ? <ChevronLeft size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
          </button>
        </form>
        <Link
          href="/inicio"
          aria-label="FinFlow, início"
          className={full ? 'mb-5 px-1' : 'mb-3 grid size-12 place-items-center'}
        >
          {full ? <Logo size={38} /> : <LogoMark size={36} />}
        </Link>
        <details data-dropdown className="relative mb-4">
          <summary
            aria-label="Novo lançamento"
            title="Novo"
            className={`flex cursor-pointer list-none items-center justify-center bg-brand text-on-brand shadow-[0_3px_5px_-1px_rgba(0,0,0,.2),0_6px_10px_0_rgba(0,0,0,.14),0_1px_18px_0_rgba(0,0,0,.12)] hover:brightness-110 ${full ? 'h-14 w-[168px] gap-3 rounded-full px-5 text-[16px] font-medium' : 'size-[52px] rounded-full'}`}
          >
            <Plus size={full ? 22 : 26} strokeWidth={2.25} aria-hidden />
            {full ? <span className="flex-1 text-center">Novo</span> : null}
          </summary>
          <NewMenu placement={full ? 'below' : 'right'} />
        </details>
        {NAV.map(({ href, label, short, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            title={label}
            aria-current={current === href ? 'page' : undefined}
            className={
              full
                ? 'relative flex h-12 items-center gap-4 rounded-[14px] px-3 text-[15px] text-ink-2 hover:bg-surface-2 aria-[current=page]:text-brand-strong aria-[current=page]:before:absolute aria-[current=page]:before:-left-4 aria-[current=page]:before:h-full aria-[current=page]:before:w-1 aria-[current=page]:before:rounded-r aria-[current=page]:before:bg-brand'
                : 'flex w-[74px] flex-col items-center gap-1 rounded-[18px] py-2.5 text-[11px] font-medium text-ink-2 hover:bg-surface-2 aria-[current=page]:bg-brand-tint aria-[current=page]:text-brand-strong'
            }
          >
            {href === '/whatsapp' ? <WhatsappGlyph size={24} /> : <Icon size={22} strokeWidth={1.75} aria-hidden />}
            {full ? label : short}
          </Link>
        ))}
        <div className={`mt-auto flex gap-2 ${full ? 'flex-col' : 'flex-col items-center'}`}>
          {full ? (
            <>
              <ThemeButton withLabel />
              <form action={logoutAction}>
                <button className="flex h-11 w-full items-center gap-3 rounded-[8px] px-3 text-[15px] text-ink-2 hover:bg-surface-2">
                  <LogOut size={20} strokeWidth={1.5} aria-hidden /> Sair
                </button>
              </form>
            </>
          ) : (
            <>
              <ThemeButton />
              <form action={logoutAction}>
                <button aria-label="Sair" title="Sair" className="grid size-11 place-items-center rounded-full bg-surface-2 text-ink-2">
                  <LogOut size={20} strokeWidth={1.5} aria-hidden />
                </button>
              </form>
            </>
          )}
        </div>
      </aside>

      <div className="mx-auto flex w-full min-w-0 max-w-[1480px] flex-col">
        <header className="flex flex-col gap-3 px-4 pt-6 md:px-10 xl:px-16">
          <div className="flex items-center justify-between gap-3">
            <p className="flex items-center gap-2.5 text-[14px] text-ink-2 md:hidden">
              <span className="grid size-10 place-items-center rounded-full bg-surface-2 text-[16px] font-semibold text-ink" aria-hidden>
                {me.name.charAt(0).toUpperCase()}
              </span>
              <span>
                Olá, <span className="font-semibold text-ink">{me.name.split(' ')[0]}</span>
              </span>
            </p>
            <LogoMark size={30} className="md:hidden" />
            {workspaces.length > 1 ? (
              <form action={switchWorkspaceAction} role="tablist" aria-label="Espaço" className="hidden auto-cols-fr grid-flow-col gap-[3px] rounded-full bg-surface p-[3px] md:grid">
                {workspaces.map((w) => (
                  <button
                    key={w.id}
                    role="tab"
                    name="workspaceId"
                    value={w.id}
                    aria-selected={w.id === active.id}
                    className="truncate rounded-full px-4 py-2 text-[13px] font-semibold text-ink-2 aria-selected:bg-brand aria-selected:text-on-brand"
                  >
                    {w.name}
                  </button>
                ))}
              </form>
            ) : (
              <span className="hidden md:block" />
            )}
            {/* Computador: pessoa no canto, com menu */}
            <details data-dropdown className="relative hidden md:block">
              <summary className="flex cursor-pointer list-none items-center gap-3 rounded-full py-1 pl-1 pr-2 hover:bg-surface">
                <span className="grid size-10 place-items-center rounded-full bg-surface-2 text-[16px] font-semibold text-ink-2" aria-hidden>
                  {me.name.charAt(0).toUpperCase()}
                </span>
                <span className="max-w-[180px] truncate text-[15px] font-semibold" style={{ fontFamily: 'var(--font-heading)' }}>{me.name}</span>
                <ChevronDown size={18} className="text-ink-2" aria-hidden />
              </summary>
              <div className="absolute right-0 z-40 mt-2 w-60 overflow-hidden rounded-[20px] border border-border bg-surface py-2 shadow-xl">
                <p className="truncate px-5 pb-2 pt-1 text-[12px] text-ink-2">{me.email}</p>
                <Link href="/espacos" className="block px-5 py-2.5 text-[15px] hover:bg-surface-2">Espaços e convites</Link>
                <Link href="/whatsapp" className="block px-5 py-2.5 text-[15px] hover:bg-surface-2">WhatsApp</Link>
                <div className="px-3 py-1"><ThemeButton withLabel /></div>
                <form action={logoutAction}>
                  <button className="block w-full px-5 py-2.5 text-left text-[15px] text-expense hover:bg-surface-2">Sair</button>
                </form>
              </div>
            </details>
          </div>
          {workspaces.length > 1 ? (
            <form action={switchWorkspaceAction} role="tablist" aria-label="Espaço" className="grid max-w-[420px] auto-cols-fr grid-flow-col gap-[3px] rounded-full bg-surface p-[3px] md:hidden">
              {workspaces.map((w) => (
                <button
                  key={w.id}
                  role="tab"
                  name="workspaceId"
                  value={w.id}
                  aria-selected={w.id === active.id}
                  className="truncate rounded-full px-2 py-2 text-[13px] font-semibold text-ink-2 aria-selected:bg-brand aria-selected:text-on-brand"
                >
                  {w.name}
                </button>
              ))}
            </form>
          ) : null}
        </header>
        <main className="flex flex-col gap-5 px-4 pb-28 pt-4 md:px-10 md:pb-12 md:pt-6 xl:px-16">{children}</main>
      </div>

      <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-30 grid h-[72px] grid-cols-[1fr_1fr_76px_1fr_1fr] border-t border-border bg-surface pb-2 md:hidden">
        {MOBILE_LEFT.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={current === href ? 'page' : undefined}
            className="flex flex-col items-center justify-center gap-0.5 text-[12px] font-medium text-ink-2 aria-[current=page]:text-brand"
          >
            <Icon size={24} strokeWidth={1.5} aria-hidden />
            {label}
          </Link>
        ))}
        <MobileFab />
        <Link
          href="/cartoes"
          aria-current={current === '/cartoes' ? 'page' : undefined}
          className="flex flex-col items-center justify-center gap-0.5 text-[12px] font-medium text-ink-2 aria-[current=page]:text-brand"
        >
          <CreditCard size={24} strokeWidth={1.5} aria-hidden />
          Cartões
        </Link>
        <details data-dropdown className="group relative flex">
          <summary
            aria-current={MORE.some((m) => m.href === current) ? 'page' : undefined}
            className="flex w-full cursor-pointer list-none flex-col items-center justify-center gap-0.5 text-[12px] font-medium text-ink-2 aria-[current=page]:text-brand"
          >
            <Ellipsis size={24} strokeWidth={1.5} aria-hidden />
            Mais
          </summary>
          <div className="fixed inset-x-3 bottom-[84px] z-40 overflow-hidden rounded-[24px] border border-border bg-surface py-2 shadow-2xl">
            <p className="truncate px-5 pb-1 pt-2 text-[12px] text-ink-2">{me.email}</p>
            {MORE.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} aria-current={current === href ? 'page' : undefined} className="flex items-center gap-4 px-5 py-3 text-[15px] hover:bg-surface-2 aria-[current=page]:text-brand-strong">
                {href === '/whatsapp' ? <WhatsappGlyph size={24} /> : <Icon size={22} strokeWidth={1.5} className="text-ink-2" aria-hidden />}
                {label}
              </Link>
            ))}
            <div className="border-t border-border px-2 pt-1">
              <ThemeButton withLabel />
              <form action={logoutAction}>
                <button className="flex h-11 w-full items-center gap-3 rounded-[8px] px-3 text-[15px] text-expense hover:bg-surface-2">
                  <LogOut size={20} strokeWidth={1.5} aria-hidden /> Sair
                </button>
              </form>
            </div>
          </div>
        </details>
      </nav>
      <DropdownCloser />
    </div>
  );
}
