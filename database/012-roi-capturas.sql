-- ============================================================================
-- SECTORES FIJOS, CAPTURAS ESTÁNDAR Y ROI
-- ============================================================================

INSERT INTO epa.sector (codigo, nombre, descripcion, color, activo)
VALUES
    ('ACCESO-PRINCIPAL', 'Acceso Principal', 'Acceso principal al antepuerto', '#0EA5E9', true),
    ('CALLE-LAS-AMERICAS', 'Calle Las Américas', 'Calle Las Américas', '#14B8A6', true),
    ('GALPON-FALABELLA', 'Galpón Falabella', 'Galpón Falabella y sector inmediato', '#F59E0B', true),
    ('PATIO-1-ANTEPUERTO', 'Patio 1 - Antepuerto', 'Patio 1 del antepuerto', '#6366F1', true),
    ('PATIO-2', 'Patio 2', 'Patio 2', '#EC4899', true),
    ('PATIO-TIERRA', 'Patio Tierra', 'Patio de tierra', '#84CC16', true)
ON CONFLICT (codigo) DO UPDATE
SET nombre = EXCLUDED.nombre,
    descripcion = EXCLUDED.descripcion,
    color = EXCLUDED.color,
    activo = true;

CREATE TABLE IF NOT EXISTS epa.sector_captura (
    id_captura        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_sector         bigint NOT NULL REFERENCES epa.sector(id_sector),
    codigo            varchar(50) NOT NULL UNIQUE,
    nombre            varchar(120) NOT NULL,
    orden             smallint NOT NULL,
    latitud           double precision NOT NULL,
    longitud          double precision NOT NULL,
    radio_metros      integer NOT NULL DEFAULT 120 CHECK (radio_metros > 0),
    fotos_requeridas  smallint NOT NULL DEFAULT 1 CHECK (fotos_requeridas > 0),
    activo            boolean NOT NULL DEFAULT true,
    creado_en         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_sector_captura_sector
    ON epa.sector_captura (id_sector);

CREATE TABLE IF NOT EXISTS epa.sector_captura_roi (
    id_roi                    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_captura                bigint NOT NULL UNIQUE REFERENCES epa.sector_captura(id_captura) ON DELETE CASCADE,
    poligonos                 jsonb NOT NULL DEFAULT '[]'::jsonb,
    ruta_imagen_referencia    varchar(500),
    ruta_preview_referencia   varchar(500),
    ancho_referencia          integer,
    alto_referencia           integer,
    actualizado_en            timestamptz NOT NULL DEFAULT now(),
    actualizado_por           bigint REFERENCES epa.usuario(id_usuario)
);

INSERT INTO epa.sector_captura
    (id_sector, codigo, nombre, orden, latitud, longitud, radio_metros, fotos_requeridas)
SELECT s.id_sector, v.codigo, v.nombre, v.orden, v.lat, v.lon, v.radio, v.fotos
FROM (
    VALUES
        ('ACCESO-PRINCIPAL', 'CAP-ACCESO-PRINCIPAL', 'Acceso Principal', 1, -18.399053, -70.287426, 120, 1),
        ('CALLE-LAS-AMERICAS', 'CAP-CALLE-LAS-AMERICAS', 'Calle Las Américas', 2, -18.396248, -70.287360, 150, 1),
        ('GALPON-FALABELLA', 'CAP-GALPON-FALABELLA', 'Galpón Falabella', 3, -18.396368, -70.285829, 150, 1),
        ('PATIO-1-ANTEPUERTO', 'CAP-PATIO-1', 'Patio 1 - Antepuerto', 4, -18.398575, -70.285804, 120, 1),
        ('PATIO-2', 'CAP-PATIO-2', 'Patio 2', 5, -18.397203, -70.286004, 120, 1),
        ('PATIO-TIERRA', 'CAP-PATIO-TIERRA-1', 'Patio Tierra 1', 6, -18.394893, -70.285554, 100, 1),
        ('PATIO-TIERRA', 'CAP-PATIO-TIERRA-2', 'Patio Tierra 2', 7, -18.394948, -70.284766, 100, 1)
) AS v(codigo_sector, codigo, nombre, orden, lat, lon, radio, fotos)
JOIN epa.sector s ON s.codigo = v.codigo_sector
ON CONFLICT (codigo) DO UPDATE
SET id_sector = EXCLUDED.id_sector,
    nombre = EXCLUDED.nombre,
    orden = EXCLUDED.orden,
    latitud = EXCLUDED.latitud,
    longitud = EXCLUDED.longitud,
    radio_metros = EXCLUDED.radio_metros,
    fotos_requeridas = EXCLUDED.fotos_requeridas,
    activo = true;

-- Crear una fila de ROI vacía para cada captura.
INSERT INTO epa.sector_captura_roi (id_captura, poligonos)
SELECT id_captura, '[]'::jsonb
FROM epa.sector_captura c
WHERE NOT EXISTS (
    SELECT 1 FROM epa.sector_captura_roi r WHERE r.id_captura = c.id_captura
);
