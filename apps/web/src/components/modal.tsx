import Link from 'next/link';
import { X } from 'lucide-react';

/**
 * Janela por cima da tela, controlada pela URL (?nova=1, ?conta=…): funciona sem JavaScript,
 * o botão voltar fecha e o link pode ser compartilhado. No celular vira uma folha de baixo.
 */
export function Modal({ title, closeHref, children, wide = false }: { title: string; closeHref: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <Link href={closeHref} aria-label="Fechar" className="absolute inset-0 bg-black/60" scroll={false} />
      <div
        className={`relative max-h-[92dvh] w-full overflow-y-auto rounded-t-[25px] bg-surface p-6 shadow-2xl md:rounded-[25px] md:p-8 ${wide ? 'md:max-w-[720px]' : 'md:max-w-[600px]'}`}
      >
        <div className="mb-5 flex items-start justify-between gap-4">
          <h2 className="text-[20px] font-medium md:text-[22px]">{title}</h2>
          <Link href={closeHref} aria-label="Fechar" scroll={false} className="-mr-2 -mt-1 grid size-10 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-surface-2">
            <X size={22} aria-hidden />
          </Link>
        </div>
        {children}
      </div>
    </div>
  );
}
