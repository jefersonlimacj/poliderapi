-- Eventos usavam a mesma permissao de agenda antes do plano ter um campo proprio.
UPDATE "Plano" SET "permiteEventos" = true WHERE "permiteAgenda" = true;
