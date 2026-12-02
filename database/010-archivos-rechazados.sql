-- ============================================================================
-- Migracion: registro de archivos rechazados durante la ingesta.
-- ============================================================================

CREATE TABLE IF NOT EXISTS epa.archivo_rechazado (
    id_rechazo bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_vuelo bigint NOT NULL REFERENCES epa.vuelo(id_vuelo) ON DELETE CASCADE,
    nombre_archivo varchar(255) NOT NULL,
    motivo varchar(40) NOT NULL,
    detalle text NOT NULL DEFAULT '',
    fecha_deteccion timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_archivo_rechazado_vuelo
    ON epa.archivo_rechazado (id_vuelo);
