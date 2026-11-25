CREATE TABLE IF NOT EXISTS epa.comparacion (
    id_comparacion bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_usuario bigint NOT NULL REFERENCES epa.usuario(id_usuario),
    modulo varchar(20) NOT NULL,
    datos jsonb NOT NULL DEFAULT '{}'::jsonb,
    creado_en timestamptz NOT NULL DEFAULT now()
);
