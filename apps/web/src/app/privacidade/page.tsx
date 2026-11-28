import type { Metadata } from 'next';
import Link from 'next/link';
import { Logo } from '@/components/logo';

export const metadata: Metadata = { title: 'Política de privacidade' };

const UPDATED = '28 de novembro de 2026 (áudios do WhatsApp)';

function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="flex flex-col gap-2">
      <h2 className="text-[18px] font-semibold" style={{ fontFamily: 'var(--font-heading)' }}>{title}</h2>
      <div className="flex flex-col gap-2 text-[15px] leading-relaxed text-ink-2">{children}</div>
    </section>
  );
}

/** Página pública exigida pela Meta para publicar o app do WhatsApp. */
export default function Page() {
  const contact = process.env.PRIVACY_CONTACT_EMAIL;
  return (
    <main className="mx-auto flex w-full max-w-[760px] flex-col gap-7 px-5 py-10">
      <Link href="/" aria-label="FinFlow">
        <Logo size={44} subtitle />
      </Link>
      <header className="flex flex-col gap-1">
        <h1 className="text-[28px] font-medium" style={{ fontFamily: 'var(--font-heading)' }}>Política de privacidade</h1>
        <p className="text-[13px] text-ink-2">Atualizada em {UPDATED}.</p>
      </header>

      <Section title="Quem somos">
        <p>
          O FinFlow é um aplicativo de gestão financeira pessoal, de uso privado, para organizar contas, cartões, despesas e receitas de
          uma pessoa ou de um casal. Não exibe anúncios e não vende dados.
        </p>
      </Section>

      <Section title="Quais dados guardamos">
        <ul className="list-disc space-y-1 pl-5">
          <li>Nome e e-mail da sua conta Google, usados só para identificar você no login.</li>
          <li>Os dados financeiros que você mesmo cadastra: contas, cartões, lançamentos, categorias e espaços compartilhados.</li>
          <li>
            Se você conectar o WhatsApp: o número de telefone conectado e o texto das mensagens que você envia ao FinFlow, com o resultado
            de cada uma. Áudios são transformados em texto e só o texto é guardado; o arquivo de áudio não fica salvo. As mensagens ficam
            guardadas por até 60 dias.
          </li>
          <li>Registros técnicos de segurança (datas de acesso e alterações), para proteger a sua conta.</li>
        </ul>
      </Section>

      <Section title="Como usamos">
        <p>
          Os dados servem só para o funcionamento do FinFlow: mostrar seus saldos e relatórios, permitir o acesso das pessoas que você
          convidou para um espaço compartilhado e registrar os lançamentos que você envia pelo WhatsApp. Cada espaço só é visível para os
          seus membros.
        </p>
      </Section>

      <Section title="Com quem compartilhamos">
        <p>Não vendemos nem cedemos seus dados. Eles passam apenas pelos serviços que mantêm o FinFlow funcionando:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Vercel, que hospeda o aplicativo;</li>
          <li>Supabase, que guarda o banco de dados e confirma o login com Google;</li>
          <li>Meta (WhatsApp Business Platform), que entrega as mensagens do WhatsApp, só se você conectar o seu número;</li>
          <li>Groq, que transforma em texto os áudios enviados pelo WhatsApp, sem usar esse conteúdo para treinar modelos.</li>
        </ul>
      </Section>

      <Section id="exclusao" title="Como excluir seus dados">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Para parar de usar o WhatsApp: no FinFlow, abra <strong>WhatsApp</strong> no menu e toque em <strong>Desconectar</strong>. O
            número deixa de ser aceito na hora.
          </li>
          <li>Lançamentos, contas e cartões podem ser apagados a qualquer momento dentro do próprio aplicativo.</li>
          <li>
            Para excluir a conta inteira e todos os dados ligados a ela
            {contact ? (
              <>
                , escreva para <a href={`mailto:${contact}`} className="font-semibold text-brand">{contact}</a>
              </>
            ) : (
              ', fale com a pessoa responsável pelo FinFlow que convidou você'
            )}
            . A exclusão é feita em até 30 dias.
          </li>
        </ul>
      </Section>

      <Section title="Segurança">
        <p>
          O acesso é feito pelo login do Google, a comunicação é sempre criptografada (HTTPS) e o banco de dados isola os dados de cada
          pessoa e de cada espaço. Mensagens do WhatsApp só são aceitas quando vêm assinadas pela Meta e de um número conectado.
        </p>
      </Section>
    </main>
  );
}
