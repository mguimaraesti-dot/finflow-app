import { Logo } from '@/components/logo';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[420px] flex-col justify-center gap-8 px-4 py-10">
      <div className="flex flex-col items-center gap-3 text-center">
        <Logo size={64} subtitle />
        <p className="text-[13px] text-ink-2">Para você ou para o casal.</p>
      </div>
      {children}
    </main>
  );
}
