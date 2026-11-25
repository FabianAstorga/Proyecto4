import { http } from './http';

export interface ComparacionHistorial {
  idComparacion: number;
  modulo: string;
  datos: Record<string, unknown>;
  creadoEn: string;
}

export const comparacionesService = {
  listar: () => http.get<ComparacionHistorial[]>('/api/comparaciones'),
  guardar: (modulo: string, datos: unknown) =>
    http.post<ComparacionHistorial>('/api/comparaciones', { modulo, datos }),
};
