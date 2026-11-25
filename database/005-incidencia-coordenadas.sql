ALTER TABLE epa.incidencia
    ADD COLUMN IF NOT EXISTS latitud double precision,
    ADD COLUMN IF NOT EXISTS longitud double precision;

UPDATE epa.incidencia
SET latitud = ST_Y(ubicacion),
    longitud = ST_X(ubicacion)
WHERE latitud IS NULL OR longitud IS NULL;

ALTER TABLE epa.incidencia ALTER COLUMN ubicacion DROP NOT NULL;
