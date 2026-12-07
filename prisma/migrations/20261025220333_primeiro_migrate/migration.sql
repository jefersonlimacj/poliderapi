-- CreateEnum
CREATE TYPE "PapelPlataforma" AS ENUM ('OWNER', 'SELLER');

-- CreateEnum
CREATE TYPE "StatusTenant" AS ENUM ('EM_IMPLANTACAO', 'ATIVO', 'SUSPENSO', 'ENCERRADO');

-- CreateEnum
CREATE TYPE "StatusLicenca" AS ENUM ('PENDENTE', 'EM_TESTE', 'ATIVA', 'BLOQUEADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "PapelUsuarioTenant" AS ENUM ('LIDER', 'COORDENADOR', 'ASSESSOR');

-- CreateEnum
CREATE TYPE "TipoEtiqueta" AS ENUM ('ATENDIMENTO', 'SOLICITACAO', 'AGENDAMENTO', 'PARTICIPACAO');

-- CreateEnum
CREATE TYPE "OrigemRegistroEtiqueta" AS ENUM ('EQUIPE', 'PESSOA', 'SISTEMA');

-- CreateEnum
CREATE TYPE "StatusAtendimento" AS ENUM ('RECEBIDO', 'EM_ATENDIMENTO', 'ATENDIDO', 'NAO_ATENDIDO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "StatusSolicitacao" AS ENUM ('RECEBIDA', 'EM_ANALISE', 'AGUARDANDO_RESPOSTA', 'SOLUCIONADA', 'SEM_SOLUCAO', 'CANCELADA');

-- CreateEnum
CREATE TYPE "StatusAgendamento" AS ENUM ('SOLICITADO', 'AGENDADO', 'CONFIRMADO', 'REALIZADO', 'NAO_COMPARECEU', 'CANCELADO');

-- CreateEnum
CREATE TYPE "StatusEvento" AS ENUM ('PLANEJADO', 'CONFIRMADO', 'REALIZADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "StatusParticipacao" AS ENUM ('CONVIDADO', 'CONFIRMADO', 'RECUSADO', 'PRESENTE', 'AUSENTE', 'CANCELADO');

-- CreateEnum
CREATE TYPE "OrigemConfirmacao" AS ENUM ('PESSOA', 'EQUIPE');

-- CreateEnum
CREATE TYPE "TipoMovimentacaoEtiqueta" AS ENUM ('CRIACAO', 'ALTERACAO_STATUS', 'ALTERACAO_DADOS', 'ATRIBUICAO', 'OBSERVACAO', 'REAGENDAMENTO', 'CANCELAMENTO');

-- CreateEnum
CREATE TYPE "OrigemMovimentacaoEtiqueta" AS ENUM ('EQUIPE', 'PESSOA', 'SISTEMA');

-- CreateTable
CREATE TABLE "UsuarioPlataforma" (
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "senhaHash" VARCHAR(255) NOT NULL,
    "papel" "PapelPlataforma" NOT NULL DEFAULT 'SELLER',
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoPorId" INTEGER,
    "ultimoLoginEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UsuarioPlataforma_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Plano" (
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(100) NOT NULL,
    "codigo" VARCHAR(50) NOT NULL,
    "descricao" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "limiteUsuarios" INTEGER NOT NULL,
    "limitePessoas" INTEGER,
    "limiteAtendimentosMensais" INTEGER,
    "limiteArmazenamentoMB" INTEGER NOT NULL,
    "permiteUploads" BOOLEAN NOT NULL DEFAULT false,
    "permiteRelatorios" BOOLEAN NOT NULL DEFAULT false,
    "permiteAgenda" BOOLEAN NOT NULL DEFAULT false,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Plano_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tenant" (
    "id" SERIAL NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "emailContato" VARCHAR(255),
    "telefoneContato" VARCHAR(30),
    "status" "StatusTenant" NOT NULL DEFAULT 'EM_IMPLANTACAO',
    "planoId" INTEGER NOT NULL,
    "criadoPorId" INTEGER,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LicencaTenant" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "status" "StatusLicenca" NOT NULL DEFAULT 'PENDENTE',
    "inicioEm" TIMESTAMP(3),
    "expiraEm" TIMESTAMP(3),
    "bloqueadaEm" TIMESTAMP(3),
    "motivoBloqueio" VARCHAR(255),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LicencaTenant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UsuarioTenant" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "telefone" VARCHAR(30),
    "senhaHash" VARCHAR(255) NOT NULL,
    "papel" "PapelUsuarioTenant" NOT NULL DEFAULT 'ASSESSOR',
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "ultimoLoginEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UsuarioTenant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pessoa" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "telefone" VARCHAR(30),
    "email" VARCHAR(255),
    "dataNascimento" DATE,
    "municipio" VARCHAR(100),
    "bairro" VARCHAR(100),
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Pessoa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AcessoPessoa" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "pessoaId" INTEGER NOT NULL,
    "login" VARCHAR(255) NOT NULL,
    "senhaHash" VARCHAR(255) NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT false,
    "verificadoEm" TIMESTAMP(3),
    "ultimoLoginEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AcessoPessoa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Evento" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "titulo" VARCHAR(180) NOT NULL,
    "descricao" TEXT,
    "local" VARCHAR(255),
    "inicioEm" TIMESTAMP(3) NOT NULL,
    "fimEm" TIMESTAMP(3),
    "status" "StatusEvento" NOT NULL DEFAULT 'PLANEJADO',
    "criadoPorId" INTEGER,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Evento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Etiqueta" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "pessoaId" INTEGER NOT NULL,
    "tipo" "TipoEtiqueta" NOT NULL,
    "origemRegistro" "OrigemRegistroEtiqueta" NOT NULL DEFAULT 'EQUIPE',
    "titulo" VARCHAR(180) NOT NULL,
    "descricao" TEXT,
    "criadoPorId" INTEGER,
    "responsavelId" INTEGER,
    "etiquetaOrigemId" INTEGER,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Etiqueta_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EtiquetaAtendimento" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "etiquetaId" INTEGER NOT NULL,
    "status" "StatusAtendimento" NOT NULL DEFAULT 'RECEBIDO',
    "entradaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "iniciadoEm" TIMESTAMP(3),
    "atendidoEm" TIMESTAMP(3),
    "canal" VARCHAR(60),
    "resultado" TEXT,

    CONSTRAINT "EtiquetaAtendimento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EtiquetaSolicitacao" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "etiquetaId" INTEGER NOT NULL,
    "status" "StatusSolicitacao" NOT NULL DEFAULT 'RECEBIDA',
    "recebidaEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "prazoEm" TIMESTAMP(3),
    "respondidaEm" TIMESTAMP(3),
    "finalizadaEm" TIMESTAMP(3),
    "encaminhamento" TEXT,
    "resposta" TEXT,
    "resultadoFinal" TEXT,

    CONSTRAINT "EtiquetaSolicitacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EtiquetaAgendamento" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "etiquetaId" INTEGER NOT NULL,
    "status" "StatusAgendamento" NOT NULL DEFAULT 'SOLICITADO',
    "inicioEm" TIMESTAMP(3),
    "fimEm" TIMESTAMP(3),
    "local" VARCHAR(255),
    "confirmadoEm" TIMESTAMP(3),
    "realizadoEm" TIMESTAMP(3),
    "observacoes" TEXT,

    CONSTRAINT "EtiquetaAgendamento_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EtiquetaParticipacao" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "pessoaId" INTEGER NOT NULL,
    "etiquetaId" INTEGER NOT NULL,
    "eventoId" INTEGER NOT NULL,
    "status" "StatusParticipacao" NOT NULL DEFAULT 'CONVIDADO',
    "confirmadoEm" TIMESTAMP(3),
    "confirmadoPor" "OrigemConfirmacao",
    "presencaRegistradaEm" TIMESTAMP(3),
    "observacoes" TEXT,

    CONSTRAINT "EtiquetaParticipacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HistoricoEtiqueta" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "etiquetaId" INTEGER NOT NULL,
    "movimentacao" "TipoMovimentacaoEtiqueta" NOT NULL,
    "origem" "OrigemMovimentacaoEtiqueta" NOT NULL,
    "statusAnterior" VARCHAR(50),
    "statusNovo" VARCHAR(50),
    "observacao" TEXT,
    "usuarioAutorId" INTEGER,
    "pessoaAutoraId" INTEGER,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HistoricoEtiqueta_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UsuarioPlataforma_email_key" ON "UsuarioPlataforma"("email");

-- CreateIndex
CREATE INDEX "UsuarioPlataforma_papel_ativo_idx" ON "UsuarioPlataforma"("papel", "ativo");

-- CreateIndex
CREATE INDEX "UsuarioPlataforma_criadoPorId_idx" ON "UsuarioPlataforma"("criadoPorId");

-- CreateIndex
CREATE UNIQUE INDEX "Plano_codigo_key" ON "Plano"("codigo");

-- CreateIndex
CREATE INDEX "Plano_ativo_idx" ON "Plano"("ativo");

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_slug_key" ON "Tenant"("slug");

-- CreateIndex
CREATE INDEX "Tenant_planoId_idx" ON "Tenant"("planoId");

-- CreateIndex
CREATE INDEX "Tenant_status_idx" ON "Tenant"("status");

-- CreateIndex
CREATE INDEX "Tenant_criadoPorId_idx" ON "Tenant"("criadoPorId");

-- CreateIndex
CREATE UNIQUE INDEX "LicencaTenant_tenantId_key" ON "LicencaTenant"("tenantId");

-- CreateIndex
CREATE INDEX "LicencaTenant_status_expiraEm_idx" ON "LicencaTenant"("status", "expiraEm");

-- CreateIndex
CREATE INDEX "UsuarioTenant_tenantId_papel_ativo_idx" ON "UsuarioTenant"("tenantId", "papel", "ativo");

-- CreateIndex
CREATE UNIQUE INDEX "UsuarioTenant_tenantId_id_key" ON "UsuarioTenant"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "UsuarioTenant_tenantId_email_key" ON "UsuarioTenant"("tenantId", "email");

-- CreateIndex
CREATE INDEX "Pessoa_tenantId_nome_idx" ON "Pessoa"("tenantId", "nome");

-- CreateIndex
CREATE INDEX "Pessoa_tenantId_municipio_bairro_idx" ON "Pessoa"("tenantId", "municipio", "bairro");

-- CreateIndex
CREATE UNIQUE INDEX "Pessoa_tenantId_id_key" ON "Pessoa"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "AcessoPessoa_tenantId_pessoaId_key" ON "AcessoPessoa"("tenantId", "pessoaId");

-- CreateIndex
CREATE UNIQUE INDEX "AcessoPessoa_tenantId_login_key" ON "AcessoPessoa"("tenantId", "login");

-- CreateIndex
CREATE INDEX "Evento_tenantId_inicioEm_idx" ON "Evento"("tenantId", "inicioEm");

-- CreateIndex
CREATE INDEX "Evento_tenantId_status_idx" ON "Evento"("tenantId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Evento_tenantId_id_key" ON "Evento"("tenantId", "id");

-- CreateIndex
CREATE INDEX "Etiqueta_tenantId_pessoaId_criadoEm_idx" ON "Etiqueta"("tenantId", "pessoaId", "criadoEm");

-- CreateIndex
CREATE INDEX "Etiqueta_tenantId_tipo_criadoEm_idx" ON "Etiqueta"("tenantId", "tipo", "criadoEm");

-- CreateIndex
CREATE INDEX "Etiqueta_tenantId_responsavelId_idx" ON "Etiqueta"("tenantId", "responsavelId");

-- CreateIndex
CREATE INDEX "Etiqueta_tenantId_pessoaId_etiquetaOrigemId_idx" ON "Etiqueta"("tenantId", "pessoaId", "etiquetaOrigemId");

-- CreateIndex
CREATE UNIQUE INDEX "Etiqueta_tenantId_id_key" ON "Etiqueta"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "Etiqueta_tenantId_pessoaId_id_key" ON "Etiqueta"("tenantId", "pessoaId", "id");

-- CreateIndex
CREATE INDEX "EtiquetaAtendimento_tenantId_status_entradaEm_idx" ON "EtiquetaAtendimento"("tenantId", "status", "entradaEm");

-- CreateIndex
CREATE UNIQUE INDEX "EtiquetaAtendimento_tenantId_etiquetaId_key" ON "EtiquetaAtendimento"("tenantId", "etiquetaId");

-- CreateIndex
CREATE INDEX "EtiquetaSolicitacao_tenantId_status_recebidaEm_idx" ON "EtiquetaSolicitacao"("tenantId", "status", "recebidaEm");

-- CreateIndex
CREATE INDEX "EtiquetaSolicitacao_tenantId_prazoEm_idx" ON "EtiquetaSolicitacao"("tenantId", "prazoEm");

-- CreateIndex
CREATE UNIQUE INDEX "EtiquetaSolicitacao_tenantId_etiquetaId_key" ON "EtiquetaSolicitacao"("tenantId", "etiquetaId");

-- CreateIndex
CREATE INDEX "EtiquetaAgendamento_tenantId_status_inicioEm_idx" ON "EtiquetaAgendamento"("tenantId", "status", "inicioEm");

-- CreateIndex
CREATE UNIQUE INDEX "EtiquetaAgendamento_tenantId_etiquetaId_key" ON "EtiquetaAgendamento"("tenantId", "etiquetaId");

-- CreateIndex
CREATE INDEX "EtiquetaParticipacao_tenantId_status_eventoId_idx" ON "EtiquetaParticipacao"("tenantId", "status", "eventoId");

-- CreateIndex
CREATE UNIQUE INDEX "EtiquetaParticipacao_tenantId_etiquetaId_key" ON "EtiquetaParticipacao"("tenantId", "etiquetaId");

-- CreateIndex
CREATE UNIQUE INDEX "EtiquetaParticipacao_tenantId_pessoaId_etiquetaId_key" ON "EtiquetaParticipacao"("tenantId", "pessoaId", "etiquetaId");

-- CreateIndex
CREATE UNIQUE INDEX "EtiquetaParticipacao_tenantId_eventoId_pessoaId_key" ON "EtiquetaParticipacao"("tenantId", "eventoId", "pessoaId");

-- CreateIndex
CREATE INDEX "HistoricoEtiqueta_tenantId_etiquetaId_criadoEm_idx" ON "HistoricoEtiqueta"("tenantId", "etiquetaId", "criadoEm");

-- CreateIndex
CREATE INDEX "HistoricoEtiqueta_tenantId_movimentacao_criadoEm_idx" ON "HistoricoEtiqueta"("tenantId", "movimentacao", "criadoEm");

-- AddForeignKey
ALTER TABLE "UsuarioPlataforma" ADD CONSTRAINT "UsuarioPlataforma_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "UsuarioPlataforma"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tenant" ADD CONSTRAINT "Tenant_planoId_fkey" FOREIGN KEY ("planoId") REFERENCES "Plano"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Tenant" ADD CONSTRAINT "Tenant_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "UsuarioPlataforma"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LicencaTenant" ADD CONSTRAINT "LicencaTenant_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UsuarioTenant" ADD CONSTRAINT "UsuarioTenant_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pessoa" ADD CONSTRAINT "Pessoa_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AcessoPessoa" ADD CONSTRAINT "AcessoPessoa_tenantId_pessoaId_fkey" FOREIGN KEY ("tenantId", "pessoaId") REFERENCES "Pessoa"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evento" ADD CONSTRAINT "Evento_tenantId_criadoPorId_fkey" FOREIGN KEY ("tenantId", "criadoPorId") REFERENCES "UsuarioTenant"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Evento" ADD CONSTRAINT "Evento_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Etiqueta" ADD CONSTRAINT "Etiqueta_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Etiqueta" ADD CONSTRAINT "Etiqueta_tenantId_pessoaId_fkey" FOREIGN KEY ("tenantId", "pessoaId") REFERENCES "Pessoa"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Etiqueta" ADD CONSTRAINT "Etiqueta_tenantId_criadoPorId_fkey" FOREIGN KEY ("tenantId", "criadoPorId") REFERENCES "UsuarioTenant"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Etiqueta" ADD CONSTRAINT "Etiqueta_tenantId_responsavelId_fkey" FOREIGN KEY ("tenantId", "responsavelId") REFERENCES "UsuarioTenant"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Etiqueta" ADD CONSTRAINT "Etiqueta_tenantId_pessoaId_etiquetaOrigemId_fkey" FOREIGN KEY ("tenantId", "pessoaId", "etiquetaOrigemId") REFERENCES "Etiqueta"("tenantId", "pessoaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EtiquetaAtendimento" ADD CONSTRAINT "EtiquetaAtendimento_tenantId_etiquetaId_fkey" FOREIGN KEY ("tenantId", "etiquetaId") REFERENCES "Etiqueta"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EtiquetaSolicitacao" ADD CONSTRAINT "EtiquetaSolicitacao_tenantId_etiquetaId_fkey" FOREIGN KEY ("tenantId", "etiquetaId") REFERENCES "Etiqueta"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EtiquetaAgendamento" ADD CONSTRAINT "EtiquetaAgendamento_tenantId_etiquetaId_fkey" FOREIGN KEY ("tenantId", "etiquetaId") REFERENCES "Etiqueta"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EtiquetaParticipacao" ADD CONSTRAINT "EtiquetaParticipacao_tenantId_pessoaId_etiquetaId_fkey" FOREIGN KEY ("tenantId", "pessoaId", "etiquetaId") REFERENCES "Etiqueta"("tenantId", "pessoaId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EtiquetaParticipacao" ADD CONSTRAINT "EtiquetaParticipacao_tenantId_eventoId_fkey" FOREIGN KEY ("tenantId", "eventoId") REFERENCES "Evento"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistoricoEtiqueta" ADD CONSTRAINT "HistoricoEtiqueta_tenantId_etiquetaId_fkey" FOREIGN KEY ("tenantId", "etiquetaId") REFERENCES "Etiqueta"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistoricoEtiqueta" ADD CONSTRAINT "HistoricoEtiqueta_tenantId_usuarioAutorId_fkey" FOREIGN KEY ("tenantId", "usuarioAutorId") REFERENCES "UsuarioTenant"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistoricoEtiqueta" ADD CONSTRAINT "HistoricoEtiqueta_tenantId_pessoaAutoraId_fkey" FOREIGN KEY ("tenantId", "pessoaAutoraId") REFERENCES "Pessoa"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
