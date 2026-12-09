-- Identificador legible de lote/misión: fecha y hora de subida en hora de Chile.
-- El código anterior usaba UTC y un formato compacto difícil de leer.
UPDATE epa.mision
SET codigo =
    'MISION-' ||
    to_char(creado_en AT TIME ZONE 'America/Santiago', 'DD/MM/YY-HH24/MI/SS') ||
    '-' ||
    right(codigo, 4)
WHERE codigo ~ '^MISION-[0-9]{8}-[0-9]{4}-[A-Z0-9]{4}$';
