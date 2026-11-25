ALTER TABLE epa.sector
    ADD COLUMN IF NOT EXISTS nombre varchar(120) NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS descripcion text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS color varchar(20) NOT NULL DEFAULT '#0F766E',
    ADD COLUMN IF NOT EXISTS activo boolean NOT NULL DEFAULT true;

UPDATE epa.sector
SET nombre = codigo
WHERE nombre = '';

CREATE TABLE IF NOT EXISTS epa.categoria (
    id_categoria bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre varchar(80) NOT NULL UNIQUE,
    descripcion text NOT NULL DEFAULT '',
    color varchar(20) NOT NULL DEFAULT '#0EA5E9',
    activo boolean NOT NULL DEFAULT true,
    creado_en timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE epa.incidencia
    ADD COLUMN IF NOT EXISTS id_categoria bigint REFERENCES epa.categoria(id_categoria),
    ADD COLUMN IF NOT EXISTS descripcion text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS estado varchar(20) NOT NULL DEFAULT 'Pendiente',
    ADD COLUMN IF NOT EXISTS severidad varchar(20) NOT NULL DEFAULT 'Media',
    ADD COLUMN IF NOT EXISTS fecha timestamptz NOT NULL DEFAULT now();

INSERT INTO epa.categoria (nombre, descripcion, color)
VALUES
    ('Congestión', 'Acumulación de vehículos o carga en un sector.', '#0EA5E9'),
    ('Daño de pavimento', 'Deterioro de la superficie de circulación.', '#F59E0B'),
    ('Residuos', 'Presencia de residuos o material no autorizado.', '#10B981'),
    ('Luminaria', 'Fallas o daños en iluminación.', '#8B5CF6'),
    ('Otro', 'Hallazgo sin clasificación específica.', '#64748B')
ON CONFLICT (nombre) DO NOTHING;

UPDATE epa.incidencia AS i
SET id_categoria = c.id_categoria
FROM epa.categoria AS c
WHERE i.id_categoria IS NULL
  AND lower(i.categoria) = lower(c.nombre);

ALTER TABLE epa.informe
    ADD COLUMN IF NOT EXISTS ruta_pdf varchar(500);
