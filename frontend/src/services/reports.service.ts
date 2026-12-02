import { API_BASE_URL, http, TOKEN_KEY } from './http';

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

export interface IncidenciaResumen {
  idIncidencia: number;
  codigoIncidencia: string;
  categoria: string;
  sectorCodigo: string;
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
  totalIncidencias: number;
}

export interface InformeDetalle {
  idInforme: number;
  numero: string;
  estado: string;
  creadoEn: string;
  datos: ReporteDatos;
  incidencias: IncidenciaResumen[];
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
  listarIncidencias: () => http.get<IncidenciaResumen[]>('/api/incidencias'),
  crear: (datos: CrearInformeInput) =>
    http.post<InformeDetalle>('/api/informes', datos),
  obtener: (idInforme: number) =>
    http.get<InformeDetalle>(`/api/informes/${idInforme}`),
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
