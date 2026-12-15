BEGIN;

ALTER TABLE "Tenant" ADD COLUMN "exigeValidacaoAtendimento" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "EtiquetaAtendimento" ADD COLUMN "validadoEm" TIMESTAMP(3);

COMMIT;
