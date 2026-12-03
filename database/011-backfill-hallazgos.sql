-- Reconstruye el arreglo datos.hallazgos en informes antiguos.
-- Los informes nuevos ya guardan hallazgos explícitamente desde el endpoint.
UPDATE epa.informe
SET datos = jsonb_set(
    datos,
    '{hallazgos}',
    COALESCE(
        (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'etiqueta', COALESCE(cambio->>'etiqueta', ''),
                    'confirmado', COALESCE((cambio->>'confirmado')::boolean, false)
                )
            )
            FROM jsonb_array_elements(datos #> '{comparacion,cambios}') AS cambio
            WHERE COALESCE(cambio->>'etiqueta', '') <> ''
        ),
        '[]'::jsonb
    ),
    true
)
WHERE NOT (datos ? 'hallazgos')
  AND datos #> '{comparacion,cambios}' IS NOT NULL;
