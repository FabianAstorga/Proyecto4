import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import NumberFlow from '@number-flow/react';
import {
  ArrowRight,
  Camera,
  ClipboardList,
  Columns2,
  FileText,
  Images,
  LayoutDashboard,
  MapPin,
} from 'lucide-react';
import { ModuloHeader } from '@/components/ModuloHeader';
import {
  dashboardService,
  type DashboardResumen,
} from '@/services/dashboard.service';
import { cn } from '@/utils/format';

const RESUMEN_INICIAL: DashboardResumen = {
  informes: 0,
  incidencias: 0,
  sectores: 0,
  fotografias: 0,
  vuelos: 0,
  comparaciones: 0,
  informesListos: 0,
  informesGenerando: 0,
  informesError: 0,
  incidenciasPendientes: 0,
  incidenciasEnGestion: 0,
  incidenciasResueltas: 0,
  ultimosInformes: [],
  ultimasComparaciones: [],
  sectoresActivos: [],
};

const formatearFecha = (valor: string) => {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return valor;
  return fecha.toLocaleString('es-CL', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const ESTADO_CLASES: Record<string, string> = {
  LISTO: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  GENERANDO: 'border-amber-200 bg-amber-50 text-amber-700',
  ERROR: 'border-red-200 bg-red-50 text-red-700',
};

export const Inicio = () => {
  const navigate = useNavigate();
  const [resumen, setResumen] = useState<DashboardResumen>(RESUMEN_INICIAL);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let activo = true;

    void dashboardService
      .obtener()
      .then((datos) => {
        if (activo) setResumen(datos);
      })
      .catch(() => undefined)
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, []);

  const contadores = [
    {
      icon: FileText,
      value: resumen.informes,
      label: 'Informes',
      detail: `${resumen.informesListos} listos`,
    },
    {
      icon: Camera,
      value: resumen.fotografias,
      label: 'Fotografías',
      detail: `${resumen.vuelos} lotes`,
    },
    {
      icon: Columns2,
      value: resumen.comparaciones,
      label: 'Comparaciones',
      detail: 'registradas',
    },
    {
      icon: ClipboardList,
      value: resumen.incidencias,
      label: 'Incidencias',
      detail: `${resumen.incidenciasPendientes} pendientes`,
    },
    {
      icon: MapPin,
      value: resumen.sectores,
      label: 'Sectores activos',
      detail: 'en operación',
    },
    {
      icon: Images,
      value: resumen.vuelos,
      label: 'Lotes de ingesta',
      detail: 'en el sistema',
    },
  ];

  const estadoInformes = [
    {
      label: 'Listos',
      value: resumen.informesListos,
      className: 'bg-emerald-500',
    },
    {
      label: 'Generando',
      value: resumen.informesGenerando,
      className: 'bg-amber-400',
    },
    {
      label: 'Con error',
      value: resumen.informesError,
      className: 'bg-red-500',
    },
  ];

  const estadoIncidencias = [
    {
      label: 'Pendientes',
      value: resumen.incidenciasPendientes,
      className: 'bg-red-500',
    },
    {
      label: 'En gestión',
      value: resumen.incidenciasEnGestion,
      className: 'bg-amber-400',
    },
    {
      label: 'Resueltas',
      value: resumen.incidenciasResueltas,
      className: 'bg-emerald-500',
    },
  ];

  return (
    <div className="min-h-full bg-white/95">
      <ModuloHeader
        icon={LayoutDashboard}
        eyebrow="Centro de operaciones"
        title="Panel de control"
        subtitle="Resumen operativo actualizado desde la base de datos del sistema EPA/ZEAP."
      />

      <div className="space-y-5 p-4 md:p-6">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {contadores.map((contador, index) => {
            const Icon = contador.icon;
            return (
              <motion.div
                key={contador.label}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: index * 0.04 }}
                className="flex items-center gap-4 border border-slate-200 bg-white px-4 py-4 shadow-sm"
              >
                <span className="grid h-10 w-10 shrink-0 place-items-center bg-[#003B5C] text-[#7DD3FC]">
                  <Icon className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <NumberFlow
                    value={contador.value}
                    locales="es-CL"
                    className="font-mono text-2xl font-black leading-none tracking-tighter text-[#003B5C] tabular-nums"
                  />
                  <p className="mt-1 text-[9px] font-black uppercase tracking-[0.16em] text-[#0F766E]">
                    {contador.label}
                  </p>
                  <p className="mt-0.5 text-[9px] font-medium uppercase tracking-wider text-slate-400">
                    {contador.detail}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>

        <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
          <section className="border border-slate-200 bg-white shadow-sm">
            <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <div>
                <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
                  Últimos informes
                </p>
                <p className="mt-1 text-[10px] font-medium text-slate-400">
                  Generados desde el comparador o YOLOE.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/reportes')}
                className="inline-flex items-center gap-1 text-[8px] font-black uppercase tracking-wider text-[#0F766E] hover:text-[#003B5C]"
              >
                Ver todos
                <ArrowRight className="h-3 w-3" />
              </button>
            </header>

            {cargando ? (
              <p className="px-4 py-10 text-center text-[10px] font-black uppercase tracking-wider text-slate-400">
                Cargando dashboard...
              </p>
            ) : resumen.ultimosInformes.length === 0 ? (
              <p className="px-4 py-10 text-center text-[10px] font-medium text-slate-400">
                Todavía no hay informes creados.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {resumen.ultimosInformes.map((informe) => (
                  <button
                    key={informe.idInforme}
                    type="button"
                    onClick={() =>
                      navigate('/reportes', {
                        state: { abrirInforme: informe.idInforme },
                      })
                    }
                    className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-sky-50"
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center bg-slate-50 text-[#0F766E]">
                      <FileText className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[11px] font-black uppercase tracking-wide text-[#003B5C]">
                        {informe.titulo || 'Informe sin título'}
                      </span>
                      <span className="mt-1 block text-[9px] font-medium uppercase tracking-wider text-slate-400">
                        {informe.numero} · {informe.sectorCodigo || 'Sin sector'} ·{' '}
                        {formatearFecha(informe.creadoEn)}
                      </span>
                    </span>
                    <span
                      className={cn(
                        'border px-2 py-1 text-[7px] font-black uppercase tracking-wider',
                        ESTADO_CLASES[informe.estado] ??
                          'border-slate-200 bg-slate-50 text-slate-500',
                      )}
                    >
                      {informe.estado}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="border border-slate-200 bg-white shadow-sm">
            <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <div>
                <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
                  Actividad de comparaciones
                </p>
                <p className="mt-1 text-[10px] font-medium text-slate-400">
                  Últimos análisis realizados.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/comparaciones')}
                className="inline-flex items-center gap-1 text-[8px] font-black uppercase tracking-wider text-[#0F766E] hover:text-[#003B5C]"
              >
                Historial
                <ArrowRight className="h-3 w-3" />
              </button>
            </header>

            {cargando ? (
              <p className="px-4 py-10 text-center text-[10px] font-black uppercase tracking-wider text-slate-400">
                Cargando...
              </p>
            ) : resumen.ultimasComparaciones.length === 0 ? (
              <p className="px-4 py-10 text-center text-[10px] font-medium text-slate-400">
                Todavía no hay comparaciones registradas.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {resumen.ultimasComparaciones.map((comparacion) => (
                  <div key={comparacion.idComparacion} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[8px] font-black uppercase tracking-wider text-[#0F766E]">
                        {comparacion.modulo === 'yolo' ? 'YOLOE' : 'Comparador'}
                      </span>
                      <span className="text-[8px] font-medium text-slate-400">
                        {formatearFecha(comparacion.creadoEn)}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[10px] font-medium leading-relaxed text-slate-500">
                      {comparacion.resumen}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <EstadoPanel
            titulo="Estado de informes"
            subtitulo={`${resumen.informes} informes registrados`}
            datos={estadoInformes}
            icon={FileText}
          />
          <EstadoPanel
            titulo="Incidencias"
            subtitulo={`${resumen.incidencias} hallazgos registrados`}
            datos={estadoIncidencias}
            icon={ClipboardList}
          />

          <section className="border border-slate-200 bg-white shadow-sm">
            <header className="border-b border-slate-200 px-4 py-3">
              <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
                Sectores activos
              </p>
              <p className="mt-1 text-[10px] font-medium text-slate-400">
                {resumen.sectores} sectores disponibles.
              </p>
            </header>
            {resumen.sectoresActivos.length === 0 ? (
              <p className="px-4 py-8 text-center text-[10px] font-medium text-slate-400">
                Sin sectores activos.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2 p-4">
                {resumen.sectoresActivos.map((sector) => (
                  <span
                    key={sector.idSector}
                    className="inline-flex items-center gap-1.5 border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[8px] font-black uppercase tracking-wider text-slate-600"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: sector.color || '#0F766E' }}
                    />
                    {sector.codigo}
                  </span>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

const EstadoPanel = ({
  titulo,
  subtitulo,
  datos,
  icon: Icon,
}: {
  titulo: string;
  subtitulo: string;
  datos: Array<{ label: string; value: number; className: string }>;
  icon: typeof FileText;
}) => {
  const total = datos.reduce((acumulado, item) => acumulado + item.value, 0);

  return (
    <section className="border border-slate-200 bg-white shadow-sm">
      <header className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
        <Icon className="h-4 w-4 text-[#0F766E]" />
        <div>
          <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
            {titulo}
          </p>
          <p className="mt-1 text-[10px] font-medium text-slate-400">{subtitulo}</p>
        </div>
      </header>
      <div className="space-y-3 p-4">
        {datos.map((dato) => (
          <div key={dato.label}>
            <div className="flex items-center justify-between gap-2 text-[9px] font-black uppercase tracking-wider">
              <span className="text-slate-500">{dato.label}</span>
              <span className="text-[#003B5C]">{dato.value}</span>
            </div>
            <div className="mt-1 h-1.5 bg-slate-100">
              <div
                className={`h-full ${dato.className}`}
                style={{
                  width: `${total > 0 ? (dato.value / total) * 100 : 0}%`,
                }}
              />
            </div>
          </div>
        ))}
        {total === 0 && (
          <p className="pt-1 text-center text-[9px] font-medium uppercase tracking-wider text-slate-400">
            Sin datos registrados.
          </p>
        )}
      </div>
    </section>
  );
};
