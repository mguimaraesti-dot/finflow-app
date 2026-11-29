-- CreateTable
CREATE TABLE "budgets" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "workspace_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "month" DATE NOT NULL,
    "amount_cents" BIGINT NOT NULL,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "budgets_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "budgets_workspace_id_month_category_id_key" ON "budgets"("workspace_id", "month", "category_id");

-- AddForeignKey
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_category_fkey" FOREIGN KEY ("workspace_id", "category_id") REFERENCES "categories"("workspace_id", "id") ON DELETE CASCADE ON UPDATE NO ACTION;


-- Regras que o Prisma não expressa
ALTER TABLE budgets ADD CONSTRAINT budgets_amount CHECK (amount_cents > 0);
ALTER TABLE budgets ADD CONSTRAINT budgets_month_first_day CHECK (EXTRACT(DAY FROM month) = 1);

-- Isolamento por espaço (mesmo padrão das demais tabelas)
ALTER TABLE budgets ENABLE ROW LEVEL SECURITY;
CREATE POLICY budgets_select ON budgets FOR SELECT TO finflow_app USING (app.is_member(workspace_id));
CREATE POLICY budgets_insert ON budgets FOR INSERT TO finflow_app WITH CHECK (app.can_write(workspace_id));
CREATE POLICY budgets_update ON budgets FOR UPDATE TO finflow_app USING (app.can_write(workspace_id)) WITH CHECK (app.can_write(workspace_id));
CREATE POLICY budgets_delete ON budgets FOR DELETE TO finflow_app USING (app.can_write(workspace_id));
GRANT SELECT, INSERT, UPDATE, DELETE ON budgets TO finflow_app;
