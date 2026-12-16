-- CreateEnum
CREATE TYPE "SexoPessoa" AS ENUM ('MASCULINO', 'FEMININO', 'NAO_INFORMADO');

-- AlterTable
ALTER TABLE "Pessoa" ADD COLUMN     "sexo" "SexoPessoa" NOT NULL DEFAULT 'NAO_INFORMADO';

-- CreateTable
CREATE TABLE "FotoPessoa" (
    "pessoaId" INTEGER NOT NULL,
    "dados" BYTEA NOT NULL,

    CONSTRAINT "FotoPessoa_pkey" PRIMARY KEY ("pessoaId")
);

-- CreateTable
CREATE TABLE "FotoUsuarioTenant" (
    "usuarioId" INTEGER NOT NULL,
    "dados" BYTEA NOT NULL,

    CONSTRAINT "FotoUsuarioTenant_pkey" PRIMARY KEY ("usuarioId")
);

-- CreateTable
CREATE TABLE "LogoGabinete" (
    "tenantId" INTEGER NOT NULL,
    "dados" BYTEA NOT NULL,

    CONSTRAINT "LogoGabinete_pkey" PRIMARY KEY ("tenantId")
);

-- AddForeignKey
ALTER TABLE "FotoPessoa" ADD CONSTRAINT "FotoPessoa_pessoaId_fkey" FOREIGN KEY ("pessoaId") REFERENCES "Pessoa"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FotoUsuarioTenant" ADD CONSTRAINT "FotoUsuarioTenant_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "UsuarioTenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogoGabinete" ADD CONSTRAINT "LogoGabinete_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
