import { Inject, Injectable, Logger } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config';

/** Envia respostas de texto pela API oficial do WhatsApp (Cloud API da Meta). */
@Injectable()
export class WhatsappSender {
  private readonly log = new Logger('WhatsApp');

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  async send(to: string, body: string): Promise<boolean> {
    const { WHATSAPP_ACCESS_TOKEN: token, WHATSAPP_PHONE_NUMBER_ID: phoneId, WHATSAPP_GRAPH_VERSION: version } = this.config;
    if (!token || !phoneId) return false;
    try {
      const res = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body, preview_url: false } }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        // Só o status e o código de erro da Meta: nunca o token nem a mensagem enviada.
        const detail = (await res.json().catch(() => null)) as { error?: { code?: number; message?: string } } | null;
        this.log.error(`envio falhou: HTTP ${res.status} code=${detail?.error?.code ?? '?'} ${detail?.error?.message ?? ''}`.trim());
        return false;
      }
      return true;
    } catch (e) {
      this.log.error(`envio falhou: ${(e as Error).name}`);
      return false;
    }
  }
}
