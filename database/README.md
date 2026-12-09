# Base de datos EPA WebGIS

Modelo relacional PostgreSQL/PostGIS para el sistema EPA/ZEAP.

## Componentes

- `schema.sql`: esquema `epa` con las tablas base del sistema.
- `002-...sql` a `016-...sql`: migraciones incrementales (fotografías, informes, administración, ROI, misiones, conteos y código legible de misión).
- `datos-prueba.sql`: datos antiguos de demostración. **No se usa en la instalación actual**; el flujo vigente crea los usuarios demo y los sectores/capturas mediante migraciones y `AuthSeeder`.
- `start-postgres.ps1` / `stop-postgres.ps1`: control de la instancia local de desarrollo.

## Instancia local

Para desarrollo se usa una instancia PostgreSQL 18 en el puerto **5433**, con PostGIS. Esto evita depender de la instancia del servicio de Windows, que no tiene PostGIS instalado.

- Data directory: `C:\Users\fabia\AppData\Local\EPA\pgdata` (fuera de Git).
- Base: `epa_webgis`
- Usuario: `postgres`
- Contraseña local: `postgres` (autenticación local `trust`)
- Cadena de conexión del backend:

```text
Host=localhost;Port=5433;Database=epa_webgis;Username=postgres;Password=postgres
```

En otra máquina se puede usar cualquier instancia PostgreSQL 18 con PostGIS y ajustar la cadena de conexión en `WebGIS.Server/appsettings.Development.json`.

## Iniciar / detener

```powershell
.\start-postgres.ps1
.\stop-postgres.ps1
```

## Crear desde cero

> `schema.sql` recrea el schema `epa`. Úsalo sólo en una base nueva o después de respaldar los datos.

```powershell
$psql = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
& $psql -h localhost -p 5433 -U postgres -d postgres -c 'CREATE DATABASE epa_webgis;'
& $psql -h localhost -p 5433 -U postgres -d epa_webgis -v ON_ERROR_STOP=1 -f .\schema.sql

Get-ChildItem .\0*.sql |
    Where-Object { $_.Name -match '^0(0[2-9]|1[0-6])-' } |
    Sort-Object Name |
    ForEach-Object {
        Write-Host "Aplicando $($_.Name)"
        & $psql -h localhost -p 5433 -U postgres -d epa_webgis -v ON_ERROR_STOP=1 -f $_.FullName
        if ($LASTEXITCODE -ne 0) { throw "Falló la migración $($_.Name)" }
    }
```

Las migraciones `012` a `016` dejan los seis sectores fijos, las siete capturas estándar, las filas de ROI vacías y la estructura de misiones, fotos, conteos e informes.

## Usuarios demo

El backend crea o actualiza estos usuarios en desarrollo:

```text
operador@epa.cl  / Epa2026!
admin@epa.cl     / Epa2026!
```

Las contraseñas se almacenan con **BCrypt**.
