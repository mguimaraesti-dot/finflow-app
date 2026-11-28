import { Monitor, Moon, Sun } from 'lucide-react';
import { cookies } from 'next/headers';
import { setThemeAction } from '@/app/actions';

const NEXT = { dark: 'light', light: 'system', system: 'dark' } as const;
const LABEL = { system: 'Tema: automático', light: 'Tema: claro', dark: 'Tema: escuro' } as const;
const ICON = { system: Monitor, light: Sun, dark: Moon } as const;

/** Alterna Escuro → Claro → Automático (segue o aparelho). */
export async function ThemeButton({ withLabel = false }: { withLabel?: boolean }) {
  const raw = (await cookies()).get('ff_theme')?.value;
  const theme = raw === 'light' || raw === 'system' ? raw : 'dark';
  const Icon = ICON[theme];
  return (
    <form action={setThemeAction}>
      <input type="hidden" name="theme" value={NEXT[theme]} />
      {withLabel ? (
        <button className="flex h-11 w-full items-center gap-3 rounded-[8px] px-3 text-[15px] text-ink-2 hover:bg-surface-2" title="Trocar tema">
          <Icon size={20} strokeWidth={1.5} aria-hidden /> {LABEL[theme].replace('Tema: ', 'Tema ')}
        </button>
      ) : (
        <button aria-label={`${LABEL[theme]}. Trocar`} className="grid size-11 place-items-center rounded-full bg-surface-2 text-ink-2">
          <Icon size={20} strokeWidth={1.5} aria-hidden />
        </button>
      )}
    </form>
  );
}
