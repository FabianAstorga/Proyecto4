-- ============================================================================
-- Migracion: metadatos DJI extraidos desde XMP/EXIF de las fotografias.
-- No elimina datos existentes.
-- ============================================================================

SET search_path TO epa, public;

ALTER TABLE epa.fotografia
    ADD COLUMN IF NOT EXISTS metadatos jsonb NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS latitud double precision,
    ADD COLUMN IF NOT EXISTS longitud double precision,
    ADD COLUMN IF NOT EXISTS altitud_absoluta double precision,
    ADD COLUMN IF NOT EXISTS altitud_relativa double precision,
    ADD COLUMN IF NOT EXISTS gimbal_yaw double precision,
    ADD COLUMN IF NOT EXISTS gimbal_pitch double precision,
    ADD COLUMN IF NOT EXISTS gimbal_roll double precision,
    ADD COLUMN IF NOT EXISTS vuelo_yaw double precision,
    ADD COLUMN IF NOT EXISTS vuelo_pitch double precision,
    ADD COLUMN IF NOT EXISTS vuelo_roll double precision,
    ADD COLUMN IF NOT EXISTS rtk_estado varchar(20),
    ADD COLUMN IF NOT EXISTS rtk_std_lat double precision,
    ADD COLUMN IF NOT EXISTS rtk_std_lon double precision,
    ADD COLUMN IF NOT EXISTS rtk_std_hgt double precision,
    ADD COLUMN IF NOT EXISTS modelo_camara varchar(60),
    ADD COLUMN IF NOT EXISTS serial_camara varchar(80),
    ADD COLUMN IF NOT EXISTS serial_dron varchar(80),
    ADD COLUMN IF NOT EXISTS utc_exposicion timestamptz,
    ADD COLUMN IF NOT EXISTS gsd_cm_px double precision;

CREATE INDEX IF NOT EXISTS ix_fotografia_lat_lon
    ON epa.fotografia (latitud, longitud)
    WHERE latitud IS NOT NULL AND longitud IS NOT NULL;
