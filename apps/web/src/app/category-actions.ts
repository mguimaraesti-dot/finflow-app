'use server';

import { createCategorySchema, updateCategorySchema } from '@finflow/shared';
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
  if (e instanceof ApiError) return { ok: false, message: e.message };
  console.error(e);
  return { ok: false, message: 'Não foi possível salvar agora. Tente de novo.' };
}

const str = (form: FormData, key: string) => form.get(key)?.toString().trim() || undefined;

function refresh() {
  revalidatePath('/categorias');
  revalidatePath('/lancamentos');
  revalidatePath('/inicio');
}

/** Volta para a lista (mantendo a aba); só caminhos de /categorias. */
function back(form: FormData) {
  const href = str(form, 'closeHref') ?? '/categorias';
  return /^\/categorias(\?[\w=&%.-]*)?$/.test(href) ? href : '/categorias';
}

export async function saveCategoryAction(_: FormState, form: FormData): Promise<FormState> {
  const workspaceId = str(form, 'workspaceId') ?? '';
  const id = str(form, 'id');
  const data = {
    name: str(form, 'name') ?? '',
    icon: str(form, 'icon') ?? null,
    color: str(form, 'color')?.toLowerCase() ?? null,
    parentId: str(form, 'parentId') ?? null,
  };
  try {
    if (id) {
      const parsed = updateCategorySchema.safeParse(data);
      if (!parsed.success) return fieldErrors(parsed.error);
      await api(`/workspaces/${workspaceId}/categories/${id}`, { method: 'PATCH', body: parsed.data });
    } else {
      const parsed = createCategorySchema.safeParse({ ...data, kind: str(form, 'kind') });
      if (!parsed.success) return fieldErrors(parsed.error);
      await api(`/workspaces/${workspaceId}/categories`, { method: 'POST', body: parsed.data });
    }
  } catch (e) {
    return apiFailure(e);
  }
  refresh();
  redirect(back(form));
}

export async function setCategoryArchivedAction(form: FormData) {
  const workspaceId = str(form, 'workspaceId') ?? '';
  const id = str(form, 'id') ?? '';
  const archive = form.get('archive') === '1';
  await api(`/workspaces/${workspaceId}/categories/${id}/${archive ? 'archive' : 'unarchive'}`, { method: 'POST', body: {} });
  refresh();
  redirect(back(form));
}
