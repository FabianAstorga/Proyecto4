import { http } from './http';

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
  incidentIds: number[];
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

export interface GuardarPlantillaInput {
  titulo: string;
  tipo: string;
  idSector: number;
  fechaDesde: string;
  fechaHasta: string;
  destinatario: string;
  observaciones: string;
  incluirComparacion: boolean;
  incidentIds: number[];
}

export const informesService = {
  listar: () => http.get<InformeResumen[]>('/api/informes'),
  listarIncidencias: () => http.get<IncidenciaResumen[]>('/api/incidencias'),
  obtenerPlantilla: async () => {
    const resultado = await http.get<InformeDetalle | undefined>(
      '/api/informes/plantilla',
    );
    return resultado ?? null;
  },
  guardarPlantilla: (datos: GuardarPlantillaInput) =>
    http.post<InformeDetalle>('/api/informes/plantilla', datos),
  crear: (comparacion: unknown) =>
    http.post<InformeDetalle>('/api/informes', { comparacion }),
  obtener: (idInforme: number) =>
    http.get<InformeDetalle>(`/api/informes/${idInforme}`),
};
