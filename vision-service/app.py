import io
import os
import threading

import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from PIL import Image
from ultralytics import YOLOE, YOLO

app = FastAPI(title="EPA YOLOE Service")
_modelo = None
_contador = None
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
    "camion con contenedor": "truck with container",
    "camion con contenedores": "trucks with shipping containers",
    "camiones con contenedor": "trucks with shipping containers",
    "camiones con contenedores": "trucks with shipping containers",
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
    "bache": "pothole",
    "baches": "pothole",
    "hoyo": "pothole",
    "hoyos": "pothole",
    "pavimento danado": "pothole",
    "dano de pavimento": "pothole",
    "grieta": "crack",
    "grietas": "crack",
}

TRADUCCION_INVERSA = {
    "shipping container": "contenedor",
    "container stack": "pila de contenedores",
    "container yard": "patio de contenedores",
    "truck terminal": "terminal de camiones",
    "truck": "camión",
    "trucks": "camiones",
    "truck with container": "camion con contenedor",
    "trucks with shipping containers": "camiones con contenedores",
    "vehicle": "vehículo",
    "car": "auto",
    "person": "persona",
    "boat": "barco",
    "ship": "barco",
    "crane": "grúa",
    "heavy equipment": "maquinaria pesada",
    "pothole": "bache",
    "crack": "grieta",
}


def obtener_modelo():
    global _modelo
    if _modelo is None:
        _modelo = YOLOE(os.getenv("YOLO_MODELO", "yoloe-26s-seg.pt"))
    return _modelo


def obtener_contador():
    global _contador
    if _contador is None:
        _contador = YOLO(os.getenv("YOLO_CONTEO_MODELO", "visdrone-yolo26m.pt"))
    return _contador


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


def _posiciones_tiles(largo, tile, grid):
    if grid <= 1 or tile >= largo:
        return [0]

    paso = (largo - tile) / (grid - 1)
    return [int(round(indice * paso)) for indice in range(grid)]


def _detectar_imagen(modelo, foto, confianza, tamano, tiles, max_side=0, solape=0.12):
    ancho_original, alto_original = foto.size

    # El límite de lado controla el uso de memoria en fotos gigantes.
    # No se usa para reducir la calidad: las coordenadas se devuelven a la
    # resolución original después de detectar.
    escala = 1.0
    if max_side > 0 and max(ancho_original, alto_original) > max_side:
        escala = max_side / max(ancho_original, alto_original)
        foto = foto.resize(
            (
                max(1, int(round(ancho_original * escala))),
                max(1, int(round(alto_original * escala))),
            ),
            Image.Resampling.LANCZOS,
        )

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

    # Cada tile se procesa a resolución de entrada del modelo. Para fotos
    # grandes esto equivale a hacer zoom y evita perder objetos pequeños.
    if tiles > 1 and max(ancho, alto) >= 1800:
        solape = max(0.0, min(0.45, solape))
        tile_w = min(ancho, max(1, int((ancho / tiles) * (1 + solape))))
        tile_h = min(alto, max(1, int((alto / tiles) * (1 + solape))))
        xs = _posiciones_tiles(ancho, tile_w, tiles)
        ys = _posiciones_tiles(alto, tile_h, tiles)

        for y0 in ys:
            for x0 in xs:
                recorte = foto.crop(
                    (x0, y0, min(ancho, x0 + tile_w), min(alto, y0 + tile_h))
                )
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

    detecciones = _nms(detecciones)

    if escala != 1.0:
        for deteccion in detecciones:
            deteccion["x1"] = round(deteccion["x1"] / escala, 2)
            deteccion["y1"] = round(deteccion["y1"] / escala, 2)
            deteccion["x2"] = round(deteccion["x2"] / escala, 2)
            deteccion["y2"] = round(deteccion["y2"] / escala, 2)

    return detecciones


@app.get("/salud")
def salud():
    return {
        "estado": "ok",
        "modelo": os.getenv("YOLO_MODELO", "yoloe-26s-seg.pt"),
        "confianza": float(os.getenv("YOLO_CONF", "0.12")),
        "tamano": int(os.getenv("YOLO_IMGSZ", "1536")),
        "tiles": int(os.getenv("YOLO_TILE", "2")),
        "tamano_maximo": int(os.getenv("YOLO_MAX_SIDE", "6000")),
        "solape": float(os.getenv("YOLO_TILE_OVERLAP", "0.12")),
    }


@app.post("/contar")
async def contar(imagen: UploadFile = File(...)):
    contenido = await imagen.read()
    if not contenido:
        raise HTTPException(status_code=400, detail="La imagen esta vacia.")

    try:
        foto = Image.open(io.BytesIO(contenido)).convert("RGB")
    except Exception as error:
        raise HTTPException(status_code=400, detail="No fue posible leer la imagen.") from error

    confianza = float(os.getenv("YOLO_CONTEO_CONF", "0.25"))
    tamano = int(os.getenv("YOLO_CONTEO_IMGSZ", "1280"))

    with _bloqueo:
        modelo = obtener_contador()
        resultado = modelo.predict(
            np.array(foto),
            conf=confianza,
            imgsz=tamano,
            verbose=False,
        )[0]

    detecciones = []
    for caja in resultado.boxes:
        clase = str(resultado.names[int(caja.cls[0])])
        x1, y1, x2, y2 = [float(valor) for valor in caja.xyxy[0].tolist()]
        detecciones.append({
            "clase": clase,
            "confianza": round(float(caja.conf[0]), 4),
            "x1": round(x1, 2),
            "y1": round(y1, 2),
            "x2": round(x2, 2),
            "y2": round(y2, 2),
        })

    conteo = {}
    for deteccion in detecciones:
        conteo[deteccion["clase"]] = conteo.get(deteccion["clase"], 0) + 1

    return {
        "ancho": foto.width,
        "alto": foto.height,
        "total": conteo.get("truck", 0),
        "conteo_por_clase": conteo,
        "detecciones": detecciones,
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
    tamano = int(os.getenv("YOLO_IMGSZ", "1536"))
    tiles = max(1, min(4, int(os.getenv("YOLO_TILE", "2"))))
    tamano_maximo = max(0, int(os.getenv("YOLO_MAX_SIDE", "6000")))
    solape = max(0.0, min(0.45, float(os.getenv("YOLO_TILE_OVERLAP", "0.12"))))

    with _bloqueo:
        modelo = obtener_modelo()
        modelo.set_classes(clases)
        detecciones = _detectar_imagen(
            modelo,
            foto,
            confianza,
            tamano,
            tiles,
            tamano_maximo,
            solape,
        )

    return {
        "ancho": foto.width,
        "alto": foto.height,
        "tiles": tiles,
        "tamano_maximo": tamano_maximo,
        "solape": solape,
        "detecciones": detecciones,
    }
