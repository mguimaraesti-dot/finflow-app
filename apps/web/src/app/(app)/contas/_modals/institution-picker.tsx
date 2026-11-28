'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ChevronRight, Search, Wallet } from 'lucide-react';
import { InstitutionBadge, type InstitutionRef } from '@/components/account-icon';

/** Primeiro passo da nova conta: escolher a instituição (com busca), como no Mobills. */
export function InstitutionPicker({ institutions, hrefFor }: { institutions: InstitutionRef[]; hrefFor: Record<string, string> }) {
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const n = q.trim().toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{Diacritic}/gu, '');
    return n ? institutions.filter((i) => i.name.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/\p{Diacritic}/gu, '').includes(n)) : institutions;
  }, [q, institutions]);
  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center gap-3 border-b border-ink-3 pb-2">
        <Search size={20} className="text-ink-2" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome" aria-label="Buscar instituição por nome" className="w-full bg-transparent text-[15px] outline-none placeholder:text-ink-3" />
      </label>
      <ul className="flex flex-col py-2">
        {list.map((i) => (
          <li key={i.id}>
            <Link href={hrefFor[i.id]!} scroll={false} className="flex items-center gap-4 rounded-[14px] px-1 py-3 hover:bg-surface-2">
              <InstitutionBadge institution={i} size={40} />
              <span className="flex-1 text-[15px] font-semibold">{i.name}</span>
              <ChevronRight size={20} className="text-ink-2" aria-hidden />
            </Link>
          </li>
        ))}
        <li>
          <Link href={hrefFor.none!} scroll={false} className="flex items-center gap-4 rounded-[14px] px-1 py-3 hover:bg-surface-2">
            <span className="grid size-10 place-items-center rounded-full bg-surface-2 text-ink-2" aria-hidden>
              <Wallet size={20} />
            </span>
            <span className="flex-1 text-[15px] font-semibold">Outra / sem instituição <span className="block text-[12px] font-normal text-ink-2">Carteira, dinheiro, cofrinho…</span></span>
            <ChevronRight size={20} className="text-ink-2" aria-hidden />
          </Link>
        </li>
        {list.length === 0 ? <li className="px-1 py-3 text-[14px] text-ink-2">Nenhuma instituição com esse nome. Use “Outra / sem instituição”.</li> : null}
      </ul>
    </div>
  );
}
