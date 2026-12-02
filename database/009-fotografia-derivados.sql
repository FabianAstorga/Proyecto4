-- ============================================================================
-- Migracion: derivados de imagen para visualizacion y mapas.
-- Conserva el archivo original y agrega una preview y una miniatura.
-- ============================================================================

SET search_path TO epa, public;

ALTER TABLE epa.fotografia
    ADD COLUMN IF NOT EXISTS ruta_preview varchar(500),
    ADD COLUMN IF NOT EXISTS ruta_miniatura varchar(500);
