# EPA WebGIS · Monitoreo e Inspección Geoespacial

Plataforma WebGIS para la **Empresa Portuaria Arica (EPA)** y la **Zona de Extensión y Apoyo Portuario (ZEAP)**. Centraliza vuelos de dron, asigna automáticamente cada fotografía a una captura estándar mediante GPS, permite comparar lotes del mismo sector y genera informes PDF trazables.

El proyecto reemplaza la comparación manual de fotografías aisladas por un flujo operativo basado en **misiones/lotes de vuelo**, con ROI reutilizable, revisión humana de detecciones y evidencia georreferenciada.

## Qué hace el sistema

- Ingesta lotes de fotografías JPEG con metadatos DJI/EXIF.
- Extrae coordenadas, altitud, fecha, gimbal y demás telemetría disponible.
- Asigna cada imagen a una de las **7 capturas estándar** de los **6 sectores fijos** de la ZEAP usando geocercas y GPS.
- Conserva una configuración de **ROI por captura** que se reutiliza en todas las misiones.
- Ejecuta un preconteo automático de camiones con un modelo **YOLO26m basado en VisDrone**.
- Permite comparar el lote actual contra el vuelo anterior, un lote por fecha o un favorito.
- Revisa las cajas detectadas: eliminarlas, agregar cajas manuales y guardar correcciones.
- Persiste informes y genera PDF con resumen, tabla comparativa por sector, cambios y evidencia fotográfica sin ROI.
- Publica una portada con el mapa del último vuelo y los informes disponibles.
- Permite administrar usuarios, categorías, ROI y fechas favoritas.

## Flujo operativo

1. El administrador configura una vez los ROI sobre las capturas estándar.
2. El operador sube un lote de fotografías del dron.
3. El sistema distribuye las fotos entre las capturas según GPS.
4. Se ejecuta el preconteo y se calculan los cambios respecto al lote base.
5. El operador revisa las cajas, corrige el conteo y guarda el informe.
6. El informe queda disponible en el sistema y como PDF descargable.

## Arquitectura

| Componente | Tecnología |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, Leaflet |
| Backend | ASP.NET Core (.NET 10), API REST, JWT, QuestPDF |
| Base de datos | PostgreSQL 18 + PostGIS 3.4 |
| Visión | Python, FastAPI, Ultralytics, YOLO26m/VisDrone |
| Archivos | Carpeta `media/` del servidor |
| Publicación | Kestrel/IIS + Cloudflare Tunnel opcional |

La API se organiza alrededor de misiones, capturas, ROI, conteos e informes. El frontend consume rutas relativas `/api/...`; en producción el backend sirve la SPA compilada desde `WebGIS.Server/wwwroot`.

## Estructura del repositorio

```text
WebGIS/
├── frontend/                 # React + Vite
├── WebGIS.Server/            # API ASP.NET Core y wwwroot
├── WebGIS.AppHost/           # Orquestación opcional con Aspire
├── vision-service/           # Servicio FastAPI + modelos YOLO
├── database/                 # Esquema, migraciones y scripts PostgreSQL
├── scripts/start-all.ps1     # Inicio de PostgreSQL, backend, visión y túnel
└── WebGIS.slnx               # Solución .NET
```

## Requisitos

- Windows 10/11 y PowerShell.
- .NET SDK **10**.
- Node.js **20.19+** y npm.
- Python **3.11+** (probado con 3.14).
- PostgreSQL **18** con **PostGIS**.
- Opcional: Cloudflare Tunnel para acceso público.

> Las imágenes, PDFs y pesos de modelos no se guardan en Git. La carpeta `WebGIS.Server/media/` está excluida por `.gitignore`.

## Instalación

### 1. Clonar el repositorio

```powershell
git clone https://github.com/FabianAstorga/Proyecto4.git
cd Proyecto4
```

### 2. Base de datos

El proyecto usa PostgreSQL en el puerto **5433** y la base `epa_webgis`.

Para la instancia local incluida en el repositorio:

```powershell
.\database\start-postgres.ps1
```

Si usas una instalación propia de PostgreSQL/PostGIS, crea la base:

```powershell
$psql = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
& $psql -h localhost -p 5433 -U postgres -d postgres -c 'CREATE DATABASE epa_webgis;'
```

Aplica el esquema base y todas las migraciones. **El esquema recrea el schema `epa`**, as? que ?salo s?lo en una base nueva o despu?s de respaldar tus datos:

```powershell
$psql = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
& $psql -h localhost -p 5433 -U postgres -d epa_webgis -v ON_ERROR_STOP=1 -f .\database\schema.sql

Get-ChildItem .\database\0*.sql |
    Where-Object { $_.Name -match '^0(0[2-9]|1[0-6])-' } |
    Sort-Object Name |
    ForEach-Object {
        Write-Host "Aplicando $($_.Name)"
        & $psql -h localhost -p 5433 -U postgres -d epa_webgis -v ON_ERROR_STOP=1 -f $_.FullName
        if ($LASTEXITCODE -ne 0) { throw "Falló la migración $($_.Name)" }
    }
```

La conexión de desarrollo está en `WebGIS.Server/appsettings.Development.json`:

```text
Host=localhost;Port=5433;Database=epa_webgis;Username=postgres;Password=postgres
```

### 3. Servicio de visión

```powershell
cd vision-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Coloca en `vision-service/` los pesos del modelo utilizados por el sistema:

```text
visdrone-yolo26m.pt     # requerido para el preconteo operativo
yoloe-26s-seg.pt        # opcional para el endpoint semántico heredado
mobileclip2_b.ts        # opcional si se utiliza YOLOE
```

> Los archivos `.pt` y `.ts` están excluidos del repositorio por tamaño. Deben copiarse manualmente en una instalación nueva.

Inicia el servicio:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 5330
```

Endpoints actuales:

- `GET /salud`: estado del servicio.
- `POST /contar`: preconteo de camiones sobre una imagen.
- `POST /detectar`: detección semántica heredada con YOLOE.

### 4. Frontend

```powershell
cd frontend
npm ci
npm run build
New-Item -ItemType Directory -Force -Path ..\WebGIS.Server\wwwroot | Out-Null
Copy-Item .\dist\* ..\WebGIS.Server\wwwroot -Recurse -Force
```

Para desarrollo con recarga automática:

```powershell
npm run dev -- --port 5176
```

### 5. Backend

```powershell
dotnet restore WebGIS.slnx
dotnet build WebGIS.slnx
dotnet run --project WebGIS.Server --launch-profile http
```

### 6. Iniciar todo junto

Desde la raíz del repositorio:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-all.ps1
```

Sin abrir el navegador automáticamente:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-all.ps1 -NoBrowser
```

El script inicia PostgreSQL, backend, servicio de visión y túnel Cloudflare si está configurado. Los logs quedan en `%TEMP%\webgis-startup`.

## Acceso

- Local: `http://localhost:5328/login`
- Pública (si el túnel está activo): `https://webgis.pelardopolis.cl/login`

Usuarios demo creados por el backend en desarrollo:

```text
admin@epa.cl      / Epa2026!
operador@epa.cl   / Epa2026!
```

## Variables y configuración

| Archivo | Uso |
|---|---|
| `WebGIS.Server/appsettings.Development.json` | Conexión, JWT, CORS, almacenamiento y URL del servicio de visión |
| `vision-service/.env` o variables de entorno | Modelo, confianza, tamaño de imagen y tiling |
| `frontend/.env.local` | Configuración opcional del frontend |

Variables relevantes del servicio de visión:

```text
YOLO_CONTEO_MODELO=visdrone-yolo26m.pt
YOLO_CONTEO_CONF=0.25
YOLO_CONTEO_IMGSZ=1280
```

## Módulos de la aplicación

- **Inicio:** mapa con la ruta de vuelo del último lote y acceso a las imágenes.
- **Ingesta:** carga de fotografías y creación del lote.
- **Lotes:** agrupación por fecha de subida, búsqueda, favoritos y galería.
- **Comparador:** comparación por vuelo anterior, fecha o favorito, revisión de cajas y guardado del informe.
- **Informes:** bandeja de informes, detalle en pantalla, descarga PDF y eliminación con confirmación.
- **Administración:** categorías, ROI, fechas favoritas y usuarios.
- **Portada pública:** mapa del último vuelo e informes públicos.

## Limitaciones conocidas

- El preconteo con VisDrone es una ayuda a la revisión, no un conteo definitivo.
- La clasificación automática con/sin contenedor requiere un dataset etiquetado de ZEAP.
- El emparejamiento entre capturas es geométrico; no identifica físicamente el mismo vehículo.
- Los archivos PPK existen, pero aún no se procesan.
- La exactitud del detector depende de la calidad, altura y solapamiento de las capturas.

## Verificación rápida

```powershell
cd frontend
npm run build

cd ..
dotnet build WebGIS.slnx
```

El backend expone Swagger en desarrollo en `/swagger`.

## Documentación adicional

- `database/README.md`: esquema, migraciones y control de PostgreSQL.
- `frontend/README.md`: estructura y convenciones del frontend.
- `vision-service/README.md`: servicio de visión y variables de entorno.
