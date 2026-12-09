import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  CalendarDays,
  ChevronRight,
  FileDown,
  GitCompareArrows,
  Loader2,
  Star,
  X,
} from 'lucide-react';
import { ModuloButton } from '@/components/ModuloButton';
import { ModuloHeader } from '@/components/ModuloHeader';
import { RevisionComparacion } from '@/components/RevisionComparacion';
import {
  misionesService,
  type ComparacionCaptura,
  type ComparacionMision,
  type FechaEspecial,
  type MisionDetalle,
  type MisionResumen,
} from '@/services/misiones.service';
import { informesService } from '@/services/reports.service';
import { ui } from '@/utils/SwalService';

type Modo = 'anterior' | 'fecha' | 'favorito';

const MODOS: Array<{
  value: Modo;
  label: string;
  descripcion: string;
}> = [
  {
    value: 'anterior',
    label: 'Vuelo anterior',
    descripcion: 'Compara automáticamente con el lote cargado inmediatamente antes.',
  },
  {
    value: 'fecha',
    label: 'Por fecha',
    descripcion: 'Elige una fecha y luego el lote específico de ese día.',
  },
  {
    value: 'favorito',
    label: 'Por favoritos',
    descripcion: 'Usa un lote o una fecha marcada como favorita.',
  },
];

const fechaLocal = (valor: string) => {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return valor.slice(0, 10);
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(fecha.getDate()).padStart(2, '0')}`;
};

const formatearDia = (valor: string) => {
  const fecha = new Date(`${valor}T12:00:00`);
  return Number.isNaN(fecha.getTime())
    ? valor
    : fecha.toLocaleDateString('es-CL', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
};

const formatearFechaHora = (valor?: string | null) => {
  if (!valor) return 'Sin fecha';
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

const estadoCambio = (estado: string) => {
  if (estado === 'nuevo') {
    return 'border-sky-300 bg-sky-50 text-sky-700';
  }
  if (estado === 'retirado') {
    return 'border-rose-300 bg-rose-50 text-rose-700';
  }
  if (estado === 'movido') {
    return 'border-amber-300 bg-amber-50 text-amber-700';
  }
  return 'border-emerald-300 bg-emerald-50 text-emerald-700';
};

export const Comparador = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [misiones, setMisiones] = useState<MisionResumen[]>([]);
  const [fechas, setFechas] = useState<FechaEspecial[]>([]);
  const [detalleActual, setDetalleActual] = useState<MisionDetalle | null>(null);
  const [idActual, setIdActual] = useState(
    Number(searchParams.get('actual') ?? 0),
  );
  const [modo, setModo] = useState<Modo>('anterior');
  const [fechaSeleccionada, setFechaSeleccionada] = useState('');
  const [baseFechaId, setBaseFechaId] = useState<number | null>(null);
  const [baseFavoritoId, setBaseFavoritoId] = useState<number | null>(null);
  const [comparando, setComparando] = useState(false);
  const [comparacion, setComparacion] = useState<ComparacionMision | null>(
    null,
  );
  const [cargando, setCargando] = useState(true);
  const [cargandoComparacion, setCargandoComparacion] = useState(false);
  const [descargandoPdf, setDescargandoPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imagen, setImagen] = useState<{
    captura: ComparacionCaptura;
    slot: 'A' | 'B';
  } | null>(null);

  useEffect(() => {
    let activo = true;
    Promise.all([
      misionesService.listar(),
      misionesService.listarFechasEspeciales(),
    ])
      .then(([lista, listaFechas]) => {
        if (!activo) return;
        setMisiones(lista);
        setFechas(listaFechas);
      })
      .catch((excepcion) => {
        if (activo) {
          setError(
            excepcion instanceof Error
              ? excepcion.message
              : 'No fue posible cargar los lotes.',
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

  useEffect(() => {
    const query = Number(searchParams.get('actual') ?? 0);
    if (misiones.length === 0) return;

    setIdActual((actual) => {
      if (misiones.some((mision) => mision.idMision === actual)) return actual;
      return (
        misiones.find((mision) => mision.idMision === query)?.idMision ??
        misiones[0].idMision
      );
    });
  }, [misiones, searchParams]);

  useEffect(() => {
    let activo = true;
    if (!idActual) {
      setDetalleActual(null);
      return;
    }
    misionesService
      .obtener(idActual)
      .then((detalle) => {
        if (activo) setDetalleActual(detalle);
      })
      .catch(() => {
        if (activo) setDetalleActual(null);
      });
    return () => {
      activo = false;
    };
  }, [idActual]);

  const misionActual = misiones.find((mision) => mision.idMision === idActual);

  const fechasDisponibles = useMemo(() => {
    const fechas = new Map<string, MisionResumen[]>();
    misiones.forEach((mision) => {
      const fecha = fechaLocal(mision.fechaSubida);
      fechas.set(fecha, [...(fechas.get(fecha) ?? []), mision]);
    });
    return Array.from(fechas.entries()).sort(([a], [b]) =>
      b.localeCompare(a),
    );
  }, [misiones]);

  const lotesDeFecha = useMemo(
    () =>
      fechaSeleccionada
        ? misiones.filter(
            (mision) =>
              fechaLocal(mision.fechaSubida) === fechaSeleccionada &&
              mision.idMision !== idActual,
          )
        : [],
    [misiones, fechaSeleccionada, idActual],
  );

  const favoritos = useMemo(
    () =>
      misiones.filter((mision) => {
        if (mision.idMision === idActual) return false;
        const fecha = fechaLocal(mision.fechaSubida);
        const fechaFavorita = fechas.some(
          (item) => fecha >= item.desde && fecha <= item.hasta,
        );
        return mision.favorita || fechaFavorita;
      }),
    [misiones, fechas, idActual],
  );

  useEffect(() => {
    if (!fechaSeleccionada) {
      setBaseFechaId(null);
      return;
    }
    setBaseFechaId((actual) =>
      actual && lotesDeFecha.some((mision) => mision.idMision === actual)
        ? actual
        : lotesDeFecha[0]?.idMision ?? null,
    );
  }, [fechaSeleccionada, lotesDeFecha]);

  useEffect(() => {
    setBaseFavoritoId((actual) =>
      actual && favoritos.some((mision) => mision.idMision === actual)
        ? actual
        : favoritos[0]?.idMision ?? null,
    );
  }, [favoritos]);

  useEffect(() => {
    setComparando(false);
    setComparacion(null);
  }, [idActual, modo, fechaSeleccionada, baseFechaId, baseFavoritoId]);

  useEffect(() => {
    if (!comparando || !idActual) return;

    const baseId =
      modo === 'fecha'
        ? baseFechaId
        : modo === 'favorito'
          ? baseFavoritoId
          : null;
    if (modo !== 'anterior' && !baseId) return;

    let activo = true;
    setCargandoComparacion(true);
    setError(null);
    setComparacion(null);

    misionesService
      .comparar(
        idActual,
        modo === 'anterior' ? 'anterior' : 'seleccionada',
        baseId ?? undefined,
      )
      .then((resultado) => {
        if (activo) setComparacion(resultado);
      })
      .catch((excepcion) => {
        if (activo) {
          setError(
            excepcion instanceof Error
              ? excepcion.message
              : 'No fue posible comparar los lotes.',
          );
        }
      })
      .finally(() => {
        if (activo) setCargandoComparacion(false);
      });
    return () => {
      activo = false;
    };
  }, [comparando, idActual, modo, baseFechaId, baseFavoritoId]);

  const baseSeleccionada =
    modo === 'fecha'
      ? baseFechaId
      : modo === 'favorito'
        ? baseFavoritoId
        : null;

  const puedeComparar =
    misiones.length >= 2 &&
    (modo === 'anterior' || Boolean(baseSeleccionada));

  const guardarInforme = async (): Promise<boolean> => {
    if (!idActual || !comparacion || descargandoPdf) return false;
    setDescargandoPdf(true);
    setError(null);
    try {
      const informe = await informesService.crearDesdeComparacion(
        idActual,
        modo,
        baseSeleccionada ?? undefined,
      );
      const archivo = await informesService.descargarPdf(informe.idInforme);
      const url = URL.createObjectURL(archivo);
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = `${informe.numero}.pdf`;
      enlace.click();
      URL.revokeObjectURL(url);
      ui.exito(
        'Informe guardado',
        `${informe.numero} quedó disponible en Informes.`,
      );
      navigate('/reportes');
  return true;
    } catch (excepcion) {
      setError(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible guardar el informe.',
      );
      return false;
    } finally {
      setDescargandoPdf(false);
    }
  };

  return (
    <div className="page-fill flex flex-col bg-white/95">
      <ModuloHeader
        icon={GitCompareArrows}
        title="Comparador de lotes"
        actions={
          comparando && comparacion ? (
            <div className="flex flex-wrap gap-2">
              <ModuloButton
                variant="secondary"
                onClick={() => {
                  setComparando(false);
                  setComparacion(null);
                }}
              >
                <ArrowLeft className="h-4 w-4" />
                Cambiar selección
              </ModuloButton>
              <ModuloButton
                onClick={() => void guardarInforme()}
                disabled={descargandoPdf}
              >
                <FileDown className="h-4 w-4" />
                {descargandoPdf ? 'Guardando...' : 'Guardar informe'}
              </ModuloButton>
            </div>
          ) : undefined
        }
      />

      <div className="flex flex-1 flex-col gap-4 p-4 md:p-6">
        {error && (
          <div className="border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        {!comparando ? (
          <section className="space-y-4">
            <div className="border border-slate-200 bg-white p-4 shadow-sm">
              <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
                <div>
                  <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#0F766E]">
                    Lote actual
                  </p>
                  <select
                    value={idActual || ''}
                    onChange={(event) =>
                      setIdActual(Number(event.target.value) || 0)
                    }
                    className="mt-2 w-full border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-[#003B5C] outline-none focus:border-[#0F766E]"
                  >
                    {misiones.map((mision) => (
                      <option key={mision.idMision} value={mision.idMision}>
                        {mision.codigo} - {formatearDia(fechaLocal(mision.fechaSubida))}
                      </option>
                    ))}
                  </select>
                  {misionActual && (
                    <p className="mt-3 text-[10px] font-medium leading-relaxed text-slate-500">
                      Subido {formatearFechaHora(misionActual.fechaSubida)} -{' '}
                      Imágenes {formatearFechaHora(misionActual.fecha)} -{' '}
                      {misionActual.totalFotos} fotos
                    </p>
                  )}
                </div>

                <div>
                  <p className="mb-2 text-right text-[8px] font-black uppercase tracking-wider text-slate-400">
                    Imágenes del lote
                  </p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {detalleActual?.capturas.slice(0, 8).map((captura) => (
                      <div
                        key={captura.idCaptura}
                        className="aspect-[4/3] overflow-hidden bg-[#001a35]"
                        title={captura.capturaNombre}
                      >
                        {captura.previewUrl || captura.imagenUrl ? (
                          <img
                            src={captura.previewUrl ?? captura.imagenUrl ?? ''}
                            alt={captura.capturaNombre}
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center text-[7px] text-white/40">
                            Sin imagen
                          </div>
                        )}
                      </div>
                    ))}
                    {!detalleActual && (
                      <p className="col-span-4 py-4 text-center text-[8px] font-black uppercase tracking-wider text-slate-300">
                        Cargando imágenes...
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="border border-slate-200 bg-white p-4 shadow-sm">
              <div className="grid gap-3 md:grid-cols-3">
                {MODOS.map((opcion) => (
                  <button
                    key={opcion.value}
                    type="button"
                    onClick={() => setModo(opcion.value)}
                    className={`relative flex aspect-square flex-col items-center justify-center gap-4 rounded-2xl border p-5 text-center transition-colors ${
                      modo === opcion.value
                        ? 'border-[#0F766E] bg-[#0F766E] text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-[#0F766E]/40'
                    }`}
                  >
                    <span className="text-lg font-black uppercase leading-tight tracking-tight">
                      {opcion.label}
                    </span>
                    <span className="max-w-[15rem] text-xs font-medium leading-relaxed opacity-80">
                      {opcion.descripcion}
                    </span>
                  </button>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-[8px] font-bold uppercase tracking-wider text-slate-500">
                <span className="font-black text-slate-400">Leyenda de cajas:</span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 border-2 border-emerald-400 bg-emerald-400/10" />
                  Permanece
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 border-2 border-amber-400 bg-amber-400/10" />
                  Movido
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 border-2 border-sky-400 bg-sky-400/10" />
                  Nuevo / manual
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 border-2 border-rose-400 bg-rose-400/10" />
                  Retirado
                </span>
              </div>

              {modo === 'anterior' && (
                <p className="mt-3 text-[10px] font-medium leading-relaxed text-slate-500">
                  Se usará el último vuelo en comparación al vuelo anterior guardado.
                </p>
              )}
            </div>

            {(modo === 'fecha' || modo === 'favorito') && (
              <div className="border border-slate-200 bg-white p-4 shadow-sm">
                {modo === 'fecha' && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="mb-1 flex items-center gap-1.5 text-[8px] font-black uppercase tracking-wider text-slate-400">
                        <CalendarDays className="h-3 w-3" />
                        Fecha de subida del lote base
                      </span>
                      <select
                        value={fechaSeleccionada}
                        onChange={(event) =>
                          setFechaSeleccionada(event.target.value)
                        }
                        className="w-full border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-[#0F766E]"
                      >
                        <option value="">Seleccionar fecha</option>
                        {fechasDisponibles.map(([fecha, lotes]) => (
                          <option key={fecha} value={fecha}>
                            {formatearDia(fecha)} - {lotes.length} lote(s)
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[8px] font-black uppercase tracking-wider text-slate-400">
                        Lote subido esa fecha
                      </span>
                      <select
                        value={baseFechaId ?? ''}
                        onChange={(event) =>
                          setBaseFechaId(
                            event.target.value ? Number(event.target.value) : null,
                          )
                        }
                        disabled={!fechaSeleccionada || lotesDeFecha.length === 0}
                        className="w-full border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-[#0F766E] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <option value="">
                          {fechaSeleccionada
                            ? lotesDeFecha.length === 0
                              ? 'No hay otro lote ese día'
                              : 'Seleccionar lote'
                            : 'Primero elige una fecha'}
                        </option>
                        {lotesDeFecha.map((mision) => (
                          <option key={mision.idMision} value={mision.idMision}>
                            {mision.codigo} - {formatearFechaHora(mision.fechaSubida)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}

                {modo === 'favorito' && (
                  <label className="block">
                    <span className="mb-1 flex items-center gap-1.5 text-[8px] font-black uppercase tracking-wider text-slate-400">
                      <Star className="h-3 w-3 text-amber-500" />
                      Lote o fecha favorita
                    </span>
                    <select
                      value={baseFavoritoId ?? ''}
                      onChange={(event) =>
                        setBaseFavoritoId(
                          event.target.value ? Number(event.target.value) : null,
                        )
                      }
                      disabled={favoritos.length === 0}
                      className="w-full border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-[#0F766E] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <option value="">
                        {favoritos.length === 0
                          ? 'No hay favoritos todavía'
                          : 'Seleccionar favorito'}
                      </option>
                      {favoritos.map((mision) => {
                        const fecha = fechaLocal(mision.fechaSubida);
                        const fechaFavorita = fechas.some(
                          (item) =>
                            fecha >= item.desde && fecha <= item.hasta,
                        );
                        return (
                          <option key={mision.idMision} value={mision.idMision}>
                            {mision.codigo} - {formatearDia(fecha)}
                            {mision.favorita
                              ? ' - lote favorito'
                              : fechaFavorita
                                ? ' - fecha favorita'
                                : ''}
                          </option>
                        );
                      })}
                    </select>
                  </label>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 border border-slate-200 bg-white p-4 shadow-sm">
              <ModuloButton
                onClick={() => setComparando(true)}
                disabled={cargando || !puedeComparar}
              >
                <ChevronRight className="h-4 w-4" />
                Continuar
              </ModuloButton>
              {!puedeComparar && (
                <p className="text-[9px] font-medium text-amber-700">
                  {misiones.length < 2
                    ? 'Necesitas al menos dos lotes para comparar.'
                    : 'Selecciona el lote base que quieres usar.'}
                </p>
              )}
            </div>
          </section>
        ) : cargandoComparacion ? (
          <div className="flex min-h-[360px] items-center justify-center gap-3 border border-slate-200 bg-white">
            <Loader2 className="h-5 w-5 animate-spin text-[#0F766E]" />
            <span className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">
              Comparando lotes...
            </span>
          </div>
        ) : comparacion ? (
          <RevisionComparacion
            comparacion={comparacion}
            guardando={descargandoPdf}
            onGuardarInforme={guardarInforme}
            onClose={() => {
              setComparando(false);
              setComparacion(null);
            }}
          />
        ) : null}
      </div>

      {imagen && (
        <DetalleImagen
          datos={imagen}
          onClose={() => setImagen(null)}
        />
      )}
    </div>
  );
};

const CajasMision = ({
  captura,
  slot,
}: {
  captura: ComparacionCaptura;
  slot: 'A' | 'B';
}) => (
  <div className="pointer-events-none absolute inset-0">
    {captura.cambios.map((cambio, indice) => {
      const caja = slot === 'A' ? cambio.cajaA : cambio.cajaB;
      if (!caja) return null;
      const color =
        cambio.estado === 'nuevo'
          ? 'border-sky-400 bg-sky-400/10'
          : cambio.estado === 'retirado'
            ? 'border-rose-400 bg-rose-400/10'
            : cambio.estado === 'movido'
              ? 'border-amber-400 bg-amber-400/10'
              : 'border-emerald-400 bg-emerald-400/10';
      return (
        <div
          key={`${slot}-${indice}`}
          title={`${cambio.estado} · ${Math.round(caja.confianza * 100)}%`}
          className={`absolute border-2 ${color}`}
          style={{
            left: `${caja.x1 * 100}%`,
            top: `${caja.y1 * 100}%`,
            width: `${Math.max(0.5, (caja.x2 - caja.x1) * 100)}%`,
            height: `${Math.max(0.5, (caja.y2 - caja.y1) * 100)}%`,
          }}
        />
      );
    })}
  </div>
);

const DetalleImagen = ({
  datos,
  onClose,
}: {
  datos: { captura: ComparacionCaptura; slot: 'A' | 'B' };
  onClose: () => void;
}) => {
  const { captura, slot } = datos;
  const url =
    slot === 'A' ? captura.imagenBaseUrl : captura.imagenActualUrl;
  const conteo =
    slot === 'A' ? captura.conteoBase : captura.conteoActual;
  const cambios = captura.cambios.filter((cambio) =>
    slot === 'A' ? cambio.cajaA : cambio.cajaB,
  );

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-[#001a35]/85 p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="max-h-[94vh] w-full max-w-7xl overflow-auto bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div>
            <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#0F766E]">
              Detalle IA · {slot === 'A' ? 'Antes' : 'Ahora'} ·{' '}
              {captura.sectorNombre}
            </p>
            <h3 className="mt-1 text-lg font-black uppercase tracking-tight text-[#003B5C]">
              {captura.capturaNombre}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
            aria-label="Cerrar detalle"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="grid gap-4 p-4 lg:grid-cols-[1fr_320px]">
          <div className="relative overflow-hidden bg-[#001a35]">
            {url ? (
              <img
                src={url}
                alt={captura.capturaNombre}
                className="max-h-[72vh] w-full object-contain"
              />
            ) : (
              <div className="flex h-72 items-center justify-center text-white/40">
                Sin imagen
              </div>
            )}
            <CajasMision captura={captura} slot={slot} />
            <span className="absolute left-3 top-3 rounded-full bg-black/65 px-3 py-1.5 text-[8px] font-black uppercase tracking-wider text-white">
              {slot === 'A' ? 'Imagen antes' : 'Imagen ahora'}
            </span>
          </div>

          <aside className="space-y-3 text-[10px] text-slate-500">
            <div className="border border-slate-200 bg-slate-50 p-3">
              <p className="text-[8px] font-black uppercase tracking-wider text-slate-400">
                Camiones detectados
              </p>
              <p className="mt-1 text-3xl font-black tracking-tighter text-[#003B5C]">
                {conteo?.total ?? '—'}
              </p>
              <p className="mt-1 text-[9px] font-medium">
                {conteo?.modelo ?? 'Sin conteo'}
              </p>
            </div>

            <div className="border border-slate-200 p-3">
              <p className="text-[8px] font-black uppercase tracking-wider text-slate-400">
                Cambios en esta imagen
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="rounded-full bg-emerald-50 px-2 py-1 text-[7px] font-black uppercase tracking-wider text-emerald-700">
                  Nuevos {captura.nuevos}
                </span>
                <span className="rounded-full bg-rose-50 px-2 py-1 text-[7px] font-black uppercase tracking-wider text-rose-700">
                  Retirados {captura.retirados}
                </span>
                <span className="rounded-full bg-amber-50 px-2 py-1 text-[7px] font-black uppercase tracking-wider text-amber-700">
                  Movidos {captura.movidos}
                </span>
                <span className="rounded-full bg-sky-50 px-2 py-1 text-[7px] font-black uppercase tracking-wider text-sky-700">
                  Permanecen {captura.permanecen}
                </span>
              </div>
            </div>

            <div className="max-h-[34vh] space-y-1 overflow-y-auto border border-slate-200 p-2">
              {cambios.length === 0 ? (
                <p className="p-2 text-[9px] font-medium text-slate-400">
                  Sin detecciones en esta imagen.
                </p>
              ) : (
                cambios.map((cambio, indice) => {
                  const caja =
                    slot === 'A' ? cambio.cajaA : cambio.cajaB;
                  if (!caja) return null;
                  return (
                    <div
                      key={`${slot}-${indice}`}
                      className={`flex items-center justify-between gap-2 rounded border px-2 py-1.5 ${estadoCambio(
                        cambio.estado,
                      )}`}
                    >
                      <span className="text-[8px] font-black uppercase tracking-wider">
                        {cambio.estado}
                      </span>
                      <span className="text-[8px] font-bold">
                        {Math.round(caja.confianza * 100)}%
                      </span>
                      {cambio.distancia !== null && (
                        <span className="text-[7px] font-medium opacity-70">
                          {(cambio.distancia * 100).toFixed(1)}%
                        </span>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <p className="text-[9px] font-medium leading-relaxed text-slate-400">
              Las cajas se dibujan sobre el recorte ROI usado por el modelo.
              Colores: verde permanece, ámbar movido, celeste nuevo y rojo
              retirado.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
};
