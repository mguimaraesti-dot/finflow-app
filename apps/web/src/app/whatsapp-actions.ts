'use server';

import { revalidatePath } from 'next/cache';
import { api, ApiError } from '@/lib/api';
import type { FormState } from '@/lib/types';

function destination(form: FormData) {
  return {
    workspaceId: form.get('workspaceId')?.toString() ?? '',
    accountId: form.get('accountId')?.toString() || null,
  };
}

function failure(e: unknown): FormState {
  if (e instanceof ApiError) return { ok: false, message: e.message };
  console.error(e);
  return { ok: false, message: 'Não foi possível agora. Tente de novo.' };
}

/** Gera o código de 6 dígitos que a pessoa manda no WhatsApp ("vincular 123456"). */
export async function whatsappCodeAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    const res = await api<{ code: string; expiresAt: string }>('/me/whatsapp/code', { method: 'POST', body: destination(form) });
    return { ok: true, data: { code: res.code, expiresAt: res.expiresAt } };
  } catch (e) {
    return failure(e);
  }
}

export async function whatsappDestinationAction(_: FormState, form: FormData): Promise<FormState> {
  try {
    await api('/me/whatsapp', { method: 'PATCH', body: destination(form) });
    revalidatePath('/whatsapp');
    return { ok: true, message: 'Destino atualizado.' };
  } catch (e) {
    return failure(e);
  }
}

export async function whatsappUnlinkAction() {
  await api('/me/whatsapp', { method: 'DELETE' });
  revalidatePath('/whatsapp');
}

interface MetaCheck {
  before: { ok: boolean; apps: { name: string; override: string | null }[]; error?: string };
  result: { ok: boolean; error?: string };
  after: { ok: boolean; apps: { name: string; override: string | null }[]; error?: string };
}

/** Inscreve o app nos webhooks da conta do WhatsApp na Meta e conta o que mudou. */
export async function whatsappMetaCheckAction(_: FormState): Promise<FormState> {
  try {
    const r = await api<MetaCheck>('/me/whatsapp/meta-check', { method: 'POST' });
    const show = (s: MetaCheck['before']) =>
      !s.ok ? `erro (${s.error})` : s.apps.length === 0 ? 'nenhum app inscrito' : s.apps.map((a) => `${a.name}${a.override ? ' → desviado para outro endereço' : ''}`).join(', ');
    if (!r.result.ok) return { ok: false, message: `A Meta recusou a inscrição: ${r.result.error}. Antes: ${show(r.before)}.` };
    return { ok: true, message: `Pronto. Antes: ${show(r.before)}. Agora: ${show(r.after)}. Mande a mensagem de novo.` };
  } catch (e) {
    return failure(e);
  }
}

/** Espaço padrão dos lançamentos pelo WhatsApp (a conta padrão volta para "automática"). */
export async function whatsappSpaceAction(form: FormData) {
  const workspaceId = form.get('workspaceId')?.toString() ?? '';
  await api('/me/whatsapp', { method: 'PATCH', body: { workspaceId, accountId: null } });
  revalidatePath('/whatsapp');
}
