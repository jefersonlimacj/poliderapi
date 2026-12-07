BEGIN;

-- CreateEnum
CREATE TYPE "SituacaoAtividadeEvento" AS ENUM ('FEITO', 'NAO_PARTICIPOU');

-- AlterTable
ALTER TABLE "Plano" ADD COLUMN     "exigeLideranca" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "permiteEventos" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "permiteLiderancas" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Pessoa" ADD COLUMN     "cep" VARCHAR(9),
ADD COLUMN     "cpf" VARCHAR(14),
ADD COLUMN     "liderancaId" INTEGER,
ADD COLUMN     "logradouro" VARCHAR(255),
ADD COLUMN     "numeroEndereco" VARCHAR(30),
ADD COLUMN     "numeroSus" VARCHAR(15),
ADD COLUMN     "rg" VARCHAR(30),
ADD COLUMN     "telefoneSecundario" VARCHAR(30),
ADD COLUMN     "tituloEleitor" VARCHAR(12);

-- AlterTable
ALTER TABLE "Evento" ADD COLUMN     "permiteMultiplasAtividades" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Etiqueta" ADD COLUMN     "protocolo" VARCHAR(24);

-- AlterTable
ALTER TABLE "EtiquetaParticipacao" ALTER COLUMN "status" SET DEFAULT 'INSCRITO';

-- CreateTable
CREATE TABLE "Lideranca" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "telefone" VARCHAR(30),
    "telefoneSecundario" VARCHAR(30),
    "email" VARCHAR(255),
    "bairro" VARCHAR(100),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lideranca_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FlagPessoa" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "nome" VARCHAR(100) NOT NULL,
    "cor" VARCHAR(7) NOT NULL,

    CONSTRAINT "FlagPessoa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VinculoFlagPessoa" (
    "tenantId" INTEGER NOT NULL,
    "pessoaId" INTEGER NOT NULL,
    "flagId" INTEGER NOT NULL,

    CONSTRAINT "VinculoFlagPessoa_pkey" PRIMARY KEY ("tenantId","pessoaId","flagId")
);

-- CreateTable
CREATE TABLE "SequenciaProtocolo" (
    "tenantId" INTEGER NOT NULL,
    "ano" INTEGER NOT NULL,
    "ultimoNumero" INTEGER NOT NULL,

    CONSTRAINT "SequenciaProtocolo_pkey" PRIMARY KEY ("tenantId","ano")
);

-- CreateTable
CREATE TABLE "AtividadeEvento" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "eventoId" INTEGER NOT NULL,
    "nome" VARCHAR(180) NOT NULL,

    CONSTRAINT "AtividadeEvento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ParticipacaoAtividadeEvento" (
    "tenantId" INTEGER NOT NULL,
    "eventoId" INTEGER NOT NULL,
    "participacaoId" INTEGER NOT NULL,
    "atividadeId" INTEGER NOT NULL,
    "situacao" "SituacaoAtividadeEvento",

    CONSTRAINT "ParticipacaoAtividadeEvento_pkey" PRIMARY KEY ("tenantId","eventoId","participacaoId","atividadeId")
);

-- CreateTable
CREATE TABLE "AnotacaoPrivadaEtiqueta" (
    "tenantId" INTEGER NOT NULL,
    "etiquetaId" INTEGER NOT NULL,
    "usuarioAutorId" INTEGER NOT NULL,
    "texto" VARCHAR(2000) NOT NULL,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AnotacaoPrivadaEtiqueta_pkey" PRIMARY KEY ("tenantId","etiquetaId","usuarioAutorId")
);

-- Preenche protocolos antigos pela ordem de cria??o no hor?rio de neg?cio.
WITH numeradas AS (
    SELECT "id", EXTRACT(YEAR FROM ("criadoEm" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Bahia'))::integer AS ano,
           ROW_NUMBER() OVER (
               PARTITION BY "tenantId", EXTRACT(YEAR FROM ("criadoEm" AT TIME ZONE 'UTC' AT TIME ZONE 'America/Bahia'))
               ORDER BY "criadoEm", "id"
           ) AS numero
    FROM "Etiqueta"
)
UPDATE "Etiqueta" AS etiqueta
SET "protocolo" = numeradas.ano || '-' ||
    LPAD(numeradas.numero::text, GREATEST(6, LENGTH(numeradas.numero::text)), '0')
FROM numeradas
WHERE etiqueta."id" = numeradas."id";

INSERT INTO "SequenciaProtocolo" ("tenantId", "ano", "ultimoNumero")
SELECT "tenantId", SPLIT_PART("protocolo", '-', 1)::integer,
       MAX(SPLIT_PART("protocolo", '-', 2)::integer)
FROM "Etiqueta"
GROUP BY 1, 2;

ALTER TABLE "Etiqueta" ALTER COLUMN "protocolo" SET NOT NULL;

-- CreateIndex
CREATE INDEX "Lideranca_tenantId_nome_idx" ON "Lideranca"("tenantId", "nome");

-- CreateIndex
CREATE UNIQUE INDEX "Lideranca_tenantId_id_key" ON "Lideranca"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "FlagPessoa_tenantId_id_key" ON "FlagPessoa"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "FlagPessoa_tenantId_nome_key" ON "FlagPessoa"("tenantId", "nome");

-- CreateIndex
CREATE INDEX "VinculoFlagPessoa_tenantId_flagId_idx" ON "VinculoFlagPessoa"("tenantId", "flagId");

-- CreateIndex
CREATE UNIQUE INDEX "AtividadeEvento_tenantId_eventoId_id_key" ON "AtividadeEvento"("tenantId", "eventoId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "AtividadeEvento_tenantId_eventoId_nome_key" ON "AtividadeEvento"("tenantId", "eventoId", "nome");

-- CreateIndex
CREATE INDEX "ParticipacaoAtividadeEvento_tenantId_eventoId_atividadeId_idx" ON "ParticipacaoAtividadeEvento"("tenantId", "eventoId", "atividadeId");

-- CreateIndex
CREATE INDEX "AnotacaoPrivadaEtiqueta_tenantId_usuarioAutorId_idx" ON "AnotacaoPrivadaEtiqueta"("tenantId", "usuarioAutorId");

-- CreateIndex
CREATE INDEX "Pessoa_tenantId_liderancaId_idx" ON "Pessoa"("tenantId", "liderancaId");

-- CreateIndex
CREATE UNIQUE INDEX "Etiqueta_tenantId_protocolo_key" ON "Etiqueta"("tenantId", "protocolo");

-- CreateIndex
CREATE UNIQUE INDEX "EtiquetaParticipacao_tenantId_eventoId_id_key" ON "EtiquetaParticipacao"("tenantId", "eventoId", "id");

-- AddForeignKey
ALTER TABLE "Pessoa" ADD CONSTRAINT "Pessoa_tenantId_liderancaId_fkey" FOREIGN KEY ("tenantId", "liderancaId") REFERENCES "Lideranca"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lideranca" ADD CONSTRAINT "Lideranca_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FlagPessoa" ADD CONSTRAINT "FlagPessoa_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VinculoFlagPessoa" ADD CONSTRAINT "VinculoFlagPessoa_tenantId_pessoaId_fkey" FOREIGN KEY ("tenantId", "pessoaId") REFERENCES "Pessoa"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VinculoFlagPessoa" ADD CONSTRAINT "VinculoFlagPessoa_tenantId_flagId_fkey" FOREIGN KEY ("tenantId", "flagId") REFERENCES "FlagPessoa"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SequenciaProtocolo" ADD CONSTRAINT "SequenciaProtocolo_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AtividadeEvento" ADD CONSTRAINT "AtividadeEvento_tenantId_eventoId_fkey" FOREIGN KEY ("tenantId", "eventoId") REFERENCES "Evento"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParticipacaoAtividadeEvento" ADD CONSTRAINT "ParticipacaoAtividadeEvento_tenantId_eventoId_participacao_fkey" FOREIGN KEY ("tenantId", "eventoId", "participacaoId") REFERENCES "EtiquetaParticipacao"("tenantId", "eventoId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParticipacaoAtividadeEvento" ADD CONSTRAINT "ParticipacaoAtividadeEvento_tenantId_eventoId_atividadeId_fkey" FOREIGN KEY ("tenantId", "eventoId", "atividadeId") REFERENCES "AtividadeEvento"("tenantId", "eventoId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnotacaoPrivadaEtiqueta" ADD CONSTRAINT "AnotacaoPrivadaEtiqueta_tenantId_etiquetaId_fkey" FOREIGN KEY ("tenantId", "etiquetaId") REFERENCES "Etiqueta"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AnotacaoPrivadaEtiqueta" ADD CONSTRAINT "AnotacaoPrivadaEtiqueta_tenantId_usuarioAutorId_fkey" FOREIGN KEY ("tenantId", "usuarioAutorId") REFERENCES "UsuarioTenant"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
