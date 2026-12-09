import { API_BASE_URL, http, TOKEN_KEY } from './http';

export interface ConteoCamion {
  idConteo: number;
  idCaptura: number;
  total: number;
  conContenedor: number;
  sinContenedor: number;
  automatico: boolean;
  confirmado: boolean;
  corregido: boolean;
  anchoRoi: number | null;
  altoRoi: number | null;
  modelo: string;
  actualizadoEn: string;
  detecciones: string;
}

export interface CajaCamion {
  clase: string;
  confianza: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface CambioCamion {
  estado: 'permanece' | 'movido' | 'nuevo' | 'retirado';
  cajaA: CajaCamion | null;
  cajaB: CajaCamion | null;
  distancia: number | null;
}

export interface MisionCaptura {
  idCaptura: number;
  idSector: number;
  sectorNombre: string;
  capturaNombre: string;
  orden: number;
  latitud: number;
  longitud: number;
  fotoLatitud: number | null;
  fotoLongitud: number | null;
  imagenUrl: string | null;
  imagenOriginalUrl?: string | null;
  previewUrl: string | null;
  roiUrl: string | null;
  anchoPx: number | null;
  altoPx: number | null;
  fechaCaptura: string | null;
  conteo: ConteoCamion | null;
}

export interface MisionResumen {
  idMision: number;
  codigo: string;
  fecha: string;
  fechaSubida: string;
  estado: string;
  totalFotos: number;
  capturasCompletas: number;
  favorita: boolean;
  creadoEn: string;
}

export interface MisionDetalle {
  idMision: number;
  codigo: string;
  fecha: string;
  fechaSubida: string;
  estado: string;
  notas: string;
  totalFotos: number;
  capturasCompletas: number;
  favorita: boolean;
  capturas: MisionCaptura[];
}

export interface ComparacionCaptura {
  idCaptura: number;
  sectorNombre: string;
  capturaNombre: string;
  orden: number;
  imagenActualUrl: string | null;
  imagenBaseUrl: string | null;
  imagenActualCompletaUrl?: string | null;
  imagenBaseCompletaUrl?: string | null;
  fechaImagenActual?: string | null;
  fechaImagenBase?: string | null;
  conteoActual: ConteoCamion | null;
  conteoBase: ConteoCamion | null;
  diferencia: number | null;
  diferenciaConContenedor: number | null;
  diferenciaSinContenedor: number | null;
  cambios: CambioCamion[];
  nuevos: number;
  retirados: number;
  movidos: number;
  permanecen: number;
  observacion: string;
}

export interface ComparacionMision {
  idMision: number;
  codigoMision: string;
  fechaMision: string;
  fechaSubidaMision: string;
  idMisionBase: number | null;
  codigoMisionBase: string | null;
  fechaMisionBase: string | null;
  fechaSubidaMisionBase: string | null;
  modo: string;
  resumen: string;
  capturas: ComparacionCaptura[];
}

export interface FechaEspecial {
  idFecha: number;
  nombre: string;
  desde: string;
  hasta: string;
  color: string;
  notas: string;
}

export const misionesService = {
  listar: () => http.get<MisionResumen[]>('/api/misiones'),
  obtener: (idMision: number) =>
    http.get<MisionDetalle>(`/api/misiones/${idMision}`),
  crear: (archivos: File[]) => {
    const form = new FormData();
    archivos.forEach((archivo) =>
      form.append('archivos', archivo, archivo.name),
    );
    return http.post<MisionDetalle>('/api/misiones', form);
  },
  contar: (idMision: number) =>
    http.post<MisionDetalle>(`/api/misiones/${idMision}/contar`),
  cambiarFavorita: (idMision: number, favorita: boolean) =>
    http.put<MisionResumen>(`/api/misiones/${idMision}/favorita`, {
      favorita,
    }),
  guardarConteo: (
    idMision: number,
    idCaptura: number,
    datos: {
      total: number;
      conContenedor: number;
      sinContenedor: number;
      confirmado: boolean;
    },
  ) =>
    http.put<MisionDetalle>(
      `/api/misiones/${idMision}/conteos/${idCaptura}`,
      datos,
    ),
  guardarDetecciones: (
    idMision: number,
    idCaptura: number,
    cajas: CajaCamion[],
  ) =>
    http.put<MisionDetalle>(
      `/api/misiones/${idMision}/conteos/${idCaptura}/detecciones`,
      { cajas },
    ),
  comparar: (
    idMision: number,
    modo: 'anterior' | 'favorita' | 'seleccionada',
    baseId?: number,
    fechaId?: number,
  ) => {
    const params = new URLSearchParams({ modo });
    if (baseId) params.set('baseId', String(baseId));
    if (fechaId) params.set('fechaId', String(fechaId));
    return http.get<ComparacionMision>(
      `/api/misiones/${idMision}/comparar?${params.toString()}`,
    );
  },
  descargarComparacionPdf: async (
    idMision: number,
    modo: 'anterior' | 'favorita' | 'seleccionada',
    baseId?: number,
    fechaId?: number,
  ) => {
    const params = new URLSearchParams({ modo });
    if (baseId) params.set('baseId', String(baseId));
    if (fechaId) params.set('fechaId', String(fechaId));
    const token = localStorage.getItem(TOKEN_KEY);
    const respuesta = await fetch(
      `${API_BASE_URL}/api/misiones/${idMision}/comparar/pdf?${params.toString()}`,
      { headers: token ? { Authorization: `Bearer ${token}` } : undefined },
    );
    if (!respuesta.ok) {
      throw new Error('No fue posible generar el PDF de la misión.');
    }
    return respuesta.blob();
  },
  listarFechasEspeciales: () =>
    http.get<FechaEspecial[]>('/api/misiones/fechas-especiales'),
  crearFechaEspecial: (datos: Omit<FechaEspecial, 'idFecha'>) =>
    http.post<FechaEspecial>('/api/misiones/fechas-especiales', datos),
  eliminarFechaEspecial: (idFecha: number) =>
    http.delete<void>(`/api/misiones/fechas-especiales/${idFecha}`),
};
