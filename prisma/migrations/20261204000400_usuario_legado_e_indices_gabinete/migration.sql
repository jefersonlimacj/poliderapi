BEGIN;

-- Mantem o modelo legado disponivel tambem em bancos criados pelas migracoes.
CREATE TABLE IF NOT EXISTS "Usuario" (
    "id" SERIAL NOT NULL,
    "nome" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "Usuario_email_key" ON "Usuario"("email");

CREATE INDEX "EtiquetaAtendimento_tenantId_entradaEm_etiquetaId_idx"
    ON "EtiquetaAtendimento"("tenantId", "entradaEm", "etiquetaId");
CREATE INDEX "HistoricoEtiqueta_tenantId_criadoEm_id_idx"
    ON "HistoricoEtiqueta"("tenantId", "criadoEm", "id");

COMMIT;
