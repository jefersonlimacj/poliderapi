BEGIN;

CREATE TABLE "CanalAtendimento" (
    "id" SERIAL NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "nome" VARCHAR(60) NOT NULL,
    "nomeChave" VARCHAR(60) NOT NULL,
    CONSTRAINT "CanalAtendimento_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CanalAtendimento_tenantId_fkey" FOREIGN KEY ("tenantId")
        REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "CanalAtendimento_tenantId_nomeChave_key"
    ON "CanalAtendimento"("tenantId", "nomeChave");

COMMIT;
