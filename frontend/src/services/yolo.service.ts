import { API_BASE_URL, ApiError, TOKEN_KEY } from './http';

export type EstadoDeteccion =
  | 'sin cambios'
  | 'posible movimiento'
  | 'eliminado'
  | 'agregado';

export interface DeteccionYolo {
  clase: string;
  confianza: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  estado: EstadoDeteccion | null;
}

export interface DeteccionImagenYolo {
  ancho: number;
  alto: number;
  detecciones: DeteccionYolo[];
}

export interface ResumenYolo {
  agregados: number;
  eliminados: number;
  movidos: number;
  sinCambios: number;
}

export type EstadoZona = 'mayor actividad' | 'menor actividad' | 'sin cambio';

export interface CirculoCambio {
  x: number;
  y: number;
  radio: number;
  intensidad: number;
}

export interface ComparacionYolo {
  prompt: string;
  imagenA: DeteccionImagenYolo;
  imagenB: DeteccionImagenYolo;
  resumen: ResumenYolo;
  circulos: CirculoCambio[];
  resumenCambios: string;
}

export async function compararConYolo(
  prompt: string,
  archivoA: File,
  archivoB: File,
): Promise<ComparacionYolo> {
  const formulario = new FormData();
  formulario.append('prompt', prompt);
  formulario.append('imagenA', archivoA, archivoA.name);
  formulario.append('imagenB', archivoB, archivoB.name);

  const token = localStorage.getItem(TOKEN_KEY);
  const respuesta = await fetch(`${API_BASE_URL}/api/yolo/detectar`, {
    method: 'POST',
    body: formulario,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });

  if (!respuesta.ok) {
    let mensaje = 'No fue posible ejecutar la deteccion.';
    try {
      const problema = (await respuesta.json()) as { detail?: string; title?: string };
      mensaje = problema.detail ?? problema.title ?? mensaje;
    } catch {
      mensaje = 'No fue posible ejecutar la deteccion.';
    }
    throw new ApiError(mensaje, respuesta.status);
  }

  return (await respuesta.json()) as ComparacionYolo;
}
