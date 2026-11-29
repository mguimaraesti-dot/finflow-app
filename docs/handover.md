# Handover — FinFlow · Gestão Financeira

Situação em 28/11/2026. Ponto de partida para quem assume o projeto (pessoa ou agente).
Leia antes o [CLAUDE.md](../CLAUDE.md) (regras que não mudam sem conversar com o dono) e os
[ADRs](decisions/).

## 1. O produto em uma frase

Gestão financeira pessoal inspirada na UX do Mobills (sem copiar marca, código ou textos).
Toda pessoa tem um espaço **Pessoal**; pode criar um espaço **Casal** (2 membros) por convite.
Uso diário previsto no celular; a Web veio primeiro.

## 2. Onde está cada coisa

| Item | Onde |
|---|---|
| Código | GitHub `mguimaraesti-dot/finflow-app`, branch `main` (push direto, decisão do dono) |
| Repositório antigo | `mguimaraesti-dot/finflow` — outro projeto, em produção, **não mexer** |
| Web (produção) | https://finflow-app-vh9p.vercel.app — projeto Vercel `finflow-web`, root `apps/web` |
| API (produção) | https://finflow-app-ruddy.vercel.app — projeto Vercel `finflow-api`, root `apps/api` (`/health`) |
| Vercel | time `team_72JJSOPecpF7U9t8xS5GR8XU`; deploy automático a cada push na `main`; região `gru1` |
| Banco | Supabase, projeto `ujhlhbwqqwhthsexypto` (Postgres). Só o banco é usado; a Data API não |
| Design | Artefatos "FinFlow — Design System" e "FinFlow — Protótipos mobile" no Claude |

**Segredos (nomes, nunca valores):**
- GitHub Actions: `PROD_DATABASE_URL` (session pooler, porta 5432) e `PROD_API_DB_PASSWORD`.
- Vercel `finflow-api`: `DATABASE_URL_APP`, `JWT_ACCESS_SECRET`, `WEB_URL`, `API_CORS_ORIGIN`.
- Vercel `finflow-web`: `API_URL`.
- `SUPABASE_SECRET_KEY` não é usada: pode ser apagada da Vercel.

Se o projeto mudar de mãos, gire `JWT_ACCESS_SECRET` (derruba todas as sessões) e a senha do
papel `finflow_api`, e transfira a posse do repositório, do time Vercel e do projeto Supabase.

## 3. Arquitetura

Monorepo pnpm + Turborepo, TypeScript, Node 22.

- `packages/shared` — regras puras: dinheiro em centavos, datas `yyyy-mm-dd`, ciclo de fatura,
  parcelas e recorrência, schemas Zod usados no cliente e no servidor.
- `packages/db` — Prisma 6 + migrations SQL à mão (RLS, CHECKs, views de saldo, funções).
- `apps/api` — NestJS 11, única porta de escrita no banco. Roda na Vercel como função (`api/index.js`).
- `apps/web` — Next.js 16 (App Router). Server Actions fazem papel de BFF; os tokens ficam em
  cookies httpOnly (`ff_at`, `ff_rt`, `ff_ws`) e o navegador nunca fala com a API.

Pontos que sustentam tudo:
- **Isolamento por RLS** — a API conecta como `finflow_api` (sem BYPASSRLS) e cada requisição roda
  em `prisma.asUser(userId, tx => …)`. O teste `isolation.test.ts` falha se uma tabela nova com
  `workspace_id` ficar sem RLS.
- **Saldos derivados** — views `account_balances` e `invoice_balances`; nunca coluna de saldo.
- **Compra no cartão pertence à fatura**; só o pagamento da fatura (`invoice_payment`) mexe na conta.
- **Transferência** = duas pernas (`transfer_out`/`transfer_in`) ligadas por `transfer_group_id`.
- **Auditoria** em toda escrita relevante (`AuditService.log`, na mesma transação).
- **Idempotência** nos POSTs de criação (`Idempotency-Key`).

## 4. O que está pronto e publicado

- Cadastro, login por senha (Argon2id), refresh com rotação e detecção de reuso, sessões.
- Espaços Pessoal e Casal, convites (link copiável), papéis dono/editor/leitor.
- Contas com saldo inicial, atual e previsto.
- Lançamentos: receita/despesa, pago/pendente, ignorar nos totais, parcelado, recorrente mensal,
  edição, exclusão com "Desfazer" (só este / este e os próximos).
- Cartões: cadastro, compras à vista e parceladas na fatura certa, faturas por mês
  (aberta/fechada/vencida/paga), pagamento total ou parcial, estorno (só pela API), limite disponível.
- Transferências entre contas.
- A pagar e receber: vencidas, hoje, 7 dias, mais adiante, com faturas e baixa em um toque.
- Dashboard por mês no estilo Mobills, com quadros que a pessoa escolhe mostrar.
- Lançamento por mensagem no WhatsApp (seção 5b).
- Categorias (`/categorias`): criar, editar, cor, ícone (64, lista em `@finflow/shared/categories`),
  subcategorias de um nível, arquivar/reativar (arquivar a mãe leva as filhas). Subcategoria sem cor
  herda a da mãe. Filtrar por uma categoria-mãe em Transações inclui as subcategorias.
- Planejamento (`/planejamento` e quadro no Dashboard): valor por mês em categorias principais de
  despesa (tabela `budgets`, com RLS). O gasto é derivado dos lançamentos do mês (pagos e pendentes,
  compras no cartão incluídas, subcategorias somadas na mãe). "Copiar de…" usa o último mês com
  planejamento e não sobrescreve valores já definidos.
- Relatórios (`/relatorios`): por categoria (com subcategorias e média por mês), receitas x despesas
  por mês e evolução do saldo, em períodos de 1, 3, 6 ou 12 meses (a API aceita até 24). Gráficos em
  SVG próprio (`components/report-charts.tsx`), sem biblioteca. Nos gráficos a receita usa
  `--chart-income` (verde-azulado), porque o par verde/vermelho do app não passa no teste de daltonismo.

Testes: 59 em `shared` e 86 na API (integração contra Postgres real), todos passando.

## 5. Login com Google (Supabase Auth) — em produção desde 28/11/2026

Decisão: o Supabase só **confirma a identidade** do Google; quem entra recebe os tokens do
próprio FinFlow, então RLS, espaços e auditoria não mudam. Pedido do dono no lugar de e-mail de
recuperação de senha e de verificação em duas etapas (ambos descartados).

**Pronto (commit `ed60e97`, API):**
- `POST /auth/google { accessToken }` — a API chama `GET {SUPABASE_URL}/auth/v1/user` para validar
  o token, depois: identidade já vinculada → entra; e-mail igual a uma conta existente **e
  confirmado pelo Google** → vincula; senão cria conta com espaço Pessoal e categorias.
- Tabela `user_identities` (RLS, só a aplicação acessa); `users.password_hash` virou opcional.
- Sem `SUPABASE_URL`/`SUPABASE_PUBLISHABLE_KEY` na API, o endpoint responde 503 (desligado).
- Testes em `apps/api/test/google.test.ts`.

**Web (pronto):** botão "Entrar com Google" em Entrar e Cadastro (`app/google-actions.ts`), retorno
em `app/auth/callback/route.ts` (troca o código, valida na API, grava a sessão do FinFlow e descarta
a do Supabase). O botão só aparece com `GOOGLE_LOGIN=on` na Web.

**Variáveis já na Vercel:** `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` (API e Web, chave pública) e
`SITE_URL` (Web) e `GOOGLE_LOGIN=on` (Web).

**Só Google (desde 28/11/2026):** `PASSWORD_AUTH=off` na API e `PASSWORD_LOGIN=off` na Web. A API
responde 403 a cadastro, login e recuperação por senha, e a Web mostra só o botão do Google
(cadastro e "Esqueci a senha" levam para Entrar). Para voltar a aceitar senha, troque as duas
variáveis para `on` e publique de novo.

**Configuração feita pelo dono (o segredo do Google fica só no Google Cloud e no Supabase).** O provedor
Email do Supabase foi desligado: o FinFlow não usa o cadastro do Supabase. Para refazer:
1. Google Cloud → APIs e serviços → Credenciais → ID do cliente OAuth (Aplicativo da Web).
   URI de redirecionamento autorizado: `https://ujhlhbwqqwhthsexypto.supabase.co/auth/v1/callback`.
2. Supabase → Authentication → Sign In / Providers → Google: ativar e colar Client ID e Secret.
3. Supabase → Authentication → URL Configuration: Site URL = endereço da Web; em Redirect URLs,
   `https://finflow-app-vh9p.vercel.app/auth/callback` e `http://localhost:3000/auth/callback`.

**Visual (28/11/2026):** identidade inspirada no levantamento do Mobills enviado pelo dono (paleta
Material, roxo `#7C4DFF`, Maven Pro + Noto Sans, cantos de 25px, trilho lateral de ícones). Tokens em
`apps/web/src/app/globals.css`; escuro é o padrão, com claro e automático pelo botão de tema (cookie
`ff_theme`). Nome e logo são do FinFlow. Se o app for aberto ao público, rever a semelhança visual.

**Instituições:** catálogo global em `institutions` (nome, código COMPE, cor da marca), semeado
pela migration `20261128000000`. Só nome e cor: logotipos são marcas de terceiros e não ficam no app
(o círculo mostra as iniciais na cor da marca).

## 5b. WhatsApp — lançar por mensagem (API oficial da Meta)

- Pessoa conecta em **WhatsApp** (menu): gera um código de 6 dígitos (vale 15 min) e manda
  "vincular 123456" para o número do FinFlow. O número fica ligado à pessoa e ao espaço ativo.
- Mensagens: "Combustível 100", "Mercado 85,90 ontem", "Netflix 55,90 nubank", "Salário 5000",
  "desfazer" (último lançamento, até 24 h), "saldo", "ajuda". Interpretação em
  `@finflow/shared/whatsapp` (`parseEntryMessage`, função pura com testes); categorias por nome da
  categoria do espaço ou por palavra-chave; data futura nasce pendente.
- Webhook `GET/POST /whatsapp/webhook` na API: verificação com `WHATSAPP_VERIFY_TOKEN`; toda chamada
  POST precisa do `X-Hub-Signature-256` válido (HMAC com `WHATSAPP_APP_SECRET`). Só eventos do
  `WHATSAPP_PHONE_NUMBER_ID` configurado; `whatsapp_inbox` evita processar a mesma mensagem duas vezes.
- Lançamentos gravados com `source = whatsapp`, dentro de `asUser(dono)` (RLS e auditoria normais).
  `whatsapp_links`/`whatsapp_codes`/`whatsapp_inbox` são tabelas da aplicação (como `users`).
- Custo: mensagens recebidas são grátis; respostas usam a faixa gratuita de 1.000 mensagens de
  serviço por número por mês (regra da Meta desde 01/10/2026). Número de teste: até 5 destinatários.
- Token: usar token de **usuário do sistema** (não expira). O temporário do painel vence em 24 h.
- Versão da Graph API em `WHATSAPP_GRAPH_VERSION` (padrão v25.0); atualizar antes de ela ser desativada.
- **Em produção desde 28/11/2026** com o número de teste +1 555 191 7086 (app Meta "FinFlow Finance",
  portfólio "FinFlow Finance", WABA 1171870722195669, número 1439513599249440).
- Lições da configuração:
  - O app precisa estar **publicado** na Meta; sem isso só chegam webhooks de teste do painel.
  - A tela de teste da Etapa 1 inscreve só o app de teste da Meta na WABA. O botão
    "Verificar ligação com a Meta" (página WhatsApp, `POST /me/whatsapp/meta-check`) inscreve o
    FinFlow (`subscribed_apps`); precisa de `WHATSAPP_BUSINESS_ACCOUNT_ID`.
  - O número de teste é dos EUA e a Meta bloqueia envio para celulares +55 (erro 130497): as
    mensagens recebidas viram lançamentos, mas a confirmação não chega. A página WhatsApp mostra
    "Recebidos pelo WhatsApp". Para ter resposta: número brasileiro próprio (Etapa 2 da Meta) e trocar
    `WHATSAPP_PHONE_NUMBER_ID`/`WHATSAPP_DISPLAY_NUMBER`/`WHATSAPP_BUSINESS_ACCOUNT_ID`.
  - Política de privacidade pública em `/privacidade` (exigida para publicar o app).
  - A API registra no log verificações e webhooks recusados (motivo, sem expor segredos).
- **Pessoal ou Casal:** o número tem um espaço padrão (página WhatsApp ou "usar casal"/"usar pessoal").
  Citar o espaço na mensagem ("Mercado 85 casal", nome do espaço ou apelidos pessoal/casal) lança só
  aquela mensagem lá (`detectSpace`). "saldo casal" mostra o saldo do outro espaço; "desfazer" apaga
  no espaço onde o último lançamento caiu.
- **Áudio:** mensagens de áudio de números conectados são baixadas da Meta (`/{media-id}`) e
  transcritas pela Groq (Whisper, `GROQ_API_KEY`, plano gratuito, `language=pt`). Valores falados por
  extenso viram dígitos (`spokenNumbersToDigits`) e o texto segue o mesmo caminho de uma mensagem
  digitada. Só o texto fica guardado (com 🎤 no histórico). Sem a chave, o áudio recebe pedido de texto.
  Funcionando em produção desde 28/11/2026. A mídia vem de `lookaside.fbsbx.com` (lista de hosts da
  Meta em `whatsapp.sender.ts`). Erro 401/190 da Meta = token vencido: usar sempre o token do usuário do
  sistema "finflow-api" com expiração "Nunca".

## 6. Pendências e dívidas conhecidas

- **Respostas no WhatsApp (adiado pelo dono em 29/11/2026):** a Meta bloqueia respostas para +55 (erro
  130497) porque o portfólio não é reconhecido como brasileiro ("Localização principal" travada).
  Caminhos combinados para depois: verificação da empresa com o CNPJ do dono (Etapa 3 da Meta; depois
  definir localização Brasil e testar com "ajuda") e/ou notificações do próprio FinFlow no celular.
  A verificação exige site com domínio próprio (a Meta recusa vercel.app); opção: .com.br no
  Registro.br (R$ 40/ano) ligado ao finflow-web na Vercel.

- Editar um lançamento de série altera só aquele mês.
- Estorno no cartão existe na API, sem botão na tela.
- Assinatura recorrente no cartão ainda não existe.
- Limite de tentativas de login é por instância serverless (sem Redis).
- Login por senha desligado em produção (só Google); o código de senha continua no repositório.
- Descartados pelo dono por ora: janela de lançamento e tabela com colunas no computador,
  converter lançamento em transferência, e-mail de recuperação, verificação em duas etapas.

## 7. Roadmap

| Fase | Situação |
|---|---|
| 1. Análise (matriz Mobills, MVP, arquitetura, modelo de dados, navegação) | Concluída |
| 2. Design System e protótipos mobile | Concluída |
| 3. Fundação técnica e publicação | Concluída |
| 4. MVP | Concluída, incluindo login com Google |
| 5. App mobile (mesma API) | Não iniciada |
| Paridade com o Mobills | Em andamento: categorias, planejamento e relatórios prontos; faltam objetivos, tags e anexos, importar/exportar |

## 8. Como trabalhar no repositório

- Rodar localmente e testar: ver [README](../README.md). Publicação do zero: [deploy.md](deploy.md).
- Antes de commitar: `pnpm build && pnpm typecheck && pnpm test` (precisa do Postgres local).
- Commits pequenos, Conventional Commits em inglês; textos da UI em pt-BR.
- Push na `main` publica Web e API; migrations novas rodam pelo workflow **Database** do GitHub.
  Migration publicada é irreversível: corrija com outra.
- O papel `finflow_owner` local não cria bancos, então `prisma migrate dev` falha (shadow DB).
  Gere a migration com
  `prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script`
  e acrescente à mão as regras que o Prisma não expressa (RLS, CHECK).
- No ambiente de agente, o Postgres local para entre sessões: `pg_ctlcluster 16 main start`.
