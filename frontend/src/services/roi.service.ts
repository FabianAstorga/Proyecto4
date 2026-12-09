import { http } from './http';

export interface PuntoRoi {
  x: number;
  y: number;
}

export interface CapturaRoi {
  idCaptura: number;
  idSector: number;
  sectorCodigo: string;
  sectorNombre: string;
  codigo: string;
  nombre: string;
  orden: number;
  latitud: number;
  longitud: number;
  radioMetros: number;
  fotosRequeridas: number;
  imagenUrl: string | null;
  previewUrl: string | null;
  anchoReferencia: number | null;
  altoReferencia: number | null;
  poligonos: PuntoRoi[][];
  actualizadoEn: string | null;
  idMisionOrigen: number | null;
  codigoMisionOrigen: string | null;
}

export const roiService = {
  listar: () => http.get<CapturaRoi[]>('/api/admin/capturas'),
  guardarRoi: (idCaptura: number, poligonos: PuntoRoi[][]) =>
    http.put<CapturaRoi>(`/api/admin/capturas/${idCaptura}/roi`, { poligonos }),
  recalcular: (idCaptura: number) =>
    http.post<{ misionesRecalculadas: number }>(
      `/api/admin/capturas/${idCaptura}/recalcular`,
    ),
};
