import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeft,
  ChevronRight,
  FileDown,
  Loader2,
  MousePointer2,
  X,
} from 'lucide-react';
import { ModuloButton } from '@/components/ModuloButton';
import {
  misionesService,
  type CajaCamion,
  type CambioCamion,
  type ComparacionCaptura,
  type ComparacionMision,
} from '@/services/misiones.service';
import { ui } from '@/utils/SwalService';

type Lado = 'A' | 'B';

interface RevisionCaptura {
  ocultas: Record<Lado, number[]>;
  agregadas: Record<Lado, CajaCamion[]>;
}

interface RevisionEstado {
  [idCaptura: number]: RevisionCaptura;
}

const revisionVacia = (): RevisionCaptura => ({
  ocultas: { A: [], B: [] },
  agregadas: { A: [], B: [] },
});

const cajaOriginal = (
  cambio: CambioCamion,
  lado: Lado,
): CajaCamion | null => (lado === 'A' ? cambio.cajaA : cambio.cajaB);

const colorEstado = (estado: string) =>
  estado === 'nuevo'
    ? 'border-sky-400 bg-sky-400/10'
    : estado === 'retirado'
      ? 'border-rose-400 bg-rose-400/10'
      : estado === 'movido'
        ? 'border-amber-400 bg-amber-400/10'
        : 'border-emerald-400 bg-emerald-400/10';

const estiloCaja = (caja: CajaCamion) => ({
  left: `${caja.x1 * 100}%`,
  top: `${caja.y1 * 100}%`,
  width: `${Math.max(0.5, (caja.x2 - caja.x1) * 100)}%`,
  height: `${Math.max(0.5, (caja.y2 - caja.y1) * 100)}%`,
});

export const RevisionComparacion = ({
  comparacion,
  guardando,
  onGuardarInforme,
  onClose,
}: {
  comparacion: ComparacionMision;
  guardando: boolean;
  onGuardarInforme: () => Promise<boolean>;
  onClose: () => void;
}) => {
  const [indice, setIndice] = useState(0);
  const [revisiones, setRevisiones] = useState<RevisionEstado>({});
  const [dibujo, setDibujo] = useState<{
    lado: Lado;
    inicio: { x: number; y: number };
    fin: { x: number; y: number };
  } | null>(null);
  const [guardandoCorrecciones, setGuardandoCorrecciones] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const captura = comparacion.capturas[indice];
  const total = comparacion.capturas.length;

  useEffect(() => {
    const urls = comparacion.capturas
      .flatMap((item) => [item.imagenBaseUrl, item.imagenActualUrl])
      .filter((url): url is string => Boolean(url));

    urls.forEach((url) => {
      const imagen = new Image();
      imagen.decoding = 'async';
      imagen.src = url;
    });
  }, [comparacion]);

  useEffect(() => {
    const escuchar = (event: KeyboardEvent) => {
      if (event.key === 'ArrowLeft') {
        setIndice((actual) => Math.max(0, actual - 1));
      }
      if (event.key === 'ArrowRight') {
        setIndice((actual) => Math.min(total - 1, actual + 1));
      }
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', escuchar);
    return () => window.removeEventListener('keydown', escuchar);
  }, [total, onClose]);

  const revision = captura
    ? revisiones[captura.idCaptura] ?? revisionVacia()
    : revisionVacia();

  const actualizarRevision = (
    idCaptura: number,
    actualizador: (actual: RevisionCaptura) => RevisionCaptura,
  ) =>
    setRevisiones((prev) => ({
      ...prev,
      [idCaptura]: actualizador(prev[idCaptura] ?? revisionVacia()),
    }));

  const cajas = (lado: Lado) => {
    if (!captura) return [];
    const ocultas = revision.ocultas[lado];
    const originales = captura.cambios.flatMap((cambio, indiceCambio) => {
      const caja = cajaOriginal(cambio, lado);
      return caja && !ocultas.includes(indiceCambio)
        ? [{ caja, indiceCambio, estado: cambio.estado }]
        : [];
    });
    return [
      ...originales.map((item) => ({ ...item, manual: false })),
      ...revision.agregadas[lado].map((caja, indiceAgregada) => ({
        caja,
        indiceCambio: indiceAgregada,
        estado: 'manual',
        manual: true,
      })),
    ];
  };

  const cajasA = useMemo(() => cajas('A'), [captura, revision]);
  const cajasB = useMemo(() => cajas('B'), [captura, revision]);

  const quitarOAgregar = (
    lado: Lado,
    indiceCambio: number,
    manual: boolean,
  ) => {
    if (!captura) return;
    actualizarRevision(captura.idCaptura, (actual) => {
      if (manual) {
        return {
          ...actual,
          agregadas: {
            ...actual.agregadas,
            [lado]: actual.agregadas[lado].filter(
              (_, indice) => indice !== indiceCambio,
            ),
          },
        };
      }

      const ocultas = actual.ocultas[lado];
      return {
        ...actual,
        ocultas: {
          ...actual.ocultas,
          [lado]: ocultas.includes(indiceCambio)
            ? ocultas.filter((indice) => indice !== indiceCambio)
            : [...ocultas, indiceCambio],
        },
      };
    });
  };

  const iniciarDibujo = (
    lado: Lado,
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const punto = {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
    setDibujo({ lado, inicio: punto, fin: punto });
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moverDibujo = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (!dibujo) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setDibujo((actual) =>
      actual
        ? {
            ...actual,
            fin: {
              x: Math.min(
                1,
                Math.max(0, (event.clientX - rect.left) / rect.width),
              ),
              y: Math.min(
                1,
                Math.max(0, (event.clientY - rect.top) / rect.height),
              ),
            },
          }
        : actual,
    );
  };

  const terminarDibujo = () => {
    if (!dibujo || !captura) return;
    const { lado, inicio, fin } = dibujo;
    const x1 = Math.min(inicio.x, fin.x);
    const x2 = Math.max(inicio.x, fin.x);
    const y1 = Math.min(inicio.y, fin.y);
    const y2 = Math.max(inicio.y, fin.y);

    if (x2 - x1 > 0.012 && y2 - y1 > 0.012) {
      actualizarRevision(captura.idCaptura, (actual) => ({
        ...actual,
        agregadas: {
          ...actual.agregadas,
          [lado]: [
            ...actual.agregadas[lado],
            {
              clase: 'truck',
              confianza: 1,
              x1,
              y1,
              x2,
              y2,
            },
          ],
        },
      }));
    }

    setDibujo(null);
  };

  const guardar = async () => {
    if (guardando || guardandoCorrecciones) return;
    setGuardandoCorrecciones(true);
    setError(null);

    try {
      for (const item of comparacion.capturas) {
        const rev = revisiones[item.idCaptura];
        if (!rev) continue;

        if (rev.ocultas.A.length > 0 || rev.agregadas.A.length > 0) {
          if (!comparacion.idMisionBase) {
            throw new Error(
              'No se puede corregir la imagen base porque el lote no tiene base.',
            );
          }
          await misionesService.guardarDetecciones(
            comparacion.idMisionBase,
            item.idCaptura,
            obtenerCajasFinales(item, rev, 'A'),
          );
        }

        if (rev.ocultas.B.length > 0 || rev.agregadas.B.length > 0) {
          await misionesService.guardarDetecciones(
            comparacion.idMision,
            item.idCaptura,
            obtenerCajasFinales(item, rev, 'B'),
          );
        }
      }

      await onGuardarInforme();
      ui.exito('Revisión guardada', 'El informe fue generado con las correcciones.');
    } catch (excepcion) {
      setError(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible guardar las correcciones.',
      );
    } finally {
      setGuardandoCorrecciones(false);
    }
  };

  if (!captura) return null;

  const dibujoActual = dibujo && dibujo.lado === 'B' ? dibujo : null;
  const dibujoBase = dibujo && dibujo.lado === 'A' ? dibujo : null;

  return createPortal(
    <div className="fixed inset-0 z-[250] flex items-center justify-center bg-slate-900/70 p-3">
      <div className="flex max-h-[94vh] w-full max-w-[1500px] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <header className="flex shrink-0 flex-wrap items-center gap-3 border-b border-slate-200 px-4 py-3">
          <div className="min-w-0">
            <p className="text-[8px] font-black uppercase tracking-[0.18em] text-[#0F766E]">
              Revisión de comparación · {indice + 1} / {total}
            </p>
            <h3 className="mt-1 truncate text-base font-black uppercase tracking-tight text-[#003B5C]">
              {captura.orden}. {captura.capturaNombre}
            </h3>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIndice((actual) => Math.max(0, actual - 1))}
              disabled={indice === 0}
              className="grid h-9 w-9 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 transition-colors hover:border-[#0F766E]/40 disabled:opacity-30"
              aria-label="Comparación anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                setIndice((actual) => Math.min(total - 1, actual + 1))
              }
              disabled={indice === total - 1}
              className="grid h-9 w-9 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 transition-colors hover:border-[#0F766E]/40 disabled:opacity-30"
              aria-label="Comparación siguiente"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                setRevisiones((prev) => ({
                  ...prev,
                  [captura.idCaptura]: revisionVacia(),
                }))
              }
              disabled={
                revision.ocultas.A.length === 0 &&
                revision.ocultas.B.length === 0 &&
                revision.agregadas.A.length === 0 &&
                revision.agregadas.B.length === 0
              }
              className="rounded-full border border-slate-200 bg-white px-3 py-2 text-[8px] font-black uppercase tracking-wider text-slate-500 transition-colors hover:border-[#0F766E]/40 hover:text-[#0F766E] disabled:cursor-not-allowed disabled:opacity-30"
            >
              Restablecer
            </button>
            <ModuloButton
              onClick={() => void guardar()}
              disabled={guardando || guardandoCorrecciones}
            >
              {guardando || guardandoCorrecciones ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FileDown className="h-4 w-4" />
              )}
              {guardando || guardandoCorrecciones
                ? 'Guardando...'
                : 'Guardar informe'}
            </ModuloButton>
            <button
              type="button"
              onClick={onClose}
              className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
              aria-label="Cerrar revisión"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {error && (
            <div className="mb-3 border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            {(['A', 'B'] as Lado[]).map((lado) => {
              const esBase = lado === 'A';
              const url = esBase
                ? captura.imagenBaseUrl
                : captura.imagenActualUrl;
              const lista = esBase ? cajasA : cajasB;
              const propuestas = lista.filter((item) => !item.manual).length;
              const manuales = lista.filter((item) => item.manual).length;
              const conteo = esBase
                ? captura.conteoBase
                : captura.conteoActual;
              const roiAspect =
                conteo?.anchoRoi && conteo.altoRoi
                  ? conteo.anchoRoi / conteo.altoRoi
                  : 4 / 3;
              const imagenAncha = roiAspect >= 4 / 3;
              const dibujoLado = esBase ? dibujoBase : dibujoActual;

              return (
                <section key={lado} className="min-w-0">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-1 text-[8px] font-black uppercase tracking-wider ${
                          esBase
                            ? 'bg-slate-100 text-slate-600'
                            : 'bg-[#0F766E]/10 text-[#0F766E]'
                        }`}
                      >
                        {esBase ? 'Antes' : 'Ahora'}
                      </span>
                      <span className="text-[9px] font-bold text-slate-400">
                        {lista.length} caja(s) - {propuestas} propuesta(s) -{' '}
                        {manuales} manual(es)
                      </span>
                    </div>
                    <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      {lista.length} detectados
                    </span>
                  </div>

                  <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-white">
                    <div
                      className="relative max-h-full max-w-full"
                      style={{
                        aspectRatio: roiAspect,
                        width: imagenAncha ? '100%' : 'auto',
                        height: imagenAncha ? 'auto' : '100%',
                        touchAction: 'none',
                      }}
                      onPointerDown={(event) => iniciarDibujo(lado, event)}
                      onPointerMove={moverDibujo}
                      onPointerUp={terminarDibujo}
                      onPointerCancel={() => setDibujo(null)}
                    >
                      {url ? (
                        <img
                          src={url}
                          alt={captura.capturaNombre}
                          className="absolute inset-0 h-full w-full object-fill"
                          draggable={false}
                          loading="eager"
                          decoding="async"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-sm text-slate-400">
                          Sin imagen
                        </div>
                      )}

                      {lista.map((item) => (
                        <button
                          key={`${lado}-${item.manual ? 'm' : 'o'}-${item.indiceCambio}`}
                          type="button"
                          title="Clic para quitar esta caja"
                          onPointerDown={(event) => event.stopPropagation()}
                          onClick={(event) => {
                            event.stopPropagation();
                            quitarOAgregar(
                              lado,
                              item.indiceCambio,
                              item.manual,
                            );
                          }}
                          className={`absolute border-2 ${
                            item.manual
                              ? 'border-sky-500 bg-sky-500/15'
                              : colorEstado(item.estado)
                          }`}
                          style={estiloCaja(item.caja)}
                        />
                      ))}

                      {dibujoLado && (
                        <div
                          className="pointer-events-none absolute border-2 border-dashed border-sky-500 bg-sky-500/15"
                          style={{
                            left: `${Math.min(
                              dibujoLado.inicio.x,
                              dibujoLado.fin.x,
                            ) * 100}%`,
                            top: `${Math.min(
                              dibujoLado.inicio.y,
                              dibujoLado.fin.y,
                            ) * 100}%`,
                            width: `${Math.abs(
                              dibujoLado.fin.x - dibujoLado.inicio.x,
                            ) * 100}%`,
                            height: `${Math.abs(
                              dibujoLado.fin.y - dibujoLado.inicio.y,
                            ) * 100}%`,
                          }}
                        />
                      )}
                    </div>
                  </div>
                </section>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-[8px] font-black uppercase tracking-wider">
            <span className="rounded-full bg-slate-100 px-2 py-1 text-slate-600">
              Antes {cajasA.length}
            </span>
            <span className="rounded-full bg-[#0F766E]/10 px-2 py-1 text-[#0F766E]">
              Ahora {cajasB.length}
            </span>
            <span className="rounded-full bg-amber-50 px-2 py-1 text-amber-700">
              Diferencia {cajasB.length - cajasA.length}
            </span>
            <span className="ml-auto text-slate-400">
              Propuestas y manuales incluidas
            </span>
          </div>

          <p className="mt-2 flex items-center gap-1.5 text-[9px] font-medium text-slate-400">
            <MousePointer2 className="h-3.5 w-3.5" />
            Haz clic en una caja para quitarla. Arrastra sobre la imagen para
            agregar una caja nueva, horizontal o vertical. Puedes recorrer las
            capturas con las flechas izquierda y derecha.
          </p>
        </div>
      </div>
    </div>,
    document.body,
  );
};

const obtenerCajasFinales = (
  captura: ComparacionCaptura,
  revision: RevisionCaptura,
  lado: Lado,
): CajaCamion[] => {
  const ocultas = revision.ocultas[lado];
  return [
    ...captura.cambios
      .map((cambio, indice) => ({ caja: cajaOriginal(cambio, lado), indice }))
      .filter(
        (
          item,
        ): item is { caja: CajaCamion; indice: number } =>
          item.caja !== null && !ocultas.includes(item.indice),
      )
      .map((item) => item.caja),
    ...revision.agregadas[lado],
  ];
};
