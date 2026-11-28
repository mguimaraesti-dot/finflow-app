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

  /** Apps inscritos nos webhooks da conta do WhatsApp (e o desvio de URL, se houver). */
  async subscriptions(): Promise<{ ok: boolean; apps: { name: string; override: string | null }[]; error?: string }> {
    const r = await this.graph('GET', 'subscribed_apps');
    if (!r.ok) return { ok: false, apps: [], error: r.error };
    const data = (r.body as { data?: { whatsapp_business_api_data?: { name?: string }; override_callback_uri?: string }[] }).data ?? [];
    return { ok: true, apps: data.map((d) => ({ name: d.whatsapp_business_api_data?.name ?? '?', override: d.override_callback_uri ?? null })) };
  }

  /** Inscreve este app nos webhooks da conta do WhatsApp, sem desvio de URL. */
  async subscribe(): Promise<{ ok: boolean; error?: string }> {
    const r = await this.graph('POST', 'subscribed_apps');
    return r.ok ? { ok: true } : { ok: false, error: r.error };
  }

  private async graph(method: 'GET' | 'POST', edge: string): Promise<{ ok: boolean; body?: unknown; error?: string }> {
    const { WHATSAPP_ACCESS_TOKEN: token, WHATSAPP_BUSINESS_ACCOUNT_ID: waba, WHATSAPP_GRAPH_VERSION: version } = this.config;
    if (!token || !waba) return { ok: false, error: 'faltam WHATSAPP_ACCESS_TOKEN ou WHATSAPP_BUSINESS_ACCOUNT_ID' };
    try {
      const res = await fetch(`https://graph.facebook.com/${version}/${waba}/${edge}`, {
        method,
        headers: { authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      });
      const body = (await res.json().catch(() => null)) as { error?: { code?: number; message?: string } } | null;
      if (!res.ok) return { ok: false, error: `HTTP ${res.status} code=${body?.error?.code ?? '?'} ${body?.error?.message ?? ''}`.trim() };
      return { ok: true, body };
    } catch (e) {
      return { ok: false, error: (e as Error).name };
    }
  }
}
