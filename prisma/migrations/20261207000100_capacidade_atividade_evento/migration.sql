ALTER TABLE "AtividadeEvento"
  ADD COLUMN "capacidade" INTEGER,
  ADD CONSTRAINT "AtividadeEvento_capacidade_positiva" CHECK ("capacidade" > 0);
