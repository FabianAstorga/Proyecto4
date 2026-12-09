import { http } from './http';
import type { InformeDetalle, InformeResumen } from './reports.service';

export const informesPublicosService = {
  listar: () => http.get<InformeResumen[]>('/api/publico/informes'),
  listarUltimos: () =>
    http.get<InformeResumen[]>('/api/publico/informes/ultimos'),
  obtener: (idInforme: number) =>
    http.get<InformeDetalle>(`/api/publico/informes/${idInforme}`),
};
