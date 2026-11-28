import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL_APP: z.string().url(),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET precisa de pelo menos 32 caracteres'),
  API_PORT: z.coerce.number().int().default(4000),
  API_CORS_ORIGIN: z.string().default('http://localhost:3000'),
  WEB_URL: z.string().url().default('http://localhost:3000'),
  /** Login com Google via Supabase Auth. Sem estas duas, o login com Google fica desligado. */
  SUPABASE_URL: z.string().url().optional(),
  /** off = só login com Google: cadastro, login e recuperação por senha respondem 403. */
  PASSWORD_AUTH: z.enum(['on', 'off']).default('on'),
  /** enforce = recusa requisições se o papel do banco ignorar RLS; warn = só avisa no log e no /health. */
  DB_ROLE_GUARD: z.enum(['enforce', 'warn']).default('enforce'),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(10).optional(),
  /** WhatsApp (API oficial da Meta). Sem token, ID do número e chave do app, a integração fica desligada. */
  WHATSAPP_ACCESS_TOKEN: z.string().min(20).optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().regex(/^\d+$/).optional(),
  WHATSAPP_APP_SECRET: z.string().min(16).optional(),
  /** Texto livre que a Meta devolve na verificação do webhook; você escolhe e cadastra nos dois lados. */
  WHATSAPP_VERIFY_TOKEN: z.string().min(16).optional(),
  /** Número exibido para a pessoa salvar nos contatos, ex.: +1 555 123 4567. */
  WHATSAPP_DISPLAY_NUMBER: z.string().optional(),
  /** ID da conta do WhatsApp Business (WABA) na Meta; usado para inscrever o app nos webhooks. */
  WHATSAPP_BUSINESS_ACCOUNT_ID: z.string().regex(/^\d+$/).optional(),
  /** Transcrição de áudio (Groq, modelo Whisper). Sem a chave, áudios recebem uma resposta pedindo texto. */
  GROQ_API_KEY: z.string().min(20).optional(),
  GROQ_STT_MODEL: z.string().default('whisper-large-v3-turbo'),
  WHATSAPP_GRAPH_VERSION: z.string().regex(/^v\d+\.\d+$/).default('v25.0'),
});

export type AppConfig = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Configuração inválida: ${issues}`);
  }
  return parsed.data;
}

export const APP_CONFIG = Symbol('APP_CONFIG');

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_DAYS = 30;
export const PASSWORD_RESET_TTL_MINUTES = 30;
export const INVITE_TTL_DAYS = 7;
