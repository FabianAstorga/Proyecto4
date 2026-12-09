import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  Eraser,
  ImagePlus,
  MousePointer2,
  Save,
  Undo2,
} from 'lucide-react';
import { ModuloButton } from '@/components/ModuloButton';
import {
  roiService,
  type CapturaRoi,
  type PuntoRoi,
} from '@/services/roi.service';
import { ui } from '@/utils/SwalService';

export const AdministracionRoi = () => {
  const navigate = useNavigate();
  const [capturas, setCapturas] = useState<CapturaRoi[]>([]);
  const [seleccionadaId, setSeleccionadaId] = useState<number | null>(null);
  const [poligonos, setPoligonos] = useState<PuntoRoi[][]>([]);
  const [borrador, setBorrador] = useState<PuntoRoi[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lienzoRef = useRef<HTMLDivElement>(null);

  const cargar = async () => {
    setCargando(true);
    setError(null);
    try {
      const lista = await roiService.listar();
      setCapturas(lista);
      setSeleccionadaId((actual) => actual ?? lista[0]?.idCaptura ?? null);
    } catch (excepcion) {
      setError(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible cargar las capturas estándar.',
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargar();
  }, []);

  const seleccionada = useMemo(
    () => capturas.find((captura) => captura.idCaptura === seleccionadaId),
    [capturas, seleccionadaId],
  );

  useEffect(() => {
    capturas.forEach((captura) => {
      const url = captura.previewUrl ?? captura.imagenUrl;
      if (!url) return;
      const imagen = new Image();
      imagen.decoding = 'async';
      imagen.src = url;
    });
  }, [capturas]);

  useEffect(() => {
    setPoligonos(seleccionada?.poligonos ?? []);
    setBorrador([]);
    setError(null);
    // El ROI local se sincroniza solo al cambiar de captura.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seleccionada?.idCaptura]);

  const seleccionar = (captura: CapturaRoi) => {
    setSeleccionadaId(captura.idCaptura);
  };

  const agregarPunto = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!lienzoRef.current) return;
    const rect = lienzoRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const punto = {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
    setBorrador((actual) => [...actual, punto]);
  };

  const cerrarPoligono = () => {
    if (borrador.length < 3) {
      setError('Un ROI necesita al menos tres puntos.');
      return;
    }
    setPoligonos((actual) => [...actual, borrador]);
    setBorrador([]);
    setError(null);
  };

  const deshacerPunto = () => {
    setBorrador((actual) => actual.slice(0, -1));
  };

  const deshacerPoligono = () => {
    setPoligonos((actual) => actual.slice(0, -1));
  };

  const limpiar = () => {
    setPoligonos([]);
    setBorrador([]);
    setError(null);
  };

  const guardar = async () => {
    if (!seleccionada || guardando) return;
    setGuardando(true);
    setError(null);
    try {
      const actualizada = await roiService.guardarRoi(
        seleccionada.idCaptura,
        poligonos,
      );
      setCapturas((actual) =>
        actual.map((captura) =>
          captura.idCaptura === actualizada.idCaptura ? actualizada : captura,
        ),
      );
      setPoligonos(actualizada.poligonos);

      let detalle =
        'Este ROI se reutilizará en todas las misiones de esta captura.';
      try {
        const resultado = await roiService.recalcular(seleccionada.idCaptura);
        if (resultado.misionesRecalculadas > 0) {
          detalle = `ROI guardado. Se recalcularon ${resultado.misionesRecalculadas} misión(es) con este recorte.`;
        }
      } catch {
        detalle =
          'ROI guardado. No se pudo recalcular automáticamente; usa Recalcular conteo en Lotes.';
      }

      ui.exito('ROI guardado', detalle);
    } catch (excepcion) {
      setError(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible guardar el ROI.',
      );
    } finally {
      setGuardando(false);
    }
  };

  if (cargando) {
    return (
      <div className="border border-slate-200 bg-white px-6 py-14 text-center text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
        Cargando capturas estándar...
      </div>
    );
  }

  return (
    <section className="grid gap-4 xl:grid-cols-[320px_1fr]">
      <div className="border border-slate-200 bg-white shadow-sm">
        <header className="border-b border-slate-200 px-4 py-3">
          <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
            Capturas estándar
          </p>
          <p className="mt-1 text-[10px] font-medium text-slate-400">
            6 sectores fijos · 7 capturas
          </p>
        </header>
        <div className="divide-y divide-slate-100">
          {capturas.map((captura) => {
            const activa = captura.idCaptura === seleccionadaId;
            return (
              <button
                key={captura.idCaptura}
                type="button"
                onClick={() => seleccionar(captura)}
                className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                  activa ? 'bg-teal-50' : 'hover:bg-slate-50'
                }`}
              >
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#0F766E]/10 font-mono text-[10px] font-black text-[#0F766E]">
                  {captura.orden}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[10px] font-black uppercase tracking-wider text-[#003B5C]">
                    {captura.nombre}
                  </span>
                  <span className="mt-0.5 block truncate text-[9px] font-medium text-slate-400">
                    {captura.sectorNombre}
                  </span>
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[7px] font-black uppercase tracking-wider ${
                    captura.poligonos.length > 0
                      ? 'bg-emerald-100 text-emerald-700'
                      : captura.previewUrl || captura.imagenUrl
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {captura.poligonos.length > 0
                    ? 'ROI'
                    : captura.previewUrl || captura.imagenUrl
                      ? 'Pendiente'
                      : 'Sin foto'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <article className="border border-slate-200 bg-white p-4 shadow-sm">
        {!seleccionada ? (
          <p className="py-16 text-center text-sm font-semibold text-slate-400">
            Selecciona una captura.
          </p>
        ) : (
          <>
            <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#0F766E]">
                  {seleccionada.sectorNombre}
                </p>
                <h3 className="mt-1 text-lg font-black uppercase tracking-tight text-[#003B5C]">
                  {seleccionada.nombre}
                </h3>
                <p className="mt-1 text-[9px] font-medium text-slate-400">
                  Captura {seleccionada.orden} · {seleccionada.fotosRequeridas} foto(s) requerida(s)
                  {seleccionada.radioMetros
                    ? ` · geocerca ${seleccionada.radioMetros} m`
                    : ''}
                </p>
              </div>
              {seleccionada.codigoMisionOrigen && (
                <span className="rounded-full bg-sky-50 px-3 py-2 text-[8px] font-black uppercase tracking-wider text-sky-700">
                  Foto de {seleccionada.codigoMisionOrigen}
                </span>
              )}
            </header>

            {error && (
              <div className="mt-3 border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <div className="mt-4">
              {seleccionada.previewUrl || seleccionada.imagenUrl ? (
                <>
                  <div
                    ref={lienzoRef}
                    onClick={agregarPunto}
                    className="relative mx-auto w-full max-w-5xl cursor-crosshair overflow-hidden bg-[#001a35]"
                    style={{
                      aspectRatio:
                        seleccionada.anchoReferencia && seleccionada.altoReferencia
                          ? `${seleccionada.anchoReferencia}/${seleccionada.altoReferencia}`
                          : '4/3',
                    }}
                  >
                    <img
                      src={
                        seleccionada.previewUrl ??
                        seleccionada.imagenUrl ??
                        ''
                      }
                      alt={`Referencia ${seleccionada.nombre}`}
                      className="absolute inset-0 h-full w-full object-fill"
                      draggable={false}
                      loading="eager"
                      decoding="async"
                    />
                    <svg
                      viewBox="0 0 1 1"
                      preserveAspectRatio="none"
                      className="pointer-events-none absolute inset-0 h-full w-full"
                    >
                      {poligonos.map((poligono, indice) => (
                        <polygon
                          key={`roi-${indice}`}
                          points={poligono
                            .map((punto) => `${punto.x},${punto.y}`)
                            .join(' ')}
                          fill="rgba(250, 204, 21, 0.28)"
                          stroke="#FACC15"
                          strokeWidth="0.004"
                        />
                      ))}
                      {borrador.length > 1 && (
                        <polyline
                          points={borrador
                            .map((punto) => `${punto.x},${punto.y}`)
                            .join(' ')}
                          fill="none"
                          stroke="#38BDF8"
                          strokeWidth="0.005"
                          strokeDasharray="0.01 0.008"
                        />
                      )}
                      {borrador.map((punto, indice) => (
                        <circle
                          key={`punto-${indice}`}
                          cx={punto.x}
                          cy={punto.y}
                          r="0.008"
                          fill="#38BDF8"
                          stroke="#ffffff"
                          strokeWidth="0.003"
                        />
                      ))}
                    </svg>
                    <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-[#001a35]/80 px-3 py-1.5 text-[8px] font-black uppercase tracking-wider text-white">
                      Haz clic para dibujar el ROI
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={cerrarPoligono}
                      disabled={borrador.length < 3}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#0F766E] bg-[#0F766E] px-3 py-2 text-[8px] font-black uppercase tracking-wider text-white disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Cerrar polígono
                    </button>
                    <button
                      type="button"
                      onClick={deshacerPunto}
                      disabled={borrador.length === 0}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-2 text-[8px] font-black uppercase tracking-wider text-slate-500 disabled:opacity-40"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      Deshacer punto
                    </button>
                    <button
                      type="button"
                      onClick={deshacerPoligono}
                      disabled={poligonos.length === 0}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-2 text-[8px] font-black uppercase tracking-wider text-slate-500 disabled:opacity-40"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      Deshacer ROI
                    </button>
                    <button
                      type="button"
                      onClick={limpiar}
                      disabled={poligonos.length === 0 && borrador.length === 0}
                      className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-white px-3 py-2 text-[8px] font-black uppercase tracking-wider text-red-600 disabled:opacity-40"
                    >
                      <Eraser className="h-3.5 w-3.5" />
                      Limpiar
                    </button>
                    <ModuloButton
                      onClick={() => void guardar()}
                      disabled={guardando}
                    >
                      <Save className="h-4 w-4" />
                      {guardando ? 'Guardando...' : 'Guardar ROI'}
                    </ModuloButton>
                  </div>

                  <p className="mt-2 flex items-center gap-1.5 text-[9px] font-medium text-slate-400">
                    <MousePointer2 className="h-3.5 w-3.5" />
                    Puedes dibujar varios polígonos. Se guardan normalizados y se reutilizan en todas las misiones de esta captura.
                  </p>
                </>
              ) : (
                <div className="flex min-h-[360px] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 p-8 text-center">
                  <ImagePlus className="h-9 w-9 text-slate-300" />
                  <p className="text-sm font-black uppercase tracking-tight text-[#003B5C]">
                    Falta una foto de misión
                  </p>
                  <p className="max-w-md text-xs font-medium leading-relaxed text-slate-400">
                    Sube primero una misión de vuelo. Las fotos de la misión se usarán como base para dibujar este ROI.
                  </p>
                  <ModuloButton
                    variant="secondary"
                    onClick={() => navigate('/ingesta')}
                  >
                    <ImagePlus className="h-4 w-4" />
                    Ir a Ingesta
                  </ModuloButton>
                </div>
              )}
            </div>
          </>
        )}
      </article>
    </section>
  );
};
