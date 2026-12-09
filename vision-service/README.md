# Servicio de visión EPA WebGIS

Servicio FastAPI para el preconteo de camiones y la detección semántica heredada de la plataforma EPA WebGIS.

El flujo operativo actual usa **YOLO26m basado en VisDrone** para contar camiones sobre el recorte ROI de cada captura. El endpoint semántico con YOLOE se mantiene como compatibilidad, pero no se usa en la ruta principal del comparador.

## Requisitos

- Python 3.11+ (probado con 3.14).
- Entorno virtual en `.venv`.
- Pesos de modelo en esta carpeta:

```text
visdrone-yolo26m.pt    # preconteo operativo
yoloe-26s-seg.pt       # endpoint semántico heredado
mobileclip2_b.ts       # codificador de texto para YOLOE
```

Los archivos `.pt` y `.ts` están excluidos de Git por tamaño y deben copiarse manualmente en una instalación nueva.

## Instalación

```powershell
cd vision-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

## Ejecución

```powershell
cd vision-service
.\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 5330
```

El backend consume este servicio en `http://127.0.0.1:5330` según `WebGIS.Server/appsettings.Development.json`.

## Endpoints

- `GET /salud`: estado del servicio y configuración.
- `POST /contar`: recibe una imagen y devuelve dimensiones, total de camiones, conteo por clase y detecciones.
- `POST /detectar`: endpoint semántico heredado con prompt e imagen.

## Variables de entorno

```text
YOLO_CONTEO_MODELO=visdrone-yolo26m.pt
YOLO_CONTEO_CONF=0.25
YOLO_CONTEO_IMGSZ=1280
```

Para el endpoint heredado:

```text
YOLO_MODELO=yoloe-26s-seg.pt
YOLO_CONF=0.12
YOLO_IMGSZ=1536
YOLO_TILE=2
YOLO_TILE_OVERLAP=0.12
YOLO_MAX_SIDE=6000
```

## Nota operativa

El preconteo es una propuesta para la revisión humana. No clasifica automáticamente si el camión lleva contenedor ni utiliza el color como criterio de identidad.
