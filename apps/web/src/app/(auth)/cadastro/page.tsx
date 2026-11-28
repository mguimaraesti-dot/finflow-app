import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { googleLoginEnabled, passwordLoginEnabled } from '@/lib/supabase';
import { RegisterForm } from '../forms';

export const metadata: Metadata = { title: 'Criar conta' };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const sp = await searchParams;
  if (!passwordLoginEnabled()) redirect(sp.next ? `/entrar?next=${encodeURIComponent(sp.next)}` : '/entrar');
  return <RegisterForm next={sp.next} google={googleLoginEnabled()} />;
}
