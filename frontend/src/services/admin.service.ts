import { http } from './http';

export interface CategoriaAdmin {
  idCategoria: number;
  nombre: string;
  descripcion: string;
  color: string;
  activo: boolean;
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

export interface GuardarCategoriaInput {
  nombre: string;
  descripcion: string;
  color: string;
  activo: boolean;
}

export const adminService = {
  listarCategorias: () => http.get<CategoriaAdmin[]>('/api/admin/categorias'),
  guardarCategoria: (idCategoria: number | null, datos: GuardarCategoriaInput) =>
    idCategoria
      ? http.put<CategoriaAdmin>(`/api/admin/categorias/${idCategoria}`, datos)
      : http.post<CategoriaAdmin>('/api/admin/categorias', datos),
  desactivarCategoria: (idCategoria: number) =>
    http.delete<void>(`/api/admin/categorias/${idCategoria}`),
  listarUsuarios: () => http.get<UsuarioAdmin[]>('/api/admin/usuarios'),
  guardarUsuario: (idUsuario: number | null, datos: GuardarUsuarioInput) =>
    idUsuario
      ? http.put<UsuarioAdmin>(`/api/admin/usuarios/${idUsuario}`, datos)
      : http.post<UsuarioAdmin>('/api/admin/usuarios', datos),
  desactivarUsuario: (idUsuario: number) =>
    http.delete<void>(`/api/admin/usuarios/${idUsuario}`),
};
