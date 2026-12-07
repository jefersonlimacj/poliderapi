WITH normalizados AS (
    SELECT id, "tenantId", regexp_replace(COALESCE(cpf, ''), '[.[:space:]-]', '', 'g') AS numero,
        to_jsonb(pessoa) ? 'cpfNormalizado' AND to_jsonb(pessoa)->>'cpfNormalizado' IS NULL AS pendente
    FROM "Pessoa" AS pessoa
), verificados AS (
    SELECT id, "tenantId", numero, pendente, COUNT(*) OVER (PARTITION BY "tenantId", numero) AS quantidade
    FROM normalizados
)
SELECT "tenantId", id AS "pessoaId",
    CASE
        WHEN numero = '' THEN 'CPF ausente'
        WHEN numero !~ '^[0-9]{11}$' THEN 'CPF fora do formato'
        WHEN quantidade > 1 THEN 'CPF repetido no gabinete'
        ELSE 'Confirme o CPF no cadastro'
    END AS pendencia
FROM verificados
WHERE numero !~ '^[0-9]{11}$' OR quantidade > 1 OR pendente
ORDER BY "tenantId", id;
