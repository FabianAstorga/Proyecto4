-- Marca de lote favorito para el gestor y el comparador.
ALTER TABLE epa.mision
    ADD COLUMN IF NOT EXISTS favorita boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS ix_mision_favorita
    ON epa.mision (favorita)
    WHERE favorita;
