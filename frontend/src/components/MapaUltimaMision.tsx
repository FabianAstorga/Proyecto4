import { useEffect, useRef, useState } from 'react';
import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, RefreshCw } from 'lucide-react';
import { ModuloButton } from '@/components/ModuloButton';
import {
  mapaService,
  type PuntoRuta,
  type UltimoVueloMapa,
} from '@/services/mapa.service';
import { cn } from '@/utils/format';

const CENTRO_ZEAP: L.LatLngExpression = [-18.4805, -70.2995];
const GOOGLE_SATELLITE =
  'https://{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}';

const formatearHora = (valor: string) => {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return '--:--:--';
  return fecha.toLocaleTimeString('es-CL', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
};

const escaparHtml = (valor: string) =>
  valor
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');

const contenidoPopup = (punto: PuntoRuta, indice: number, total: number) => {
  const urlImagen = punto.urlPreview ?? punto.urlMiniatura ?? punto.url;

  return `
  <div style="min-width:220px;max-width:320px;font-family:Arial,sans-serif;color:#0f2740">
    ${
      urlImagen
        ? `<a href="${escaparHtml(punto.url ?? urlImagen)}" target="_blank" rel="noopener noreferrer" style="display:block;margin-bottom:10px;background:#0b2336;overflow:hidden">
             <img src="${escaparHtml(urlImagen)}" alt="${escaparHtml(punto.nombreArchivo)}" style="display:block;width:100%;height:190px;object-fit:cover" loading="lazy" />
           </a>`
        : ''
    }
    <div style="font-size:10px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:#0f766e">
      Punto ${indice + 1} de ${total}
    </div>
    <div style="margin-top:4px;font-size:12px;font-weight:800;word-break:break-word">
      ${escaparHtml(punto.nombreArchivo)}
    </div>
    <div style="margin-top:8px;font-size:11px;line-height:1.55">
      <strong>Hora:</strong> ${formatearHora(punto.fechaCaptura)}<br>
      <strong>Coordenadas:</strong> ${punto.latitud.toFixed(6)}, ${punto.longitud.toFixed(6)}
      ${
        punto.altitud !== null
          ? `<br><strong>Altitud:</strong> ${punto.altitud.toFixed(2)} m`
          : ''
      }
    </div>
    ${
      punto.url
        ? `<a href="${escaparHtml(punto.url)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:9px;font-size:9px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#0f766e;text-decoration:none">
             Abrir imagen original
           </a>`
        : ''
    }
  </div>
`;
};

export const MapaUltimaMision = ({
  publico = false,
  className,
}: {
  publico?: boolean;
  className?: string;
}) => {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  const [vuelo, setVuelo] = useState<UltimoVueloMapa | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    if (!mapRef.current || mapInstance.current) return;

    const map = L.map(mapRef.current, {
      center: CENTRO_ZEAP,
      zoom: 15,
      zoomControl: true,
      attributionControl: true,
      preferCanvas: false,
      // La rueda queda para desplazar la página; el mapa se controla con +/-
      scrollWheelZoom: false,
    });

    L.tileLayer(GOOGLE_SATELLITE, {
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
      maxZoom: 21,
      maxNativeZoom: 20,
      attribution: 'Imágenes satelitales © Google',
    }).addTo(map);

    L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapInstance.current = map;

    window.setTimeout(() => map.invalidateSize(), 250);

    return () => {
      map.remove();
      mapInstance.current = null;
      layerRef.current = null;
    };
  }, []);

  useEffect(() => {
    let activo = true;
    setCargando(true);
    setError(null);

    const peticion = publico
      ? mapaService.obtenerUltimoVueloPublico()
      : mapaService.obtenerUltimoVuelo();

    peticion
      .then((resultado) => {
        if (activo) setVuelo(resultado);
      })
      .catch((excepcion: unknown) => {
        if (!activo) return;
        const mensaje =
          excepcion instanceof Error
            ? excepcion.message
            : 'No fue posible cargar el último lote.';
        setVuelo(null);
        setError(
          mensaje.includes('404')
            ? 'No hay lotes con fotografías georreferenciadas.'
            : mensaje,
        );
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, [publico, recarga]);

  useEffect(() => {
    const map = mapInstance.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const puntos = vuelo?.puntos ?? [];

    if (puntos.length === 0) {
      map.setView(CENTRO_ZEAP, 15);
      return;
    }

    const latlngs = puntos.map(
      (punto) => [punto.latitud, punto.longitud] as L.LatLngTuple,
    );

    L.polyline(latlngs, {
      color: '#FACC15',
      weight: 4,
      opacity: 0.95,
      dashArray: '10 7',
      lineCap: 'round',
    }).addTo(layer);

    const mostrarTiempoPermanente = puntos.length <= 12;

    puntos.forEach((punto, indice) => {
      const marker = L.circleMarker([punto.latitud, punto.longitud], {
        radius: 7,
        color: '#92400E',
        weight: 2,
        fillColor: '#FACC15',
        fillOpacity: 1,
      });

      marker.bindPopup(contenidoPopup(punto, indice, puntos.length), {
        maxWidth: 340,
        className: 'epa-map-popup',
      });

      marker.bindTooltip(
        mostrarTiempoPermanente
          ? `${indice + 1} · ${formatearHora(punto.fechaCaptura)}`
          : `${indice + 1}`,
        {
          permanent: true,
          direction: 'top',
          offset: [0, -8],
          className: 'epa-map-label',
        },
      );

      marker.addTo(layer);
    });

    if (latlngs.length === 1) {
      map.setView(latlngs[0], 18);
    } else {
      map.fitBounds(L.latLngBounds(latlngs), {
        padding: [42, 42],
        maxZoom: 18,
      });
    }
  }, [vuelo]);

  const puntos = vuelo?.puntos ?? [];

  return (
    <section
      className={cn(
        'relative flex min-h-[520px] flex-1 flex-col overflow-hidden bg-slate-100',
        className,
      )}
    >
      <div ref={mapRef} className="absolute inset-0 z-0" />

      <ModuloButton
        variant="secondary"
        className="absolute right-4 top-4 z-[500] h-10 w-10 !rounded-full !border-slate-300/70 !bg-slate-200/80 !px-0 !text-slate-500 hover:!bg-slate-300/90"
        onClick={() => setRecarga((valor) => valor + 1)}
        disabled={cargando}
        aria-label="Actualizar ruta de vuelo"
        title="Actualizar ruta de vuelo"
      >
        <RefreshCw className={`h-4 w-4 text-slate-500 ${cargando ? 'animate-spin' : ''}`} />
      </ModuloButton>

      {!cargando && puntos.length === 0 && (
        <div className="absolute inset-0 z-[450] flex items-center justify-center bg-[#002B45]/55 p-6 backdrop-blur-[2px]">
          <div className="max-w-sm border border-white/15 bg-white px-6 py-5 text-center shadow-2xl">
            <MapPin className="mx-auto h-7 w-7 text-[#0F766E]" />
            <p className="mt-3 text-sm font-black uppercase tracking-tight text-[#003B5C]">
              Sin puntos georreferenciados
            </p>
            <p className="mt-2 text-xs font-medium leading-relaxed text-slate-500">
              {error ??
                'El último lote no contiene fotografías con coordenadas GPS. Ingesta una captura DJI con metadatos para visualizar el recorrido.'}
            </p>
          </div>
        </div>
      )}

      {cargando && (
        <div className="absolute inset-0 z-[450] flex items-center justify-center bg-[#002B45]/45">
          <div className="flex items-center gap-2 border border-white/20 bg-[#003B5C] px-4 py-3 text-[9px] font-black uppercase tracking-[0.16em] text-white">
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            Cargando último lote
          </div>
        </div>
      )}
    </section>
  );
};
