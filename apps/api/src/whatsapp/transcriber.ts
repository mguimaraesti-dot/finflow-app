import { Inject, Injectable, Logger } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config';

// Dica de vocabulário para o Whisper: ajuda a escrever valores com dígitos e vírgula.
const PROMPT = 'Lançamentos financeiros em português: Combustível 100. Mercado 85,90 ontem. Salário 5000 receita. Netflix 55,90 nubank.';

/** Transforma o áudio do WhatsApp em texto pela API da Groq (Whisper, compatível com OpenAI). */
@Injectable()
export class Transcriber {
  private readonly log = new Logger('Transcrição');

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  get enabled() {
    return Boolean(this.config.GROQ_API_KEY);
  }

  async transcribe(audio: Buffer, mimeType: string): Promise<string | null> {
    const key = this.config.GROQ_API_KEY;
    if (!key) return null;
    const ext = mimeType.includes('mpeg') ? 'mp3' : mimeType.includes('mp4') || mimeType.includes('aac') ? 'm4a' : 'ogg';
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(audio)], { type: mimeType.split(';')[0] }), `audio.${ext}`);
    form.append('model', this.config.GROQ_STT_MODEL);
    form.append('language', 'pt');
    form.append('temperature', '0');
    form.append('response_format', 'json');
    form.append('prompt', PROMPT);
    try {
      const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { authorization: `Bearer ${key}` },
        body: form,
        signal: AbortSignal.timeout(20000),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: { message?: string; code?: string } } | null;
        this.log.error(`falhou: HTTP ${res.status} ${body?.error?.code ?? ''} ${body?.error?.message ?? ''}`.trim());
        return null;
      }
      const { text } = (await res.json()) as { text?: string };
      return text?.trim() || null;
    } catch (e) {
      this.log.error(`falhou: ${(e as Error).name}`);
      return null;
    }
  }
}
