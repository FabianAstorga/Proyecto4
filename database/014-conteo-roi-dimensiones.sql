-- Dimensiones del recorte ROI usadas para normalizar las cajas de VisDrone.
ALTER TABLE epa.conteo_camion
    ADD COLUMN IF NOT EXISTS ancho_roi integer,
    ADD COLUMN IF NOT EXISTS alto_roi integer;
