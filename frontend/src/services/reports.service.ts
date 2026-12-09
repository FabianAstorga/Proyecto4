import { API_BASE_URL, http, TOKEN_KEY } from './http';
import type { ComparacionMision } from './misiones.service';

export interface HallazgoInforme {
  etiqueta: string;
  confirmado: boolean;
}

export interface ReporteDatos {
  titulo: string;
  tipo: string;
  idSector: number;
  sectorCodigo: string;
  fechaDesde: string;
  fechaHasta: string;
  destinatario: string;
  elaboradoPor: string;
  observaciones: string;
  incluirComparacion: boolean;
  fotoAId?: number | null;
  fotoBId?: number | null;
  incidentIds: number[];
  hallazgos: HallazgoInforme[];
  comparacion?: unknown;
}

export interface InformeResumen {
  idInforme: number;
  numero: string;
  estado: string;
  titulo: string;
  tipo: string;
  sectorCodigo: string;
  fechaDesde: string;
  fechaHasta: string;
  creadoEn: string;
  totalIncidencias?: number;
  resumen?: string;
  miniaturaUrl?: string | null;
}

export interface InformeDetalle {
  idInforme: number;
  numero: string;
  estado: string;
  creadoEn: string;
  datos: ReporteDatos;
  imagenAUrl?: string | null;
  imagenBUrl?: string | null;
  comparacionMision?: ComparacionMision | null;
}

export interface CrearInformeInput {
  titulo: string;
  tipo: string;
  idSector: number;
  fechaDesde: string;
  fechaHasta: string;
  destinatario: string;
  observaciones: string;
  incluirComparacion: boolean;
  fotoAId?: number | null;
  fotoBId?: number | null;
  incidentIds: number[];
  hallazgos: HallazgoInforme[];
  comparacion?: unknown;
}

export const informesService = {
  listar: () => http.get<InformeResumen[]>('/api/informes'),
  crear: (datos: CrearInformeInput) =>
    http.post<InformeDetalle>('/api/informes', datos),
  crearDesdeComparacion: (
    idMision: number,
    modo: 'anterior' | 'fecha' | 'favorito' | 'seleccionada',
    baseId?: number,
  ) =>
    http.post<InformeDetalle>(`/api/informes/comparacion/${idMision}`, {
      modo,
      baseId,
    }),
  obtener: (idInforme: number) =>
    http.get<InformeDetalle>(`/api/informes/${idInforme}`),
  eliminar: (idInforme: number) =>
    http.delete<void>(`/api/informes/${idInforme}`),
  descargarPdf: async (idInforme: number) => {
    const token = localStorage.getItem(TOKEN_KEY);
    const respuesta = await fetch(
      `${API_BASE_URL}/api/informes/${idInforme}/pdf`,
      {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      },
    );

    if (!respuesta.ok) {
      throw new Error('No fue posible descargar el PDF del informe.');
    }

    return respuesta.blob();
  },
};
