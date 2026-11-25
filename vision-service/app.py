import io
import os
import threading

import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from PIL import Image
from ultralytics import YOLOE

app = FastAPI(title="EPA YOLOE Service")
_modelo = None
_bloqueo = threading.Lock()

TRADUCCIONES = {
    "contenedor": "shipping container",
    "contenedores": "shipping container",
    "contenedor de carga": "shipping container",
    "pila de contenedores": "container stack",
    "pilas de contenedores": "container stack",
    "patio de contenedores": "container yard",
    "patio de camiones": "truck terminal",
    "terminal de camiones": "truck terminal",
    "camion": "truck",
    "camión": "truck",
    "camiones": "truck",
    "vehiculo": "vehicle",
    "vehículo": "vehicle",
    "auto": "car",
    "autos": "car",
    "persona": "person",
    "personas": "person",
    "barco": "boat",
    "barcos": "boat",
    "grua": "crane",
    "grúa": "crane",
    "gruas": "crane",
    "grúas": "crane",
    "maquinaria": "heavy equipment",
    "maquinaria pesada": "heavy equipment",
}

TRADUCCION_INVERSA = {
    "shipping container": "contenedor",
    "container stack": "pila de contenedores",
    "container yard": "patio de contenedores",
    "truck terminal": "terminal de camiones",
    "truck": "camión",
    "trucks": "camiones",
    "vehicle": "vehículo",
    "car": "auto",
    "person": "persona",
    "boat": "barco",
    "ship": "barco",
    "crane": "grúa",
    "heavy equipment": "maquinaria pesada",
}


def obtener_modelo():
    global _modelo
    if _modelo is None:
        _modelo = YOLOE(os.getenv("YOLO_MODELO", "yoloe-26s-seg.pt"))
    return _modelo


def traducir_clases(prompt: str):
    clases = []
    for clase in prompt.split(","):
        valor = clase.strip()
        if not valor:
            continue
        clases.append(TRADUCCIONES.get(valor.lower(), valor))
    return list(dict.fromkeys(clases))


def _iou(a, b):
    x1 = max(a["x1"], b["x1"])
    y1 = max(a["y1"], b["y1"])
    x2 = min(a["x2"], b["x2"])
    y2 = min(a["y2"], b["y2"])
    inter = max(0.0, x2 - x1) * max(0.0, y2 - y1)
    area_a = max(0.0, a["x2"] - a["x1"]) * max(0.0, a["y2"] - a["y1"])
    area_b = max(0.0, b["x2"] - b["x1"]) * max(0.0, b["y2"] - b["y1"])
    union = area_a + area_b - inter
    return inter / union if union > 0 else 0.0


def _nms(detecciones, umbral=0.45):
    salida = []
    for deteccion in sorted(detecciones, key=lambda x: x["confianza"], reverse=True):
        if any(
            deteccion["clase"] == otra["clase"]
            and _iou(deteccion, otra) > umbral
            for otra in salida
        ):
            continue
        salida.append(deteccion)
    return salida


def _detectar_en_arreglo(modelo, arreglo, confianza, tamano, offset_x, offset_y):
    resultado = modelo.predict(
        arreglo,
        conf=confianza,
        imgsz=tamano,
        verbose=False,
    )[0]
    nombres = resultado.names
    detecciones = []

    for caja in resultado.boxes:
        clase_id = int(caja.cls[0])
        clase = nombres.get(clase_id, str(clase_id))
        clase = TRADUCCION_INVERSA.get(str(clase).lower(), str(clase))
        x1, y1, x2, y2 = [float(valor) for valor in caja.xyxy[0].tolist()]
        detecciones.append({
            "clase": clase,
            "confianza": round(float(caja.conf[0]), 4),
            "x1": round(x1 + offset_x, 2),
            "y1": round(y1 + offset_y, 2),
            "x2": round(x2 + offset_x, 2),
            "y2": round(y2 + offset_y, 2),
        })

    return detecciones


def _detectar_imagen(modelo, foto, confianza, tamano, tiles):
    ancho, alto = foto.size
    detecciones = []

    # Una pasada completa conserva los objetos grandes y el contexto del patio.
    detecciones.extend(
        _detectar_en_arreglo(
            modelo,
            np.array(foto),
            confianza,
            tamano,
            0,
            0,
        )
    )

    if tiles > 1 and max(ancho, alto) >= 1800:
        solape = 0.10
        tile_w = int(ancho * (0.5 + solape))
        tile_h = int(alto * (0.5 + solape))
        xs = sorted({0, max(0, ancho - tile_w)})
        ys = sorted({0, max(0, alto - tile_h)})

        for y0 in ys:
            for x0 in xs:
                recorte = foto.crop((x0, y0, min(ancho, x0 + tile_w), min(alto, y0 + tile_h)))
                detecciones.extend(
                    _detectar_en_arreglo(
                        modelo,
                        np.array(recorte),
                        confianza,
                        tamano,
                        x0,
                        y0,
                    )
                )

    return _nms(detecciones)


@app.get("/salud")
def salud():
    return {
        "estado": "ok",
        "modelo": os.getenv("YOLO_MODELO", "yoloe-26s-seg.pt"),
        "confianza": float(os.getenv("YOLO_CONF", "0.12")),
        "tamano": int(os.getenv("YOLO_IMGSZ", "1280")),
        "tiles": int(os.getenv("YOLO_TILE", "2")),
    }


@app.post("/detectar")
async def detectar(
    prompt: str = Form(...),
    imagen: UploadFile = File(...),
):
    clases = traducir_clases(prompt)
    if not clases:
        raise HTTPException(status_code=400, detail="Indica al menos una clase.")
    if len(clases) > 12:
        raise HTTPException(status_code=400, detail="Usa como maximo 12 clases.")

    contenido = await imagen.read()
    if not contenido:
        raise HTTPException(status_code=400, detail="La imagen esta vacia.")

    try:
        foto = Image.open(io.BytesIO(contenido)).convert("RGB")
    except Exception as error:
        raise HTTPException(status_code=400, detail="No fue posible leer la imagen.") from error

    confianza = float(os.getenv("YOLO_CONF", "0.12"))
    tamano = int(os.getenv("YOLO_IMGSZ", "1280"))
    tiles = max(1, min(3, int(os.getenv("YOLO_TILE", "2"))))

    with _bloqueo:
        modelo = obtener_modelo()
        modelo.set_classes(clases)
        detecciones = _detectar_imagen(modelo, foto, confianza, tamano, tiles)

    return {
        "ancho": foto.width,
        "alto": foto.height,
        "tiles": tiles,
        "detecciones": detecciones,
    }
