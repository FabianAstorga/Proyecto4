import { http } from './http';

export interface DashboardInforme {
  idInforme: number;
  numero: string;
  titulo: string;
  tipo: string;
  sectorCodigo: string;
  estado: string;
  creadoEn: string;
  totalIncidencias: number;
}

export interface DashboardComparacion {
  idComparacion: number;
  modulo: string;
  resumen: string;
  creadoEn: string;
}

export interface DashboardSector {
  idSector: number;
  codigo: string;
  nombre: string;
  color: string;
}

export interface DashboardResumen {
  informes: number;
  incidencias: number;
  sectores: number;
  fotografias: number;
  vuelos: number;
  comparaciones: number;
  informesListos: number;
  informesGenerando: number;
  informesError: number;
  incidenciasPendientes: number;
  incidenciasEnGestion: number;
  incidenciasResueltas: number;
  ultimosInformes: DashboardInforme[];
  ultimasComparaciones: DashboardComparacion[];
  sectoresActivos: DashboardSector[];
}

export const dashboardService = {
  obtener: () => http.get<DashboardResumen>('/api/dashboard'),
};
