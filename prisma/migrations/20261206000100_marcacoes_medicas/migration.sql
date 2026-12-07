BEGIN;

CREATE TYPE "StatusMarcacao" AS ENUM ('PENDENTE', 'CONCLUIDA', 'CANCELADA');

CREATE TABLE "EspecialidadeMarcacao" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "nome" VARCHAR(120) NOT NULL,
    "nomeChave" VARCHAR(120) NOT NULL,
    CONSTRAINT "EspecialidadeMarcacao_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "EspecialidadeMarcacao_tenantId_fkey" FOREIGN KEY ("tenantId")
        REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "Medico" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "crmBa" VARCHAR(12) NOT NULL,
    CONSTRAINT "Medico_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Medico_tenantId_fkey" FOREIGN KEY ("tenantId")
        REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "EspecialidadeMarcacao_tenantId_id_key" ON "EspecialidadeMarcacao"("tenantId", "id");
CREATE UNIQUE INDEX "EspecialidadeMarcacao_tenantId_nomeChave_key" ON "EspecialidadeMarcacao"("tenantId", "nomeChave");
CREATE UNIQUE INDEX "Medico_tenantId_id_key" ON "Medico"("tenantId", "id");
CREATE UNIQUE INDEX "Medico_tenantId_crmBa_key" ON "Medico"("tenantId", "crmBa");

CREATE TABLE "Marcacao" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "etiquetaId" INTEGER NOT NULL,
    "especialidadeId" INTEGER NOT NULL,
    "tipoExame" VARCHAR(180) NOT NULL,
    "dataAtendimento" DATE NOT NULL,
    "retorno" BOOLEAN NOT NULL DEFAULT false,
    "dataConsulta" DATE,
    "medicoId" INTEGER,
    "observacao" VARCHAR(2000),
    "status" "StatusMarcacao" NOT NULL DEFAULT 'PENDENTE',
    "criadoPorId" INTEGER NOT NULL,
    "encerradoPorId" INTEGER,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "encerradoEm" TIMESTAMP(3),

    CONSTRAINT "Marcacao_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Marcacao_tenantId_etiquetaId_fkey" FOREIGN KEY ("tenantId", "etiquetaId")
        REFERENCES "EtiquetaAtendimento"("tenantId", "etiquetaId") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Marcacao_tenantId_especialidadeId_fkey" FOREIGN KEY ("tenantId", "especialidadeId")
        REFERENCES "EspecialidadeMarcacao"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Marcacao_tenantId_medicoId_fkey" FOREIGN KEY ("tenantId", "medicoId")
        REFERENCES "Medico"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Marcacao_tenantId_criadoPorId_fkey" FOREIGN KEY ("tenantId", "criadoPorId")
        REFERENCES "UsuarioTenant"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Marcacao_tenantId_encerradoPorId_fkey" FOREIGN KEY ("tenantId", "encerradoPorId")
        REFERENCES "UsuarioTenant"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Marcacao_retorno_consulta_check" CHECK (
        ("retorno" AND "dataConsulta" IS NOT NULL AND "medicoId" IS NOT NULL)
        OR (NOT "retorno" AND "dataConsulta" IS NULL AND "medicoId" IS NULL)
    ),
    CONSTRAINT "Marcacao_encerramento_check" CHECK (
        ("status" = 'PENDENTE' AND "encerradoEm" IS NULL AND "encerradoPorId" IS NULL)
        OR ("status" <> 'PENDENTE' AND "encerradoEm" IS NOT NULL AND "encerradoPorId" IS NOT NULL)
    )
);

CREATE INDEX "Marcacao_tenantId_id_idx" ON "Marcacao"("tenantId", "id");
CREATE INDEX "Marcacao_tenantId_status_id_idx" ON "Marcacao"("tenantId", "status", "id");
CREATE INDEX "Marcacao_tenantId_especialidadeId_status_id_idx" ON "Marcacao"("tenantId", "especialidadeId", "status", "id");
CREATE INDEX "Marcacao_tenantId_etiquetaId_idx" ON "Marcacao"("tenantId", "etiquetaId");

COMMIT;
