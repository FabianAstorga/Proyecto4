import { http } from './http';
import type { InformeDetalle, InformeResumen } from './reports.service';

export const informesPublicosService = {
  listar: () => http.get<InformeResumen[]>('/api/publico/informes'),
  obtener: (idInforme: number) =>
    http.get<InformeDetalle>(`/api/publico/informes/${idInforme}`),
};
