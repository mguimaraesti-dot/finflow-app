import { redirect } from 'next/navigation';

/** A edição abre em janela sobre a lista de transações. */
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ mes?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect('/lancamentos');
  redirect(`/lancamentos?${sp.mes && /^\d{4}-\d{2}$/.test(sp.mes) ? `mes=${sp.mes}&` : ''}editar=${id}`);
}
