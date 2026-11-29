'use server';

import { copyBudgetsSchema, setBudgetSchema } from '@finflow/shared';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import type { FormState } from '@/lib/types';

const str = (form: FormData, key: string) => form.get(key)?.toString().trim() || undefined;
const UUID = /^[0-9a-f-]{36}$/i;

function refresh() {
  revalidatePath('/planejamento');
  revalidatePath('/inicio');
}

function back(form: FormData) {
  const href = str(form, 'closeHref') ?? '/planejamento';
  return /^\/planejamento(\?[\w=&%.-]*)?$/.test(href) ? href : '/planejamento';
}

export async function saveBudgetAction(_: FormState, form: FormData): Promise<FormState> {
  const workspaceId = str(form, 'workspaceId') ?? '';
  const categoryId = str(form, 'categoryId') ?? '';
  if (!UUID.test(categoryId)) return { ok: false, fields: { categoryId: 'Escolha uma categoria' }, message: 'Escolha uma categoria.' };
  const parsed = setBudgetSchema.safeParse({ month: str(form, 'month'), amount: Number(form.get('amount') || 0) });
  if (!parsed.success) return { ok: false, fields: { amount: parsed.error.issues[0]?.message ?? 'Valor inválido' }, message: 'Confira o valor.' };
  try {
    await api(`/workspaces/${workspaceId}/budgets/${categoryId}`, { method: 'PUT', body: parsed.data });
  } catch (e) {
    if (e instanceof ApiError) return { ok: false, message: e.message };
    console.error(e);
    return { ok: false, message: 'Não foi possível salvar agora. Tente de novo.' };
  }
  refresh();
  redirect(back(form));
}

export async function removeBudgetAction(form: FormData) {
  const workspaceId = str(form, 'workspaceId') ?? '';
  const categoryId = str(form, 'categoryId') ?? '';
  const month = str(form, 'month') ?? '';
  await api(`/workspaces/${workspaceId}/budgets/${categoryId}?month=${encodeURIComponent(month)}`, { method: 'DELETE' });
  refresh();
  redirect(back(form));
}

export async function copyBudgetsAction(form: FormData) {
  const workspaceId = str(form, 'workspaceId') ?? '';
  const parsed = copyBudgetsSchema.safeParse({ from: str(form, 'from'), to: str(form, 'to') });
  if (parsed.success) await api(`/workspaces/${workspaceId}/budgets/copy`, { method: 'POST', body: parsed.data });
  refresh();
  redirect(back(form));
}
