import { MessageCircle } from 'lucide-react';

/** Verde do WhatsApp; o símbolo é um balão genérico (o logotipo oficial é marca da Meta). */
export const WHATSAPP_GREEN = '#25d366';

export function WhatsappGlyph({ size = 22 }: { size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center rounded-full text-white" style={{ width: size, height: size, background: WHATSAPP_GREEN }} aria-hidden>
      <MessageCircle size={Math.round(size * 0.6)} strokeWidth={2.5} fill="currentColor" />
    </span>
  );
}

/** Marca de lançamento que veio de uma mensagem do WhatsApp. */
export function WhatsappMark({ size = 20 }: { size?: number }) {
  return (
    <span title="Lançado pelo WhatsApp" className="inline-flex shrink-0">
      <WhatsappGlyph size={size} />
      <span className="sr-only">Lançado pelo WhatsApp</span>
    </span>
  );
}
