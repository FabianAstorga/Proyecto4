import { http } from './http';

export interface SectorAdmin {
  idSector: number;
  codigo: string;
  nombre: string;
  descripcion: string;
  color: string;
  activo: boolean;
  geometria: string | null;
}

export interface CategoriaAdmin {
  idCategoria: number;
  nombre: string;
  descripcion: string;
  color: string;
  activo: boolean;
}

export interface EvidenciaAdmin {
  idFoto: number;
  nombreArchivo: string;
  url: string;
  urlPreview?: string | null;
  urlMiniatura?: string | null;
  tipo: string;
  orden: number;
}

export interface InformeAsociado {
  idInforme: number;
  numero: string;
  estado: string;
  creadoEn: string;
}

export interface HistorialAdmin {
  fechaCambio: string;
  estadoAnterior: string | null;
  estadoNuevo: string;
}

export interface IncidenciaAdmin {
  idIncidencia: number;
  codigoIncidencia: string;
  idCategoria: number | null;
  categoria: string;
  descripcion: string;
  estado: string;
  severidad: string;
  fecha: string;
  idSector: number;
  sectorCodigo: string;
  latitud: number | null;
  longitud: number | null;
  evidencias: EvidenciaAdmin[];
  historial: HistorialAdmin[];
  informes: InformeAsociado[];
}

export interface GuardarIncidenciaInput {
  idCategoria: number | null;
  descripcion: string;
  estado: string;
  severidad: string;
  idSector: number;
  latitud: number | null;
  longitud: number | null;
  fotoIds: number[];
}

export interface UsuarioAdmin {
  idUsuario: number;
  nombre: string;
  email: string;
  rol: string;
  activo: boolean;
  fechaCreacion: string;
  ultimoAcceso: string | null;
}

export interface GuardarUsuarioInput {
  nombre: string;
  email: string;
  rol: string;
  password?: string;
  activo: boolean;
}

export interface GuardarSectorInput {
  codigo: string;
  nombre: string;
  descripcion: string;
  color: string;
  activo: boolean;
  geometria: string;
}

export interface GuardarCategoriaInput {
  nombre: string;
  descripcion: string;
  color: string;
  activo: boolean;
}

export const adminService = {
  listarSectores: () => http.get<SectorAdmin[]>('/api/admin/sectores'),
  guardarSector: (idSector: number | null, datos: GuardarSectorInput) =>
    idSector
      ? http.put<SectorAdmin>(`/api/admin/sectores/${idSector}`, datos)
      : http.post<SectorAdmin>('/api/admin/sectores', datos),
  desactivarSector: (idSector: number) =>
    http.delete<void>(`/api/admin/sectores/${idSector}`),
  listarCategorias: () => http.get<CategoriaAdmin[]>('/api/admin/categorias'),
  guardarCategoria: (idCategoria: number | null, datos: GuardarCategoriaInput) =>
    idCategoria
      ? http.put<CategoriaAdmin>(`/api/admin/categorias/${idCategoria}`, datos)
      : http.post<CategoriaAdmin>('/api/admin/categorias', datos),
  desactivarCategoria: (idCategoria: number) =>
    http.delete<void>(`/api/admin/categorias/${idCategoria}`),
  listarIncidencias: () =>
    http.get<IncidenciaAdmin[]>('/api/admin/incidencias'),
  guardarIncidencia: (
    idIncidencia: number | null,
    datos: GuardarIncidenciaInput,
  ) =>
    idIncidencia
      ? http.put<IncidenciaAdmin>(
          `/api/admin/incidencias/${idIncidencia}`,
          datos,
        )
      : http.post<IncidenciaAdmin>('/api/admin/incidencias', datos),
  eliminarIncidencia: (idIncidencia: number) =>
    http.delete<void>(`/api/admin/incidencias/${idIncidencia}`),
  listarUsuarios: () => http.get<UsuarioAdmin[]>('/api/admin/usuarios'),
  guardarUsuario: (idUsuario: number | null, datos: GuardarUsuarioInput) =>
    idUsuario
      ? http.put<UsuarioAdmin>(`/api/admin/usuarios/${idUsuario}`, datos)
      : http.post<UsuarioAdmin>('/api/admin/usuarios', datos),
  desactivarUsuario: (idUsuario: number) =>
    http.delete<void>(`/api/admin/usuarios/${idUsuario}`),
};
