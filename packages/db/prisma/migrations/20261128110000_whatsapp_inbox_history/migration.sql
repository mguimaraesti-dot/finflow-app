-- AlterTable
ALTER TABLE "whatsapp_inbox" ADD COLUMN     "body" TEXT,
ADD COLUMN     "outcome" TEXT,
ADD COLUMN     "reply" TEXT,
ADD COLUMN     "transaction_id" UUID,
ADD COLUMN     "user_id" UUID;

-- CreateIndex
CREATE INDEX "whatsapp_inbox_user_id_received_at_idx" ON "whatsapp_inbox"("user_id", "received_at");


-- Histórico das mensagens para a pessoa conferir no app (o número de teste da Meta não
-- consegue responder para celulares do Brasil). Apaga junto com a pessoa.
ALTER TABLE whatsapp_inbox
  ADD CONSTRAINT whatsapp_inbox_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  ADD CONSTRAINT whatsapp_inbox_outcome CHECK (outcome IS NULL OR outcome IN ('entry', 'command', 'error', 'unlinked', 'unsupported'));
