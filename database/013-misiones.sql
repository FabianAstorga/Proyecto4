-- ============================================================================
-- MISIONES ZEAP, FOTOGRAFÍAS POR CAPTURA Y CONTEO DE CAMIONES
-- ============================================================================

CREATE TABLE IF NOT EXISTS epa.mision (
    id_mision    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo       varchar(60) NOT NULL UNIQUE,
    fecha        timestamptz NOT NULL,
    estado       varchar(20) NOT NULL DEFAULT 'RECIBIDA',
    id_usuario   bigint NOT NULL REFERENCES epa.usuario(id_usuario),
    total_fotos  integer NOT NULL DEFAULT 0,
    notas        text NOT NULL DEFAULT '',
    creado_en    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS epa.mision_foto (
    id_mision_foto bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_mision      bigint NOT NULL REFERENCES epa.mision(id_mision) ON DELETE CASCADE,
    id_captura     bigint NOT NULL REFERENCES epa.sector_captura(id_captura),
    id_sector      bigint NOT NULL REFERENCES epa.sector(id_sector),
    nombre_archivo varchar(255) NOT NULL,
    ruta_original  varchar(500),
    ruta_preview   varchar(500),
    ruta_miniatura varchar(500),
    ruta_roi       varchar(500),
    ancho_px       integer,
    alto_px        integer,
    latitud        double precision,
    longitud       double precision,
    fecha_captura  timestamptz,
    metadatos      jsonb NOT NULL DEFAULT '{}'::jsonb,
    hash_sha256    char(64),
    creado_en      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id_mision, id_captura)
);

CREATE INDEX IF NOT EXISTS ix_mision_foto_mision
    ON epa.mision_foto (id_mision);

CREATE TABLE IF NOT EXISTS epa.conteo_camion (
    id_conteo      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_mision      bigint NOT NULL REFERENCES epa.mision(id_mision) ON DELETE CASCADE,
    id_captura     bigint NOT NULL REFERENCES epa.sector_captura(id_captura),
    id_mision_foto bigint REFERENCES epa.mision_foto(id_mision_foto) ON DELETE SET NULL,
    total          integer NOT NULL DEFAULT 0 CHECK (total >= 0),
    con_contenedor integer NOT NULL DEFAULT 0 CHECK (con_contenedor >= 0),
    sin_contenedor integer NOT NULL DEFAULT 0 CHECK (sin_contenedor >= 0),
    automatico     boolean NOT NULL DEFAULT true,
    confirmado     boolean NOT NULL DEFAULT false,
    corregido      boolean NOT NULL DEFAULT false,
    detecciones    jsonb NOT NULL DEFAULT '[]'::jsonb,
    modelo         varchar(100) NOT NULL DEFAULT 'visdrone-yolo26m',
    id_usuario     bigint REFERENCES epa.usuario(id_usuario),
    creado_en      timestamptz NOT NULL DEFAULT now(),
    actualizado_en timestamptz NOT NULL DEFAULT now(),
    UNIQUE (id_mision, id_captura)
);

CREATE TABLE IF NOT EXISTS epa.fecha_especial (
    id_fecha    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre      varchar(120) NOT NULL,
    desde       date NOT NULL,
    hasta       date NOT NULL,
    color       varchar(20) NOT NULL DEFAULT '#F59E0B',
    notas       text NOT NULL DEFAULT '',
    id_usuario  bigint NOT NULL REFERENCES epa.usuario(id_usuario),
    creado_en   timestamptz NOT NULL DEFAULT now(),
    CHECK (hasta >= desde)
);

CREATE INDEX IF NOT EXISTS ix_fecha_especial_rango
    ON epa.fecha_especial (desde, hasta);
