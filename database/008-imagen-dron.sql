-- ============================================================================
-- Migracion: distinguir imagenes capturadas por el dron de imagenes externas.
-- Las imagenes sin metadatos DJI se conservan, pero quedan marcadas como
-- externas para mostrar la advertencia correspondiente y omitir sus metadatos.
-- ============================================================================

SET search_path TO epa, public;

ALTER TABLE epa.fotografia
    ADD COLUMN IF NOT EXISTS es_imagen_dron boolean NOT NULL DEFAULT false;
