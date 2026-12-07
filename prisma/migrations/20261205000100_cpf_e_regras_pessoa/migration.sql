BEGIN;

ALTER TABLE "Tenant" ADD COLUMN "camposObrigatoriosPessoa" JSONB;
ALTER TABLE "Pessoa"
    ALTER COLUMN nome SET DEFAULT '',
    ADD COLUMN "cpfNormalizado" VARCHAR(11);

WITH validos AS (
    SELECT id, "tenantId", regexp_replace(cpf, '[.[:space:]-]', '', 'g') AS numero
    FROM "Pessoa"
    WHERE regexp_replace(cpf, '[.[:space:]-]', '', 'g') ~ '^[0-9]{11}$'
), contagem AS (
    SELECT id, numero, COUNT(*) OVER (PARTITION BY "tenantId", numero) AS quantidade
    FROM validos
)
UPDATE "Pessoa" AS pessoa
SET "cpfNormalizado" = contagem.numero
FROM contagem
WHERE pessoa.id = contagem.id AND contagem.quantidade = 1;

CREATE UNIQUE INDEX "Pessoa_tenantId_cpfNormalizado_key" ON "Pessoa" ("tenantId", "cpfNormalizado");

-- CPFs antigos em conflito continuam disponíveis para correção pelo cadastro.
CREATE FUNCTION polider_validar_cpf_pessoa() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
    numero TEXT := regexp_replace(NEW.cpf, '[.[:space:]-]', '', 'g');
BEGIN
    IF numero IS NULL OR numero !~ '^[0-9]{11}$' THEN
        RAISE EXCEPTION 'O CPF deve ter 11 dígitos' USING ERRCODE = '23514';
    END IF;

    IF EXISTS (
        SELECT 1 FROM "Pessoa" AS pessoa
        WHERE pessoa."tenantId" = NEW."tenantId"
          AND pessoa.id IS DISTINCT FROM NEW.id
          AND pessoa."cpfNormalizado" IS NULL
          AND regexp_replace(pessoa.cpf, '[.[:space:]-]', '', 'g') = numero
    ) THEN
        RAISE EXCEPTION 'O CPF está vinculado a outro cadastro pendente de conferência'
            USING ERRCODE = '23505', CONSTRAINT = 'Pessoa_tenantId_cpfNormalizado_key';
    END IF;

    NEW.cpf := numero;
    NEW."cpfNormalizado" := numero;
    RETURN NEW;
END $$;

CREATE TRIGGER "Pessoa_validar_cpf"
BEFORE INSERT OR UPDATE OF cpf, "cpfNormalizado", "tenantId" ON "Pessoa"
FOR EACH ROW EXECUTE FUNCTION polider_validar_cpf_pessoa();

COMMIT;
