-- AlterEnum
ALTER TYPE "transaction_source" ADD VALUE 'whatsapp';

-- CreateTable
CREATE TABLE "whatsapp_links" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "phone" TEXT NOT NULL,
    "workspace_id" UUID NOT NULL,
    "account_id" UUID,
    "last_transaction_id" UUID,
    "last_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_codes" (
    "code" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "workspace_id" UUID NOT NULL,
    "account_id" UUID,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_codes_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "whatsapp_inbox" (
    "message_id" TEXT NOT NULL,
    "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_inbox_pkey" PRIMARY KEY ("message_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_links_user_id_key" ON "whatsapp_links"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_links_phone_key" ON "whatsapp_links"("phone");

-- CreateIndex
CREATE INDEX "whatsapp_links_workspace_id_idx" ON "whatsapp_links"("workspace_id");

-- CreateIndex
CREATE INDEX "whatsapp_codes_user_id_idx" ON "whatsapp_codes"("user_id");

-- CreateIndex
CREATE INDEX "whatsapp_codes_workspace_id_idx" ON "whatsapp_codes"("workspace_id");

-- AddForeignKey
ALTER TABLE "whatsapp_links" ADD CONSTRAINT "whatsapp_links_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_links" ADD CONSTRAINT "whatsapp_links_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_codes" ADD CONSTRAINT "whatsapp_codes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_codes" ADD CONSTRAINT "whatsapp_codes_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;



-- ---------- Regras que o Prisma não expressa ----------

-- Números só com dígitos, no formato internacional sem "+" (ex.: 5511999998888).
ALTER TABLE whatsapp_links ADD CONSTRAINT whatsapp_links_phone_digits CHECK (phone ~ '^[0-9]{8,15}$');
ALTER TABLE whatsapp_codes ADD CONSTRAINT whatsapp_codes_code_digits CHECK (code ~ '^[0-9]{6}$');

-- O webhook chega sem usuário logado e precisa achar o dono do número: são tabelas da
-- aplicação (mesmo padrão de users/sessions/user_identities). Os lançamentos em si são
-- gravados dentro de asUser(dono), então o RLS dos espaços continua valendo.
ALTER TABLE whatsapp_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_inbox ENABLE ROW LEVEL SECURITY;
CREATE POLICY whatsapp_links_app_all ON whatsapp_links FOR ALL TO finflow_app USING (true) WITH CHECK (true);
CREATE POLICY whatsapp_codes_app_all ON whatsapp_codes FOR ALL TO finflow_app USING (true) WITH CHECK (true);
CREATE POLICY whatsapp_inbox_app_all ON whatsapp_inbox FOR ALL TO finflow_app USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON whatsapp_links, whatsapp_codes, whatsapp_inbox TO finflow_app;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON whatsapp_links, whatsapp_codes, whatsapp_inbox FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON whatsapp_links, whatsapp_codes, whatsapp_inbox FROM authenticated;
  END IF;
END
$$;
