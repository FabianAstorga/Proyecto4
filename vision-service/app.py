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
    "pila de contenedores": "container stack",
    "pilas de contenedores": "container stack",
    "patio de contenedores": "container yard",
    "patio de camiones": "truck terminal",
    "terminal de camiones": "truck terminal",
    "barco": "boat",
    "barcos": "boat",
    "grua": "crane",
    "grúa": "crane",
    "gruas": "crane",
    "grúas": "crane",
    "camion": "truck",
    "camión": "truck",
    "camiones": "truck",
    "persona": "person",
    "personas": "person",
    "auto": "car",
    "autos": "car",
    "vehiculo": "vehicle",
    "vehículo": "vehicle",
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
    return clases



@app.get("/salud")
def salud():
    return {
        "estado": "ok",
        "modelo": os.getenv("YOLO_MODELO", "yoloe-26s-seg.pt"),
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

    arreglo = np.array(foto)
    confianza = float(os.getenv("YOLO_CONF", "0.05"))
    tamano = int(os.getenv("YOLO_IMGSZ", "1280"))

    with _bloqueo:
        modelo = obtener_modelo()
        modelo.set_classes(clases)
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
            x1, y1, x2, y2 = [float(valor) for valor in caja.xyxy[0].tolist()]
            detecciones.append({
                "clase": nombres.get(clase_id, str(clase_id)),
                "confianza": round(float(caja.conf[0]), 4),
                "x1": round(x1, 2),
                "y1": round(y1, 2),
                "x2": round(x2, 2),
                "y2": round(y2, 2),
            })

    return {
        "ancho": foto.width,
        "alto": foto.height,
        "detecciones": detecciones,
    }
