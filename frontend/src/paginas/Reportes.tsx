import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Calendar,
  CheckCircle2,
  FilePlus2,
  FileText,
  MapPin,
  X,
} from 'lucide-react';
import { ModuloButton } from '@/components/ModuloButton';
import { ModuloHeader } from '@/components/ModuloHeader';
import {
  informesService,
  type InformeDetalle,
  type InformeResumen,
} from '@/services/reports.service';

export const Reportes = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [informes, setInformes] = useState<InformeResumen[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detalle, setDetalle] = useState<InformeDetalle | null>(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);

  useEffect(() => {
    let activo = true;
    informesService
      .listar()
      .then((lista) => {
        if (activo) setInformes(lista);
      })
      .catch((excepcion) => {
        if (activo) {
          setError(
            excepcion instanceof Error
              ? excepcion.message
              : 'No fue posible cargar los informes.',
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
    const id = (location.state as { abrirInforme?: number } | null)?.abrirInforme;
    if (id) void abrirDetalle(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  const abrirDetalle = async (idInforme: number) => {
    setCargandoDetalle(true);
    setError(null);
    try {
      setDetalle(await informesService.obtener(idInforme));
    } catch (excepcion) {
      setError(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible abrir el informe.',
      );
    } finally {
      setCargandoDetalle(false);
    }
  };

  return (
    <div className="min-h-full bg-white/95">
      <ModuloHeader
        icon={FileText}
        title="Informes"
        subtitle="Consulta los informes generados y abre su detalle sin salir de la bandeja."
      />

      <div className="p-4 md:p-6">
        <section className="border border-slate-200 bg-white shadow-sm">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
                Bandeja de informes
              </p>
              <p className="mt-1 text-[10px] font-medium text-slate-400">
                Los informes se generan desde el comparador o desde YOLO usando el formulario base.
              </p>
            </div>
            <ModuloButton onClick={() => navigate('/reportes/nuevo')}>
              <FilePlus2 className="h-4 w-4" />
              Formulario base
            </ModuloButton>
          </header>

          {error && (
            <div className="border-b border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {cargando ? (
            <div className="px-6 py-14 text-center text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
              Cargando informes...
            </div>
          ) : informes.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <p className="text-sm font-black uppercase tracking-tight text-[#003B5C]">
                Aún no hay informes generados
              </p>
              <p className="mx-auto mt-2 max-w-md text-xs font-medium leading-relaxed text-slate-400">
                Primero guarda el formulario base y luego genera un informe desde el comparador o YOLO.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {informes.map((informe) => (
                <button
                  key={informe.idInforme}
                  type="button"
                  onClick={() => void abrirDetalle(informe.idInforme)}
                  className="group grid w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-sky-50 hover:shadow-[inset_3px_0_0_#0F766E] md:grid-cols-[100px_1fr_auto]"
                >
                  <div className="flex items-center gap-2 md:block">
                    <span className="text-[9px] font-black uppercase tracking-[0.14em] text-[#0F766E]">
                      {informe.numero}
                    </span>
                    <span className="mt-1 inline-flex items-center gap-1 border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[7px] font-black uppercase tracking-wider text-emerald-700">
                      <CheckCircle2 className="h-2.5 w-2.5" />
                      {informe.estado}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <p className="truncate text-sm font-black uppercase tracking-tight text-[#003B5C]">
                      {informe.titulo || 'Informe sin título'}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <FileText className="h-3 w-3 text-[#0EA5E9]" />
                        {informe.tipo || 'Sin tipo'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-[#0EA5E9]" />
                        {informe.sectorCodigo || 'Sin sector'}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3 w-3 text-[#0EA5E9]" />
                        {formatearFecha(informe.creadoEn)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 md:justify-end">
                    <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">
                      {informe.totalIncidencias} hallazgos
                    </span>
                    <span className="text-[9px] font-black uppercase tracking-wider text-[#003B5C] opacity-0 transition-opacity group-hover:opacity-100">
                      Abrir
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {(detalle || cargandoDetalle) && (
        <div className="fixed inset-0 z-[200] flex items-start justify-center overflow-y-auto bg-[#001a35]/65 p-4 pt-20 backdrop-blur-sm">
          <button
            type="button"
            aria-label="Cerrar detalle"
            onClick={() => setDetalle(null)}
            className="absolute inset-0 cursor-default"
          />
          <article className="relative z-10 w-full max-w-3xl border border-white/20 bg-white shadow-[0_40px_100px_rgba(0,0,0,0.45)]">
            <header className="flex items-start justify-between gap-4 bg-[#003B5C] px-5 py-4 text-white">
              <div>
                <p className="text-[8px] font-black uppercase tracking-[0.2em] text-[#7DD3FC]">
                  Detalle de informe
                </p>
                <h2 className="mt-1 text-xl font-black uppercase tracking-tight">
                  {detalle?.numero ?? 'Cargando...'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetalle(null)}
                aria-label="Cerrar"
                className="grid h-8 w-8 place-items-center border border-white/20 text-white/70 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            {cargandoDetalle || !detalle ? (
              <div className="px-6 py-16 text-center text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
                Abriendo informe...
              </div>
            ) : (
              <div className="space-y-4 p-5">
                <div>
                  <p className="text-[8px] font-black uppercase tracking-[0.18em] text-slate-400">
                    Título
                  </p>
                  <p className="mt-1 text-base font-black uppercase tracking-tight text-[#003B5C]">
                    {detalle.datos.titulo || 'Sin título'}
                  </p>
                </div>

                <div className="grid gap-3 border border-slate-200 bg-slate-50 p-3 text-[10px] md:grid-cols-2">
                  <Dato etiqueta="Tipo" valor={detalle.datos.tipo} />
                  <Dato etiqueta="Sector" valor={detalle.datos.sectorCodigo} />
                  <Dato etiqueta="Desde" valor={detalle.datos.fechaDesde} />
                  <Dato etiqueta="Hasta" valor={detalle.datos.fechaHasta} />
                  <Dato etiqueta="Destinatario" valor={detalle.datos.destinatario} />
                  <Dato etiqueta="Elaborado por" valor={detalle.datos.elaboradoPor} />
                </div>

                <div>
                  <p className="text-[8px] font-black uppercase tracking-[0.18em] text-slate-400">
                    Observaciones
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-xs font-medium leading-relaxed text-slate-600">
                    {detalle.datos.observaciones || 'Sin observaciones.'}
                  </p>
                </div>

                <div className="border border-slate-200">
                  <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2">
                    <p className="text-[8px] font-black uppercase tracking-[0.18em] text-slate-500">
                      Comparación adjunta
                    </p>
                    <span className="text-[8px] font-bold uppercase tracking-wider text-slate-400">
                      {detalle.datos.incluirComparacion ? 'Incluida' : 'No incluida'}
                    </span>
                  </div>
                  {detalle.datos.comparacion ? (
                    <div className="grid gap-2 p-3 text-[10px] md:grid-cols-2">
                      <Dato
                        etiqueta="Módulo"
                        valor={valorComparacion(detalle.datos.comparacion, 'modulo')}
                      />
                      <Dato
                        etiqueta="Cambios"
                        valor={valorComparacion(detalle.datos.comparacion, 'resumen')}
                      />
                      <Dato
                        etiqueta="Imagen A"
                        valor={valorComparacion(detalle.datos.comparacion, 'imagenA')}
                      />
                      <Dato
                        etiqueta="Imagen B"
                        valor={valorComparacion(detalle.datos.comparacion, 'imagenB')}
                      />
                    </div>
                  ) : (
                    <p className="p-3 text-[10px] font-medium text-slate-400">
                      Este informe se generó sin una comparación adjunta.
                    </p>
                  )}
                </div>

                <div>
                  <p className="text-[8px] font-black uppercase tracking-[0.18em] text-slate-400">
                    Hallazgos asociados
                  </p>
                  {detalle.incidencias.length === 0 ? (
                    <p className="mt-1 text-[10px] font-medium text-slate-400">
                      Sin hallazgos asociados.
                    </p>
                  ) : (
                    <div className="mt-2 grid gap-2 md:grid-cols-2">
                      {detalle.incidencias.map((incidencia) => (
                        <div
                          key={incidencia.idIncidencia}
                          className="border border-slate-200 bg-white px-3 py-2"
                        >
                          <p className="text-[9px] font-black uppercase tracking-wider text-[#003B5C]">
                            {incidencia.codigoIncidencia}
                          </p>
                          <p className="mt-0.5 text-[10px] font-medium text-slate-500">
                            {incidencia.categoria} · {incidencia.sectorCodigo}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </article>
        </div>
      )}
    </div>
  );
};

const Dato = ({ etiqueta, valor }: { etiqueta: string; valor: string }) => (
  <div>
    <p className="text-[8px] font-black uppercase tracking-[0.14em] text-slate-400">
      {etiqueta}
    </p>
    <p className="mt-0.5 text-[10px] font-bold text-slate-700">{valor || '—'}</p>
  </div>
);

const formatearFecha = (fecha: string) => {
  const valor = new Date(fecha);
  if (Number.isNaN(valor.getTime())) return fecha;
  return valor.toLocaleDateString('es-CL');
};

const valorComparacion = (comparacion: unknown, campo: string) => {
  if (!comparacion || typeof comparacion !== 'object') return '';
  const valor = (comparacion as Record<string, unknown>)[campo];
  return valor === null || valor === undefined ? '' : String(valor);
};
