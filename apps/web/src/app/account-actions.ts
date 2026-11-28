'use server';

import { adjustBalanceSchema, createAccountSchema, updateAccountSchema } from '@finflow/shared';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { ZodError } from 'zod';
import { api, ApiError } from '@/lib/api';
import type { FormState } from '@/lib/types';

function fieldErrors(error: ZodError): FormState {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) fields[issue.path.join('.')] ??= issue.message;
  return { ok: false, fields, message: 'Confira os campos destacados.' };
}

function apiFailure(e: unknown): FormState {
  if (e instanceof ApiError) return { ok: false, message: e.message, fields: Object.fromEntries((e.body.fields ?? []).map((f) => [f.path, f.message])) };
  console.error(e);
  return { ok: false, message: 'Não foi possível salvar agora. Tente de novo.' };
}

const str = (form: FormData, key: string) => form.get(key)?.toString().trim() || undefined;

function refresh() {
  revalidatePath('/contas', 'layout');
  revalidatePath('/inicio');
  revalidatePath('/lancamentos');
}

function read(form: FormData) {
  return {
    name: str(form, 'name') ?? '',
    type: str(form, 'type'),
    initialBalance: Number(form.get('initialBalance') || 0),
    openingDate: str(form, 'openingDate'),
    color: str(form, 'color')?.toLowerCase() ?? null,
    includeInTotal: form.get('includeInTotal') === 'on',
    institutionId: str(form, 'institutionId') ?? null,
  };
}

/** Volta para a tela de contas (mantendo o mês); só caminhos de /contas. */
function back(form: FormData) {
  const href = str(form, 'closeHref') ?? '/contas';
  return /^\/contas(\?[\w=&%.-]*)?$/.test(href) ? href : '/contas';
}

export async function saveAccountAction(_: FormState, form: FormData): Promise<FormState> {
  const workspaceId = str(form, 'workspaceId') ?? '';
  const id = str(form, 'id');
  const data = read(form);
  try {
    if (id) {
      const parsed = updateAccountSchema.safeParse(data);
      if (!parsed.success) return fieldErrors(parsed.error);
      await api(`/workspaces/${workspaceId}/accounts/${id}`, { method: 'PATCH', body: parsed.data });
    } else {
      const parsed = createAccountSchema.safeParse({ ...data, color: data.color ?? undefined, openingDate: data.openingDate });
      if (!parsed.success) return fieldErrors(parsed.error);
      await api(`/workspaces/${workspaceId}/accounts`, { method: 'POST', body: parsed.data });
    }
  } catch (e) {
    return apiFailure(e);
  }
  refresh();
  const to = back(form);
  if (form.get('again') === '1') redirect(`${to}${to.includes('?') ? '&' : '?'}nova=1`);
  redirect(to);
}

export async function adjustAccountAction(_: FormState, form: FormData): Promise<FormState> {
  const workspaceId = str(form, 'workspaceId') ?? '';
  const id = str(form, 'id') ?? '';
  const parsed = adjustBalanceSchema.safeParse({
    balance: Number(form.get('balance') || 0),
    mode: form.get('mode') === 'initial' ? 'initial' : 'transaction',
    description: str(form, 'description'),
  });
  if (!parsed.success) return fieldErrors(parsed.error);
  try {
    await api(`/workspaces/${workspaceId}/accounts/${id}/adjust`, { method: 'POST', body: parsed.data });
  } catch (e) {
    return apiFailure(e);
  }
  refresh();
  const to = back(form);
  redirect(`${to}${to.includes('?') ? '&' : '?'}conta=${id}`);
}

/** Chave "Incluir na soma da tela inicial" nos detalhes da conta. */
export async function toggleIncludeAction(form: FormData) {
  const workspaceId = str(form, 'workspaceId') ?? '';
  const id = str(form, 'id') ?? '';
  await api(`/workspaces/${workspaceId}/accounts/${id}`, { method: 'PATCH', body: { includeInTotal: form.get('include') === '1' } });
  refresh();
}

export async function setAccountArchivedAction(form: FormData) {
  const workspaceId = str(form, 'workspaceId') ?? '';
  const id = str(form, 'id') ?? '';
  const archive = form.get('archive') === '1';
  await api(`/workspaces/${workspaceId}/accounts/${id}/${archive ? 'archive' : 'unarchive'}`, { method: 'POST', body: {} });
  refresh();
  redirect(archive ? '/contas' : '/contas?arquivadas=1');
}
