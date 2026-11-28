import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { googleLoginEnabled, passwordLoginEnabled } from '@/lib/supabase';
import { ForgotForm } from '../forms';

export const metadata: Metadata = { title: 'Esqueci a senha' };
// Depende de variáveis do servidor (PASSWORD_LOGIN), não pode ser gerada no build.
export const dynamic = 'force-dynamic';

export default function Page() {
  if (!passwordLoginEnabled()) redirect('/entrar');
  return <ForgotForm google={googleLoginEnabled()} />;
}
