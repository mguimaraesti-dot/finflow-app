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

  /** Baixa uma mídia recebida (áudio): a Meta devolve uma URL temporária que também exige o token. */
  async downloadMedia(mediaId: string, maxBytes = 8_000_000): Promise<{ data: Buffer; mimeType: string } | null> {
    const { WHATSAPP_ACCESS_TOKEN: token, WHATSAPP_GRAPH_VERSION: version } = this.config;
    if (!token) return null;
    if (!/^[\w.=-]{1,200}$/.test(mediaId)) {
      this.log.error(`mídia: id em formato inesperado (${mediaId.length} caracteres)`);
      return null;
    }
    try {
      const meta = await fetch(`https://graph.facebook.com/${version}/${mediaId}`, {
        headers: { authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000),
      });
      if (!meta.ok) {
        const err = (await meta.json().catch(() => null)) as { error?: { code?: number; message?: string } } | null;
        this.log.error(`mídia: consulta falhou HTTP ${meta.status} code=${err?.error?.code ?? '?'} ${err?.error?.message ?? ''}`.trim());
        return null;
      }
      const info = (await meta.json()) as { url?: string; mime_type?: string; file_size?: number };
      if (!info.url || (info.file_size ?? 0) > maxBytes) {
        this.log.error(`mídia: sem URL ou grande demais (${info.file_size ?? '?'} bytes)`);
        return null;
      }
      // A URL vem da própria Meta; só segue se for de um domínio dela.
      const host = new URL(info.url).hostname;
      if (!/(^|\.)(fbcdn\.net|fbsbx\.com|facebook\.com|whatsapp\.net)$/.test(host)) {
        this.log.error(`mídia: host inesperado ${host}`);
        return null;
      }
      const res = await fetch(info.url, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
      if (!res.ok) {
        this.log.error(`mídia: download falhou HTTP ${res.status}`);
        return null;
      }
      const data = Buffer.from(await res.arrayBuffer());
      if (data.length > maxBytes) {
        this.log.error(`mídia: grande demais (${data.length} bytes)`);
        return null;
      }
      return { data, mimeType: info.mime_type ?? 'audio/ogg' };
    } catch (e) {
      this.log.error(`mídia: ${(e as Error).name}`);
      return null;
    }
  }
}
