import { redirect } from 'next/navigation';

/** O novo lançamento abre em janela sobre a lista de transações. */
export default async function Page({ searchParams }: { searchParams: Promise<{ mes?: string; cartao?: string; tipo?: string; conta?: string }> }) {
  const sp = await searchParams;
  const p = new URLSearchParams();
  if (sp.mes && /^\d{4}-\d{2}$/.test(sp.mes)) p.set('mes', sp.mes);
  const uuid = (v?: string) => (v && /^[0-9a-f-]{36}$/i.test(v) ? v : undefined);
  if (uuid(sp.cartao)) {
    p.set('novo', 'cartao');
    p.set('ncartao', sp.cartao!);
  } else {
    p.set('novo', sp.tipo === 'transferencia' ? 'transferencia' : sp.tipo === 'receita' ? 'receita' : 'despesa');
  }
  if (uuid(sp.conta)) p.set('nconta', sp.conta!);
  redirect(`/lancamentos?${p.toString()}`);
}
