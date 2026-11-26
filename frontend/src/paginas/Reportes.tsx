import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FilePlus2,
  FileText,
  MapPin,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { ModuloButton } from '@/components/ModuloButton';
import { ModuloHeader } from '@/components/ModuloHeader';
import {
  informesService,
  type InformeDetalle,
  type InformeResumen,
} from '@/services/reports.service';
import { ui } from '@/utils/SwalService';

const POR_PAGINA = 6;

export const Reportes = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [informes, setInformes] = useState<InformeResumen[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detalle, setDetalle] = useState<InformeDetalle | null>(null);
  const [cargandoDetalle, setCargandoDetalle] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [estadoFiltro, setEstadoFiltro] = useState('');
  const [sectorFiltro, setSectorFiltro] = useState('');
  const [pagina, setPagina] = useState(1);
  const [descargando, setDescargando] = useState(false);
  const [descargandoId, setDescargandoId] = useState<number | null>(null);
  const estadosConocidos = useRef<Map<number, string>>(new Map());

  const cargar = async (notificar = false) => {
    try {
      const lista = await informesService.listar();
      if (notificar) {
        for (const informe of lista) {
          const anterior = estadosConocidos.current.get(informe.idInforme);
          if (anterior && anterior !== 'LISTO' && informe.estado === 'LISTO') {
            ui.exito('Informe listo', informe.numero);
          }
        }
      }
      estadosConocidos.current = new Map(
        lista.map((informe) => [informe.idInforme, informe.estado]),
      );
      setInformes(lista);
      setError(null);
    } catch (excepcion) {
      if (!notificar) {
        setError(
          excepcion instanceof Error
            ? excepcion.message
            : 'No fue posible cargar los informes.',
        );
      }
    } finally {
      if (!notificar) setCargando(false);
    }
  };

  useEffect(() => {
    let activo = true;
    void informesService
      .listar()
      .then((lista) => {
        if (!activo) return;
        estadosConocidos.current = new Map(
          lista.map((informe) => [informe.idInforme, informe.estado]),
        );
        setInformes(lista);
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

    const intervalo = window.setInterval(() => {
      if (activo) void cargar(true);
    }, 10000);

    return () => {
      activo = false;
      window.clearInterval(intervalo);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setPagina(1);
  }, [busqueda, estadoFiltro, sectorFiltro]);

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

  const descargar = async () => {
    if (!detalle || descargando) return;
    setDescargando(true);
    try {
      const archivo = await informesService.descargarPdf(detalle.idInforme);
      const url = URL.createObjectURL(archivo);
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = `${detalle.numero}.pdf`;
      enlace.click();
      URL.revokeObjectURL(url);
    } catch (excepcion) {
      ui.error(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible descargar el PDF.',
      );
    } finally {
      setDescargando(false);
    }
  };

  const descargarInforme = async (informe: InformeResumen) => {
    if (descargandoId !== null) return;
    setDescargandoId(informe.idInforme);

    try {
      const archivo = await informesService.descargarPdf(informe.idInforme);
      const url = URL.createObjectURL(archivo);
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = `${informe.numero}.pdf`;
      enlace.click();
      URL.revokeObjectURL(url);
    } catch (excepcion) {
      ui.error(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible descargar el PDF.',
      );
    } finally {
      setDescargandoId(null);
    }
  };

  const sectoresDisponibles = Array.from(
    new Set(informes.map((informe) => informe.sectorCodigo).filter(Boolean)),
  ).sort();

  const filtrados = informes.filter((informe) => {
    const texto = busqueda.trim().toLowerCase();
    const coincideTexto =
      !texto ||
      informe.numero.toLowerCase().includes(texto) ||
      informe.titulo.toLowerCase().includes(texto) ||
      informe.tipo.toLowerCase().includes(texto) ||
      informe.sectorCodigo.toLowerCase().includes(texto);
    const coincideEstado = !estadoFiltro || informe.estado === estadoFiltro;
    const coincideSector = !sectorFiltro || informe.sectorCodigo === sectorFiltro;
    return coincideTexto && coincideEstado && coincideSector;
  });

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const paginaActual = Math.min(pagina, totalPaginas);
  const visibles = filtrados.slice(
    (paginaActual - 1) * POR_PAGINA,
    paginaActual * POR_PAGINA,
  );

  const cambiarPagina = (siguiente: number) => {
    setPagina(Math.min(Math.max(1, siguiente), totalPaginas));
  };

  return (
    <div className="page-fill flex flex-col bg-white/95">
      <ModuloHeader
        icon={FileText}
        title="Informes"
        subtitle="Consulta los informes generados y abre su detalle sin salir de la bandeja."
      />

      <div className="flex flex-1 flex-col p-4 md:p-6">
        <section className="flex flex-1 flex-col border border-slate-200 bg-white shadow-sm">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
                Bandeja de informes
              </p>
              <p className="mt-1 text-[10px] font-medium text-slate-400">
                Los informes se crean desde el comparador y quedan disponibles para descargar en PDF.
              </p>
            </div>
            <ModuloButton onClick={() => navigate('/comparador')}>
              <FilePlus2 className="h-4 w-4" />
              Crear informe
            </ModuloButton>
          </header>

          {error && (
            <div className="border-b border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
            <label className="relative min-w-52 flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={busqueda}
                onChange={(event) => setBusqueda(event.target.value)}
                placeholder="Buscar por número, título o sector..."
                className="w-full border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs font-medium text-slate-700 outline-none focus:border-[#0F766E]"
              />
            </label>
            <select
              value={estadoFiltro}
              onChange={(event) => setEstadoFiltro(event.target.value)}
              className="border border-slate-200 bg-white px-2.5 py-2 text-[9px] font-black uppercase tracking-wider text-slate-600 outline-none focus:border-[#0F766E]"
            >
              <option value="">Todos los estados</option>
              <option value="LISTO">Listo</option>
              <option value="GENERANDO">Generando</option>
              <option value="ERROR">Error</option>
            </select>
            <select
              value={sectorFiltro}
              onChange={(event) => setSectorFiltro(event.target.value)}
              className="border border-slate-200 bg-white px-2.5 py-2 text-[9px] font-black uppercase tracking-wider text-slate-600 outline-none focus:border-[#0F766E]"
            >
              <option value="">Todos los sectores</option>
              {sectoresDisponibles.map((sector) => (
                <option key={sector} value={sector}>
                  {sector}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void cargar()}
              className="inline-flex items-center gap-1.5 border border-slate-200 bg-white px-2.5 py-2 text-[8px] font-black uppercase tracking-wider text-slate-500 hover:border-[#0F766E]/40 hover:text-[#0F766E]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Actualizar
            </button>
          </div>

          {cargando ? (
            <div className="px-6 py-14 text-center text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
              Cargando informes...
            </div>
          ) : filtrados.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <p className="text-sm font-black uppercase tracking-tight text-[#003B5C]">
                {informes.length === 0
                  ? 'Aún no hay informes generados'
                  : 'No hay informes que coincidan con el filtro'}
              </p>
              <p className="mx-auto mt-2 max-w-md text-xs font-medium leading-relaxed text-slate-400">
                {informes.length === 0
                  ? 'Crea un informe desde una comparación para comenzar.'
                  : 'Prueba con otro texto, estado o sector.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {visibles.map((informe) => (
                <div
                  key={informe.idInforme}
                  className="group flex flex-col gap-3 px-4 py-3 transition-colors hover:bg-sky-50 hover:shadow-[inset_3px_0_0_#0F766E] md:flex-row md:items-center"
                >
                  <button
                    type="button"
                    onClick={() => void abrirDetalle(informe.idInforme)}
                    className="grid min-w-0 flex-1 gap-3 text-left md:grid-cols-[100px_1fr_auto]"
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

                    <span className="self-center text-[9px] font-black uppercase tracking-wider text-[#003B5C] opacity-0 transition-opacity group-hover:opacity-100">
                      Abrir
                    </span>
                  </button>

                  <div className="flex items-center justify-end gap-2 md:shrink-0">
                    <span className="text-[9px] font-black uppercase tracking-wider text-slate-400">
                      {informe.totalIncidencias} hallazgos
                    </span>
                    <button
                      type="button"
                      onClick={() => void descargarInforme(informe)}
                      disabled={descargandoId !== null || informe.estado !== 'LISTO'}
                      title="Descargar PDF"
                      aria-label={`Descargar PDF de ${informe.numero}`}
                      className="inline-flex items-center gap-1.5 border border-slate-200 bg-white px-2.5 py-2 text-[8px] font-black uppercase tracking-wider text-[#003B5C] transition-colors hover:border-[#0F766E]/40 hover:text-[#0F766E] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Download className="h-3.5 w-3.5" />
                      {descargandoId === informe.idInforme ? 'Generando...' : 'PDF'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {filtrados.length > POR_PAGINA && (
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-[8px] font-black uppercase tracking-wider text-slate-400">
                Página {paginaActual} de {totalPaginas} · {filtrados.length} informes
              </p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => cambiarPagina(paginaActual - 1)}
                  disabled={paginaActual === 1}
                  className="grid h-8 w-8 place-items-center border border-slate-200 bg-white text-slate-500 hover:border-[#0F766E]/40 hover:text-[#0F766E] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => cambiarPagina(paginaActual + 1)}
                  disabled={paginaActual === totalPaginas}
                  className="grid h-8 w-8 place-items-center border border-slate-200 bg-white text-slate-500 hover:border-[#0F766E]/40 hover:text-[#0F766E] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </footer>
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
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void descargar()}
                  disabled={descargando}
                  className="inline-flex items-center gap-1.5 border border-white/20 px-2.5 py-1.5 text-[8px] font-black uppercase tracking-wider text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  {descargando ? 'Generando...' : 'PDF'}
                </button>
                <button
                  type="button"
                  onClick={() => setDetalle(null)}
                  aria-label="Cerrar"
                  className="grid h-8 w-8 place-items-center border border-white/20 text-white/70 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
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
