import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  CheckCircle2,
  ClipboardList,
  FileText,
  MapPin,
  Search,
} from 'lucide-react';
import { ModuloHeader } from '@/components/ModuloHeader';
import {
  incidenciasService,
} from '@/services/incidencias.service';
import type { IncidenciaAdmin, InformeAsociado } from '@/services/admin.service';
import { cn } from '@/utils/format';

const ESTADOS = ['Todos', 'Pendiente', 'En Gestión', 'Resuelto'];

const formatearFecha = (valor: string) =>
  new Date(valor).toLocaleString('es-CL', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

const claseEstado = (estado: string) => {
  if (estado === 'Resuelto') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  }
  if (estado === 'En Gestión') {
    return 'border-amber-200 bg-amber-50 text-amber-700';
  }
  return 'border-red-200 bg-red-50 text-red-700';
};

const claseSeveridad = (severidad: string) => {
  if (severidad === 'Alta') return 'bg-red-100 text-red-700';
  if (severidad === 'Baja') return 'bg-emerald-100 text-emerald-700';
  return 'bg-amber-100 text-amber-700';
};

export const Incidencias = () => {
  const navigate = useNavigate();
  const [incidencias, setIncidencias] = useState<IncidenciaAdmin[]>([]);
  const [seleccionadaId, setSeleccionadaId] = useState<number | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [estado, setEstado] = useState('Todos');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;
    incidenciasService
      .listar()
      .then((lista) => {
        if (!activo) return;
        setIncidencias(lista);
        setSeleccionadaId(lista[0]?.idIncidencia ?? null);
      })
      .catch((excepcion) => {
        if (activo) {
          setError(
            excepcion instanceof Error
              ? excepcion.message
              : 'No fue posible cargar las incidencias.',
          );
        }
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, []);

  const filtradas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    return incidencias.filter((incidencia) => {
      const coincideTexto =
        !texto ||
        incidencia.codigoIncidencia.toLowerCase().includes(texto) ||
        incidencia.descripcion.toLowerCase().includes(texto) ||
        incidencia.categoria.toLowerCase().includes(texto) ||
        incidencia.sectorCodigo.toLowerCase().includes(texto);
      const coincideEstado =
        estado === 'Todos' || incidencia.estado === estado;
      return coincideTexto && coincideEstado;
    });
  }, [incidencias, busqueda, estado]);

  const seleccionada = incidencias.find(
    (incidencia) => incidencia.idIncidencia === seleccionadaId,
  );

  return (
    <div className="page-fill flex flex-col bg-white/95">
      <ModuloHeader
        icon={ClipboardList}
        eyebrow="Catastro de terreno"
        title="Incidencias"
        subtitle="Consulta los hallazgos registrados, sus evidencias y los informes en los que fueron incluidos."
      />

      <div className="flex flex-1 p-4 md:p-6">
        <section className="grid min-h-[540px] flex-1 gap-4 xl:grid-cols-[minmax(320px,0.8fr)_1.2fr]">
          <div className="flex min-h-0 flex-col border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
                  Hallazgos registrados
                </p>
                <span className="bg-[#003B5C] px-2 py-1 text-[8px] font-black text-white">
                  {filtradas.length}
                </span>
              </div>
              <label className="relative mt-3 block">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={busqueda}
                  onChange={(event) => setBusqueda(event.target.value)}
                  placeholder="Buscar código, sector o descripción..."
                  className="w-full border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs font-medium text-slate-700 outline-none focus:border-[#0F766E] focus:bg-white"
                />
              </label>
              <select
                value={estado}
                onChange={(event) => setEstado(event.target.value)}
                className="mt-2 w-full border border-slate-200 bg-white px-2.5 py-2 text-[9px] font-black uppercase tracking-wider text-slate-600 outline-none focus:border-[#0F766E]"
              >
                {ESTADOS.map((opcion) => (
                  <option key={opcion} value={opcion}>
                    {opcion}
                  </option>
                ))}
              </select>
            </div>

            {error && (
              <p className="border-b border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
                {error}
              </p>
            )}

            {cargando ? (
              <div className="px-6 py-14 text-center text-[10px] font-black uppercase tracking-wider text-slate-400">
                Cargando incidencias...
              </div>
            ) : filtradas.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <ClipboardList className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-3 text-sm font-black uppercase tracking-tight text-[#003B5C]">
                  No hay incidencias registradas
                </p>
                <p className="mt-2 text-xs font-medium text-slate-400">
                  Las incidencias se crean desde Administración o desde una comparación confirmada.
                </p>
              </div>
            ) : (
              <div className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">
                {filtradas.map((incidencia) => {
                  const activa = incidencia.idIncidencia === seleccionadaId;
                  return (
                    <button
                      key={incidencia.idIncidencia}
                      type="button"
                      onClick={() => setSeleccionadaId(incidencia.idIncidencia)}
                      className={cn(
                        'w-full px-4 py-3 text-left transition-colors hover:bg-sky-50',
                        activa && 'bg-sky-50 shadow-[inset_3px_0_0_#0F766E]',
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[9px] font-black uppercase tracking-wider text-[#0F766E]">
                          {incidencia.codigoIncidencia}
                        </span>
                        <span className={cn('border px-1.5 py-0.5 text-[7px] font-black uppercase tracking-wider', claseEstado(incidencia.estado))}>
                          {incidencia.estado}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] font-bold leading-snug text-[#003B5C]">
                        {incidencia.descripcion}
                      </p>
                      <p className="mt-1 text-[8px] font-bold uppercase tracking-wider text-slate-400">
                        {incidencia.categoria} · {incidencia.sectorCodigo}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex min-h-0 flex-col border border-slate-200 bg-white shadow-sm">
            {!seleccionada ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
                <ClipboardList className="h-9 w-9 text-slate-300" />
                <p className="text-sm font-black uppercase tracking-tight text-[#003B5C]">
                  Selecciona una incidencia
                </p>
                <p className="max-w-sm text-xs font-medium leading-relaxed text-slate-400">
                  Aquí verás su descripción, coordenadas, evidencias fotográficas e informes asociados.
                </p>
              </div>
            ) : (
              <div className="min-h-0 overflow-y-auto">
                <header className="border-b border-slate-200 bg-[#003B5C] px-5 py-4 text-white">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[9px] font-black uppercase tracking-[0.2em] text-[#7DD3FC]">
                        {seleccionada.codigoIncidencia}
                      </p>
                      <h2 className="mt-1 text-xl font-black uppercase tracking-tight">
                        {seleccionada.categoria}
                      </h2>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={cn('px-2 py-1 text-[8px] font-black uppercase tracking-wider', claseSeveridad(seleccionada.severidad))}>
                        {seleccionada.severidad}
                      </span>
                      <span className={cn('border px-2 py-1 text-[8px] font-black uppercase tracking-wider', claseEstado(seleccionada.estado))}>
                        {seleccionada.estado}
                      </span>
                    </div>
                  </div>
                </header>

                <div className="space-y-5 p-5">
                  <p className="text-sm font-medium leading-relaxed text-slate-700">
                    {seleccionada.descripcion}
                  </p>

                  <div className="grid gap-2 border-y border-slate-100 py-4 text-[10px] sm:grid-cols-2">
                    <Dato icon={MapPin} etiqueta="Sector" valor={seleccionada.sectorCodigo} />
                    <Dato
                      icon={Calendar}
                      etiqueta="Fecha"
                      valor={formatearFecha(seleccionada.fecha)}
                    />
                    <Dato
                      icon={MapPin}
                      etiqueta="Coordenadas"
                      valor={
                        seleccionada.latitud != null && seleccionada.longitud != null
                          ? `${seleccionada.latitud.toFixed(6)}, ${seleccionada.longitud.toFixed(6)}`
                          : 'Sin coordenadas'
                      }
                    />
                    <Dato
                      icon={FileText}
                      etiqueta="Informes asociados"
                      valor={String(seleccionada.informes?.length ?? 0)}
                    />
                  </div>

                  <section>
                    <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
                      Evidencias fotográficas
                    </p>
                    {seleccionada.evidencias.length === 0 ? (
                      <p className="mt-2 text-xs font-medium text-slate-400">
                        Esta incidencia no tiene fotografías asociadas.
                      </p>
                    ) : (
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        {seleccionada.evidencias.map((evidencia) => {
                          const url =
                            evidencia.urlPreview ??
                            evidencia.urlMiniatura ??
                            evidencia.url;
                          return (
                            <a
                              key={`${evidencia.idFoto}-${evidencia.orden}`}
                              href={evidencia.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="group overflow-hidden border border-slate-200 bg-slate-50"
                            >
                              <img
                                src={url}
                                alt={evidencia.nombreArchivo}
                                className="h-36 w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                                loading="lazy"
                              />
                              <span className="block truncate px-2.5 py-2 text-[8px] font-bold uppercase tracking-wider text-slate-500">
                                {evidencia.nombreArchivo}
                              </span>
                            </a>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  <section className="border-t border-slate-100 pt-4">
                    <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
                      Informes asociados
                    </p>
                    {(seleccionada.informes?.length ?? 0) === 0 ? (
                      <p className="mt-2 text-xs font-medium text-slate-400">
                        Esta incidencia todavía no ha sido incluida en un informe.
                      </p>
                    ) : (
                      <div className="mt-2 space-y-2">
                        {seleccionada.informes.map((informe) => (
                          <InformeAsociadoFila
                            key={informe.idInforme}
                            informe={informe}
                            onOpen={() =>
                              navigate('/reportes', {
                                state: { abrirInforme: informe.idInforme },
                              })
                            }
                          />
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="border-t border-slate-100 pt-4">
                    <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
                      Historial de estados
                    </p>
                    {seleccionada.historial.length === 0 ? (
                      <p className="mt-2 text-xs font-medium text-slate-400">
                        Sin cambios de estado registrados.
                      </p>
                    ) : (
                      <ol className="mt-3 space-y-3">
                        {seleccionada.historial.map((evento, index) => (
                          <li key={`${evento.fechaCambio}-${index}`} className="flex gap-3">
                            <span className="mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#0F766E]/10 text-[#0F766E]">
                              <CheckCircle2 className="h-3 w-3" />
                            </span>
                            <div>
                              <p className="text-[10px] font-bold text-slate-600">
                                {evento.estadoAnterior ?? 'Creación'} → {evento.estadoNuevo}
                              </p>
                              <p className="mt-0.5 text-[8px] font-medium uppercase tracking-wider text-slate-400">
                                {formatearFecha(evento.fechaCambio)}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ol>
                    )}
                  </section>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

const Dato = ({
  icon: Icon,
  etiqueta,
  valor,
}: {
  icon: typeof MapPin;
  etiqueta: string;
  valor: string;
}) => (
  <p className="flex items-center gap-2 text-slate-500">
    <Icon className="h-3.5 w-3.5 shrink-0 text-[#0EA5E9]" />
    <span className="font-black uppercase tracking-wider">{etiqueta}:</span>
    <span className="min-w-0 truncate font-semibold text-slate-700">{valor}</span>
  </p>
);

const InformeAsociadoFila = ({
  informe,
  onOpen,
}: {
  informe: InformeAsociado;
  onOpen: () => void;
}) => (
  <button
    type="button"
    onClick={onOpen}
    className="flex w-full items-center justify-between gap-3 border border-slate-200 bg-slate-50 px-3 py-2 text-left transition-colors hover:border-[#0F766E]/40 hover:bg-white"
  >
    <span className="min-w-0">
      <span className="block text-[9px] font-black uppercase tracking-wider text-[#003B5C]">
        {informe.numero}
      </span>
      <span className="mt-0.5 block text-[8px] font-medium uppercase tracking-wider text-slate-400">
        {formatearFecha(informe.creadoEn)}
      </span>
    </span>
    <span className="shrink-0 text-[8px] font-black uppercase tracking-wider text-[#0F766E]">
      Ver informe →
    </span>
  </button>
);
