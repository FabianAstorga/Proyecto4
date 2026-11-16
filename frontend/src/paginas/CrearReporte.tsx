import { useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, FileText, Save } from 'lucide-react';
import { ModuloButton } from '@/components/ModuloButton';
import { ModuloHeader } from '@/components/ModuloHeader';
import { useAuth } from '@/context/AuthContext';
import { ingestaService, type SectorOption } from '@/services/ingesta.service';
import {
  informesService,
  type IncidenciaResumen,
  type InformeDetalle,
} from '@/services/reports.service';
import { ui } from '@/utils/SwalService';

const TIPOS = [
  'Inspección periódica',
  'Consolidado mensual',
  'Reporte de incidencia crítica',
];

const FORM_INICIAL = {
  titulo: 'Informe de inspección ZEAP',
  tipo: TIPOS[0],
  idSector: 0,
  fechaDesde: new Date().toISOString().slice(0, 10),
  fechaHasta: new Date().toISOString().slice(0, 10),
  destinatario: 'Jefatura EPA',
  observaciones: '',
  incluirComparacion: true,
  incidentIds: [] as number[],
};

export const CrearReporte = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [formulario, setFormulario] = useState(FORM_INICIAL);
  const [sectores, setSectores] = useState<SectorOption[]>([]);
  const [incidencias, setIncidencias] = useState<IncidenciaResumen[]>([]);
  const [plantilla, setPlantilla] = useState<InformeDetalle | null>(null);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;
    const cargar = async () => {
      setCargando(true);
      try {
        const [listaSectores, listaIncidencias, plantillaGuardada] =
          await Promise.all([
            ingestaService.listarSectores(),
            informesService.listarIncidencias(),
            informesService.obtenerPlantilla(),
          ]);

        if (!activo) return;
        setSectores(listaSectores);
        setIncidencias(listaIncidencias);
        setPlantilla(plantillaGuardada);

        if (plantillaGuardada) {
          setFormulario({
            titulo: plantillaGuardada.datos.titulo,
            tipo: plantillaGuardada.datos.tipo || TIPOS[0],
            idSector: plantillaGuardada.datos.idSector,
            fechaDesde: plantillaGuardada.datos.fechaDesde,
            fechaHasta: plantillaGuardada.datos.fechaHasta,
            destinatario: plantillaGuardada.datos.destinatario,
            observaciones: plantillaGuardada.datos.observaciones,
            incluirComparacion: plantillaGuardada.datos.incluirComparacion,
            incidentIds: plantillaGuardada.datos.incidentIds ?? [],
          });
        } else if (listaSectores.length > 0) {
          setFormulario((actual) => ({
            ...actual,
            idSector: listaSectores[0].idSector,
          }));
        }
      } catch (excepcion) {
        if (activo) {
          setError(
            excepcion instanceof Error
              ? excepcion.message
              : 'No fue posible cargar el formulario base.',
          );
        }
      } finally {
        if (activo) setCargando(false);
      }
    };

    void cargar();
    return () => {
      activo = false;
    };
  }, []);

  const actualizar = <K extends keyof typeof formulario>(
    campo: K,
    valor: (typeof formulario)[K],
  ) => setFormulario((actual) => ({ ...actual, [campo]: valor }));

  const alternarIncidencia = (idIncidencia: number) => {
    setFormulario((actual) => ({
      ...actual,
      incidentIds: actual.incidentIds.includes(idIncidencia)
        ? actual.incidentIds.filter((id) => id !== idIncidencia)
        : [...actual.incidentIds, idIncidencia],
    }));
  };

  const guardar = async () => {
    if (guardando) return;
    if (!formulario.titulo.trim()) {
      setError('El título del informe es obligatorio.');
      return;
    }
    if (!formulario.idSector) {
      setError('Debes seleccionar un sector.');
      return;
    }

    setGuardando(true);
    setError(null);
    try {
      const guardada = await informesService.guardarPlantilla({
        titulo: formulario.titulo.trim(),
        tipo: formulario.tipo,
        idSector: formulario.idSector,
        fechaDesde: formulario.fechaDesde,
        fechaHasta: formulario.fechaHasta,
        destinatario: formulario.destinatario.trim(),
        observaciones: formulario.observaciones.trim(),
        incluirComparacion: formulario.incluirComparacion,
        incidentIds: formulario.incidentIds,
      });
      setPlantilla(guardada);
      ui.exito(
        'Formulario base guardado',
        'Desde ahora el comparador y YOLO usarán estos datos al generar un informe.',
      );
    } catch (excepcion) {
      setError(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible guardar el formulario base.',
      );
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="min-h-full bg-white/95">
      <ModuloHeader
        icon={FileText}
        title="Formulario base de informe"
        subtitle="Completa los datos que se usarán automáticamente al generar un informe desde el comparador o desde YOLO."
      />

      <div className="space-y-4 p-4 md:p-6">
        {error && (
          <div className="border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        {cargando ? (
          <div className="border border-slate-200 bg-white px-6 py-12 text-center text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
            Cargando formulario base...
          </div>
        ) : (
          <section className="border border-slate-200 bg-white shadow-sm">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
              <div>
                <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
                  Datos generales
                </p>
                <p className="mt-1 text-[10px] font-medium text-slate-400">
                  {plantilla
                    ? 'Formulario guardado. Puedes actualizarlo.'
                    : 'Aún no existe un formulario base guardado.'}
                </p>
              </div>
              <span className="border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[8px] font-black uppercase tracking-wider text-slate-400">
                {user?.nombre ?? 'Usuario'}
              </span>
            </header>

            <div className="grid gap-4 p-4 md:grid-cols-2">
              <Campo etiqueta="Título del informe" className="md:col-span-2">
                <input
                  value={formulario.titulo}
                  onChange={(event) => actualizar('titulo', event.target.value)}
                  placeholder="Informe de inspección ZEAP"
                  className={INPUT}
                />
              </Campo>

              <Campo etiqueta="Tipo de informe">
                <select
                  value={formulario.tipo}
                  onChange={(event) => actualizar('tipo', event.target.value)}
                  className={INPUT}
                >
                  {TIPOS.map((tipo) => (
                    <option key={tipo} value={tipo}>
                      {tipo}
                    </option>
                  ))}
                </select>
              </Campo>

              <Campo etiqueta="Sector">
                <select
                  value={formulario.idSector}
                  onChange={(event) =>
                    actualizar('idSector', Number(event.target.value))
                  }
                  className={INPUT}
                >
                  <option value={0}>Seleccionar sector</option>
                  {sectores.map((sector) => (
                    <option key={sector.idSector} value={sector.idSector}>
                      {sector.codigo}
                    </option>
                  ))}
                </select>
              </Campo>

              <Campo etiqueta="Fecha desde">
                <input
                  type="date"
                  value={formulario.fechaDesde}
                  onChange={(event) =>
                    actualizar('fechaDesde', event.target.value)
                  }
                  className={INPUT}
                />
              </Campo>

              <Campo etiqueta="Fecha hasta">
                <input
                  type="date"
                  value={formulario.fechaHasta}
                  onChange={(event) =>
                    actualizar('fechaHasta', event.target.value)
                  }
                  className={INPUT}
                />
              </Campo>

              <Campo etiqueta="Destinatario">
                <input
                  value={formulario.destinatario}
                  onChange={(event) =>
                    actualizar('destinatario', event.target.value)
                  }
                  placeholder="Jefatura EPA"
                  className={INPUT}
                />
              </Campo>

              <Campo etiqueta="Elaborado por">
                <input
                  value={user?.nombre ?? ''}
                  readOnly
                  className={`${INPUT} cursor-default bg-slate-100 text-slate-500`}
                />
              </Campo>

              <Campo etiqueta="Observaciones" className="md:col-span-2">
                <textarea
                  value={formulario.observaciones}
                  onChange={(event) =>
                    actualizar('observaciones', event.target.value)
                  }
                  rows={3}
                  placeholder="Observaciones generales del informe..."
                  className={`${INPUT} resize-none py-3`}
                />
              </Campo>
            </div>

            <div className="border-t border-slate-200 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[9px] font-black uppercase tracking-[0.18em] text-slate-500">
                    Hallazgos del informe
                  </p>
                  <p className="mt-1 text-[10px] font-medium text-slate-400">
                    Selecciona las incidencias que quedarán asociadas al informe.
                  </p>
                </div>
                <span className="text-[9px] font-black uppercase tracking-wider text-[#0F766E]">
                  {formulario.incidentIds.length} seleccionadas
                </span>
              </div>

              <div className="mt-3 grid gap-2 md:grid-cols-2">
                {incidencias.map((incidencia) => {
                  const activa = formulario.incidentIds.includes(
                    incidencia.idIncidencia,
                  );
                  return (
                    <button
                      key={incidencia.idIncidencia}
                      type="button"
                      onClick={() => alternarIncidencia(incidencia.idIncidencia)}
                      className={`flex items-center justify-between gap-3 border px-3 py-2.5 text-left transition-colors ${
                        activa
                          ? 'border-[#0F766E] bg-[#0F766E]/5'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <span>
                        <span className="block text-[9px] font-black uppercase tracking-wider text-[#003B5C]">
                          {incidencia.codigoIncidencia}
                        </span>
                        <span className="mt-0.5 block text-[10px] font-medium text-slate-500">
                          {incidencia.categoria} · {incidencia.sectorCodigo}
                        </span>
                      </span>
                      <span
                        className={`grid h-5 w-5 place-items-center border text-[10px] font-black ${
                          activa
                            ? 'border-[#0F766E] bg-[#0F766E] text-white'
                            : 'border-slate-300 text-transparent'
                        }`}
                      >
                        ✓
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-4 py-3">
              <label className="flex items-center gap-2 text-[10px] font-bold text-slate-500">
                <input
                  type="checkbox"
                  checked={formulario.incluirComparacion}
                  onChange={(event) =>
                    actualizar('incluirComparacion', event.target.checked)
                  }
                  className="h-4 w-4 accent-[#0F766E]"
                />
                Incluir comparación al generar el informe
              </label>
              <div className="flex gap-2">
                <ModuloButton
                  variant="secondary"
                  onClick={() => navigate('/reportes')}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Volver
                </ModuloButton>
                <ModuloButton onClick={() => void guardar()} disabled={guardando}>
                  <Save className="h-4 w-4" />
                  {guardando ? 'Guardando...' : 'Guardar formulario base'}
                </ModuloButton>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

const INPUT =
  'w-full border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800 outline-none transition-colors placeholder:text-slate-400 focus:border-[#0F766E] focus:bg-white';

const Campo = ({
  etiqueta,
  className,
  children,
}: {
  etiqueta: string;
  className?: string;
  children: ReactNode;
}) => (
  <label className={`block ${className ?? ''}`}>
    <span className="mb-1.5 block text-[8px] font-black uppercase tracking-[0.16em] text-slate-400">
      {etiqueta}
    </span>
    {children}
  </label>
);
