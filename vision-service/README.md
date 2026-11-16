# Servicio YOLOE

Servicio de deteccion por texto para EPA WebGIS.

## Requisitos

- Python 3.14
- Entorno virtual en `.venv`
- Acceso a internet para descargar el modelo la primera vez

## Instalacion

```powershell
cd C:\Users\fabia\source\repos\WebGIS\vision-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

## Ejecucion

```powershell
cd C:\Users\fabia\source\repos\WebGIS\vision-service
.\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 5330
```

## Variables opcionales

```text
YOLO_MODELO   yoloe-26s-seg.pt
YOLO_CONF     0.05
YOLO_IMGSZ    1280
```

## Endpoint

```text
POST /detectar
```

Formulario:

```text
prompt   clases separadas por coma
imagen   archivo de imagen
```

El resultado incluye ancho, alto y las detecciones con clase, confianza y coordenadas.

La primera solicitud descarga el modelo y el codificador de texto. Las siguientes son mas rapidas.
