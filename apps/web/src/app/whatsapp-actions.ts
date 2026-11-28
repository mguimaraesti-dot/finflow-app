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
