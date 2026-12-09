import { http } from './http';

export interface PuntoRuta {
  idFoto: number;
  nombreArchivo: string;
  fechaCaptura: string;
  latitud: number;
  longitud: number;
  altitud: number | null;
  anchoPx: number | null;
  altoPx: number | null;
  url: string | null;
  urlPreview: string | null;
  urlMiniatura: string | null;
  esImagenDron: boolean;
}

export interface UltimoVueloMapa {
  idVuelo: number;
  codigoVuelo: string;
  fechaInicio: string;
  estadoCarga: string;
  idSector: number;
  sectorCodigo: string;
  totalFotografias: number;
  fotografiasConGps: number;
  puntos: PuntoRuta[];
}

export const mapaService = {
  obtenerUltimoVuelo: () =>
    http.get<UltimoVueloMapa>('/api/mapa/ultimo-vuelo'),
  obtenerUltimoVueloPublico: () =>
    http.get<UltimoVueloMapa>('/api/mapa/ultimo-vuelo-publico', {
      auth: false,
    }),
};
