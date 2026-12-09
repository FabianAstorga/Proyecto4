import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  FolderOpen,
  Images,
  Loader2,
  RefreshCw,
  Search,
  Star,
  X,
} from 'lucide-react';
import { ModuloButton } from '@/components/ModuloButton';
import { ModuloHeader } from '@/components/ModuloHeader';
import {
  misionesService,
  type FechaEspecial,
  type MisionCaptura,
  type MisionDetalle,
  type MisionResumen,
} from '@/services/misiones.service';
import { ui } from '@/utils/SwalService';

type Filtro = 'todos' | 'favoritos';

const fechaLocal = (valor: string) => {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return valor.slice(0, 10);
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(fecha.getDate()).padStart(2, '0')}`;
};

const formatearDia = (fecha: string) => {
  const valor = new Date(`${fecha}T12:00:00`);
  return Number.isNaN(valor.getTime())
    ? fecha
    : valor.toLocaleDateString('es-CL', {
        weekday: 'long',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });
};

const formatearFechaHora = (valor: string) => {
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime())
    ? valor
    : fecha.toLocaleString('es-CL', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
};

export const Lotes = () => {
  const navigate = useNavigate();
  const [misiones, setMisiones] = useState<MisionResumen[]>([]);
  const [fechas, setFechas] = useState<FechaEspecial[]>([]);
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [busqueda, setBusqueda] = useState('');
  const [expandida, setExpandida] = useState<number | null>(null);
  const [detalle, setDetalle] = useState<MisionDetalle | null>(null);
  const [imagen, setImagen] = useState<{
    captura: MisionCaptura;
    lote: MisionResumen;
  } | null>(null);
  const [cargando, setCargando] = useState(true);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [procesando, setProcesando] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const cargar = async () => {
    setCargando(true);
    setError(null);
    try {
      const [lista, listaFechas] = await Promise.all([
        misionesService.listar(),
        misionesService.listarFechasEspeciales(),
      ]);
      setMisiones(lista);
      setFechas(listaFechas);
    } catch (excepcion) {
      setError(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible cargar los lotes.',
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargar();
  }, []);

  const grupos = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();
    const filtradas = misiones.filter((mision) => {
      const fecha = fechaLocal(mision.fechaSubida);
      const fechaFavorita = fechas.some(
        (item) => fecha >= item.desde && fecha <= item.hasta,
      );
      if (filtro === 'favoritos' && !mision.favorita && !fechaFavorita) {
        return false;
      }
      if (!texto) return true;
      return (
        mision.codigo.toLowerCase().includes(texto) ||
        fecha.includes(texto) ||
        fechaLocal(mision.fecha).includes(texto)
      );
    });

    const porFecha = new Map<string, MisionResumen[]>();
    filtradas.forEach((mision) => {
      const fecha = fechaLocal(mision.fechaSubida);
      const lista = porFecha.get(fecha) ?? [];
      lista.push(mision);
      porFecha.set(fecha, lista);
    });

    return Array.from(porFecha.entries()).sort(([a], [b]) =>
      b.localeCompare(a),
    );
  }, [misiones, fechas, filtro, busqueda]);

  const fechaFavorita = (fecha: string) =>
    fechas.find((item) => fecha >= item.desde && fecha <= item.hasta);

  const alternarFechaFavorita = async (fecha: string) => {
    setError(null);
    try {
      const actual = fechaFavorita(fecha);
      if (actual) {
        await misionesService.eliminarFechaEspecial(actual.idFecha);
      } else {
        await misionesService.crearFechaEspecial({
          nombre: 'Fecha favorita',
          desde: fecha,
          hasta: fecha,
          color: '#F59E0B',
          notas: 'Marcada desde el gestor de lotes.',
        });
      }
      setFechas(await misionesService.listarFechasEspeciales());
      ui.exito(
        actual ? 'Fecha quitada de favoritos' : 'Fecha marcada como favorita',
      );
    } catch (excepcion) {
      setError(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible actualizar la fecha favorita.',
      );
    }
  };

  const alternarFavorita = async (mision: MisionResumen) => {
    setProcesando(mision.idMision);
    setError(null);
    try {
      const actualizada = await misionesService.cambiarFavorita(
        mision.idMision,
        !mision.favorita,
      );
      setMisiones((actual) =>
        actual.map((item) =>
          item.idMision === actualizada.idMision ? actualizada : item,
        ),
      );
    } catch (excepcion) {
      setError(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible actualizar el favorito.',
      );
    } finally {
      setProcesando(null);
    }
  };

  const verFotos = async (mision: MisionResumen) => {
    if (expandida === mision.idMision) {
      setExpandida(null);
      setDetalle(null);
      return;
    }

    setExpandida(mision.idMision);
    if (detalle?.idMision === mision.idMision) return;

    setCargandoDetalle(true);
    setError(null);
    try {
      setDetalle(await misionesService.obtener(mision.idMision));
    } catch (excepcion) {
      setError(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible cargar las fotos del lote.',
      );
      setExpandida(null);
    } finally {
      setCargandoDetalle(false);
    }
  };

  return (
    <div className="page-fill flex flex-col bg-white/95">
      <ModuloHeader
        icon={FolderOpen}
        title="Gestor de lotes"
        actions={
          <ModuloButton
            variant="secondary"
            className="h-10 w-10 !rounded-full !border-slate-300/70 !bg-slate-200/70 !px-0 !text-slate-500 hover:!bg-slate-300/80"
            onClick={() => void cargar()}
            aria-label="Actualizar lotes"
            title="Actualizar lotes"
          >
            <RefreshCw className={`h-4 w-4 text-slate-500 ${cargando ? 'animate-spin' : ''}`} />
          </ModuloButton>
        }
      />

      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        {error && (
          <div className="border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <section className="flex flex-wrap items-center gap-3 border border-slate-200 bg-white p-3 shadow-sm">
          <div className="flex rounded-full border border-slate-200 bg-slate-50 p-1">
            {(
              [
                ['todos', 'Todos'],
                ['favoritos', 'Favoritos'],
              ] as Array<[Filtro, string]>
            ).map(([valor, etiqueta]) => (
              <button
                key={valor}
                type="button"
                onClick={() => setFiltro(valor)}
                className={`rounded-full px-4 py-2 text-[8px] font-black uppercase tracking-wider transition-colors ${
                  filtro === valor
                    ? 'bg-[#0F766E] text-white'
                    : 'text-slate-500 hover:text-[#0F766E]'
                }`}
              >
                {etiqueta}
              </button>
            ))}
          </div>

          <label className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={busqueda}
              onChange={(event) => setBusqueda(event.target.value)}
              placeholder="Buscar por fecha o código de lote..."
              className="w-full border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs font-medium text-slate-700 outline-none focus:border-[#0F766E] focus:bg-white"
            />
          </label>
        </section>

        {cargando ? (
          <div className="flex min-h-[360px] items-center justify-center gap-3 border border-slate-200 bg-white">
            <Loader2 className="h-5 w-5 animate-spin text-[#0F766E]" />
            <span className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">
              Cargando lotes...
            </span>
          </div>
        ) : grupos.length === 0 ? (
          <div className="flex min-h-[360px] flex-col items-center justify-center gap-3 border border-slate-200 bg-slate-50 p-8 text-center">
            <FolderOpen className="h-9 w-9 text-slate-300" />
            <p className="text-sm font-black uppercase tracking-tight text-[#003B5C]">
              {misiones.length === 0
                ? 'Aún no hay lotes ingestados'
                : 'No hay lotes que coincidan con el filtro'}
            </p>
            <p className="max-w-md text-xs font-medium leading-relaxed text-slate-400">
              {misiones.length === 0
                ? 'Sube el primer lote desde Ingesta para comenzar.'
                : 'Prueba con otro texto o cambia el filtro de favoritos.'}
            </p>
            {misiones.length === 0 && (
              <ModuloButton onClick={() => navigate('/ingesta')}>
                <Images className="h-4 w-4" />
                Ir a Ingesta
              </ModuloButton>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {grupos.map(([fecha, lotes]) => {
              const favorita = fechaFavorita(fecha);
              return (
                <section key={fecha}>
                  <header className="flex flex-wrap items-center gap-3 border-b border-slate-200 pb-2">
                    <CalendarDays className="h-4 w-4 text-[#0F766E]" />
                    <h2 className="text-sm font-black uppercase tracking-tight text-[#003B5C]">
                      {formatearDia(fecha)}
                    </h2>
                    <span className="rounded-full bg-slate-100 px-2 py-1 text-[8px] font-black uppercase tracking-wider text-slate-500">
                      {lotes.length} lote(s)
                    </span>
                    <button
                      type="button"
                      onClick={() => void alternarFechaFavorita(fecha)}
                      className={`ml-auto inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[8px] font-black uppercase tracking-wider transition-colors ${
                        favorita
                          ? 'border-amber-300 bg-amber-50 text-amber-700'
                          : 'border-slate-200 bg-white text-slate-500 hover:border-amber-300 hover:text-amber-700'
                      }`}
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${
                          favorita ? 'fill-amber-400 text-amber-500' : ''
                        }`}
                      />
                      {favorita ? 'Fecha favorita' : 'Marcar fecha favorita'}
                    </button>
                  </header>

                  <div className="mt-3 grid gap-3 lg:grid-cols-2">
                    {lotes.map((mision) => {
                      const esFechaFavorita = Boolean(
                        fechaFavorita(fechaLocal(mision.fechaSubida)),
                      );
                      return (
                      <article
                        key={mision.idMision}
                        onClick={() => void verFotos(mision)}
                        className="cursor-pointer overflow-hidden border border-slate-200 bg-white shadow-sm transition-colors hover:border-[#0F766E]/40"
                      >
                        <div className="flex items-start justify-between gap-3 p-4">
                          <div className="min-w-0">
                            <p className="text-[9px] font-black uppercase tracking-[0.16em] text-[#0F766E]">
                              Subido {formatearFechaHora(mision.fechaSubida)} - {mision.totalFotos}{' '}
                              fotos
                            </p>
                            <p className="mt-1 text-[9px] font-semibold text-slate-500">
                              Imágenes {formatearFechaHora(mision.fecha)}
                            </p>
                            <h3 className="mt-1 truncate text-sm font-black uppercase tracking-tight text-[#003B5C]">
                              {mision.codigo}
                            </h3>
                            <div className="mt-2 flex flex-wrap items-center gap-2">
                              {mision.favorita && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-[7px] font-black uppercase tracking-wider text-amber-700">
                                  <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                                  Favorito
                                </span>
                              )}
                              {!mision.favorita && esFechaFavorita && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-[7px] font-black uppercase tracking-wider text-amber-700">
                                  <Star className="h-3 w-3 fill-amber-400 text-amber-500" />
                                  Fecha favorita
                                </span>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              void alternarFavorita(mision);
                            }}
                            disabled={procesando === mision.idMision}
                            aria-label={
                              mision.favorita
                                ? 'Quitar de favoritos'
                                : 'Marcar como favorito'
                            }
                            className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border transition-colors ${
                              mision.favorita
                                ? 'border-amber-300 bg-amber-50 text-amber-600'
                                : 'border-slate-200 bg-white text-slate-300 hover:border-amber-300 hover:text-amber-500'
                            }`}
                          >
                            {procesando === mision.idMision ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Star
                                className={`h-4 w-4 ${
                                  mision.favorita ? 'fill-amber-400' : ''
                                }`}
                              />
                            )}
                          </button>
                        </div>

                        <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-2 text-[8px] font-bold uppercase tracking-wider text-slate-400">
                          {expandida === mision.idMision
                            ? 'Clic en una imagen para ampliarla'
                            : 'Clic en el lote para ver sus imágenes'}
                        </div>

                        {expandida === mision.idMision && (
                          <div className="border-t border-slate-100 p-3">
                            {cargandoDetalle ? (
                              <div className="flex items-center justify-center gap-2 py-8 text-[9px] font-black uppercase tracking-wider text-slate-400">
                                <Loader2 className="h-4 w-4 animate-spin text-[#0F766E]" />
                                Cargando fotos...
                              </div>
                            ) : detalle?.idMision === mision.idMision ? (
                              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                                {detalle.capturas.map((captura) => (
                                  <button
                                    key={captura.idCaptura}
                                    type="button"
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      setImagen({ captura, lote: mision });
                                    }}
                                    className="group relative aspect-[4/3] overflow-hidden border border-slate-200 bg-[#001a35] text-left"
                                  >
                                    {captura.previewUrl || captura.imagenUrl ? (
                                      <img
                                        src={
                                          captura.previewUrl ??
                                          captura.imagenUrl ??
                                          ''
                                        }
                                        alt={captura.capturaNombre}
                                        className="h-full w-full object-cover transition-transform group-hover:scale-105"
                                        loading="lazy"
                                      />
                                    ) : (
                                      <div className="flex h-full items-center justify-center text-white/30">
                                        <Images className="h-6 w-6" />
                                      </div>
                                    )}
                                    <span className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-2 py-1 text-[7px] font-black uppercase tracking-wider text-white">
                                      {captura.orden}. {captura.capturaNombre}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            ) : null}
                          </div>
                        )}
                      </article>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      {imagen &&
        createPortal(
          <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setImagen(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <div>
                <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#0F766E]">
                  {imagen.lote.codigo} · {imagen.captura.sectorNombre}
                </p>
                <h3 className="mt-1 text-lg font-black uppercase tracking-tight text-[#003B5C]">
                  {imagen.captura.orden}. {imagen.captura.capturaNombre}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setImagen(null)}
                className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
                aria-label="Cerrar imagen"
              >
                <X className="h-4 w-4" />
              </button>
            </header>
            <div className="flex min-h-0 flex-1 items-center justify-center bg-white p-4">
              {imagen.captura.previewUrl || imagen.captura.imagenUrl ? (
                <img
                  src={
                    imagen.captura.previewUrl ??
                    imagen.captura.imagenUrl ??
                    ''
                  }
                  alt={imagen.captura.capturaNombre}
                  className="w-auto max-w-full object-contain"
                  style={{ maxHeight: 'calc(90vh - 110px)' }}
                />
              ) : (
                <div className="flex h-72 items-center justify-center text-slate-400">
                  Sin imagen
                </div>
              )}
            </div>
          </div>
        </div>,
          document.body,
        )}
    </div>
  );
};
