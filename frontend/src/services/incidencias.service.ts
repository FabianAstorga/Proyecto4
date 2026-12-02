import { http } from './http';
import type { IncidenciaAdmin } from './admin.service';

export const incidenciasService = {
  listar: () =>
    http.get<IncidenciaAdmin[]>('/api/incidencias/registradas'),
};
