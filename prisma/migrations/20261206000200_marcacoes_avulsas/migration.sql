BEGIN;

ALTER TABLE "Marcacao" ADD COLUMN "pessoaId" INTEGER;

UPDATE "Marcacao" AS marcacao
SET "pessoaId" = etiqueta."pessoaId"
FROM "Etiqueta" AS etiqueta
WHERE etiqueta."tenantId" = marcacao."tenantId"
  AND etiqueta."id" = marcacao."etiquetaId";

ALTER TABLE "Marcacao"
    ALTER COLUMN "pessoaId" SET NOT NULL,
    ALTER COLUMN "etiquetaId" DROP NOT NULL,
    ALTER COLUMN "dataAtendimento" DROP NOT NULL,
    ADD CONSTRAINT "Marcacao_tenantId_pessoaId_fkey" FOREIGN KEY ("tenantId", "pessoaId")
        REFERENCES "Pessoa"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "Marcacao_tenantId_pessoaId_etiquetaId_fkey" FOREIGN KEY ("tenantId", "pessoaId", "etiquetaId")
        REFERENCES "Etiqueta"("tenantId", "pessoaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT "Marcacao_origem_atendimento_check" CHECK (
        ("etiquetaId" IS NULL) = ("dataAtendimento" IS NULL)
    );

CREATE INDEX "Marcacao_tenantId_pessoaId_idx" ON "Marcacao"("tenantId", "pessoaId");

COMMIT;
