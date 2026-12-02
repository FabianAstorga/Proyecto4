import { useEffect, useState, type ReactNode } from 'react';
import { FileDown, Save, X } from 'lucide-react';
import { ModuloButton } from '@/components/ModuloButton';
import { useAuth } from '@/context/AuthContext';
import {
  informesService,
  type CrearInformeInput,
  type IncidenciaResumen,
  type InformeDetalle,
} from '@/services/reports.service';
import { ui } from '@/utils/SwalService';

const aFechaInput = (valor?: string) => {
  if (!valor) return new Date().toISOString().slice(0, 10);
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime())
    ? valor.slice(0, 10)
    : fecha.toISOString().slice(0, 10);
};

export interface DatosInformeComparacion {
  modulo: 'comparador' | 'yolo';
  idSector: number;
  sectorCodigo: string;
  fechaDesde: string;
  fechaHasta: string;
  titulo: string;
  tipo: string;
  metodoNombre?: string;
  fotoAId?: number | null;
  fotoBId?: number | null;
  previewA?: string;
  previewB?: string;
  hallazgos?: Array<{ etiqueta: string; confirmado: boolean }>;
  resumen: string;
  comparacion: unknown;
}

interface Props {
  datos: DatosInformeComparacion;
  onClose: () => void;
  onCreado: (informe: InformeDetalle) => void | Promise<void>;
  inline?: boolean;
}

interface Formulario {
  titulo: string;
  tipo: string;
  idSector: number;
  fechaDesde: string;
  fechaHasta: string;
  destinatario: string;
  observaciones: string;
  incluirComparacion: boolean;
  incidentIds: number[];
}

const fechaHoy = () => {
  const hoy = new Date();
  return `${String(hoy.getDate()).padStart(2, '0')}/${String(
    hoy.getMonth() + 1,
  ).padStart(2, '0')}/${hoy.getFullYear()}`;
};

const crearFormulario = (datos: DatosInformeComparacion): Formulario => ({
  titulo: `Informe de detección de vuelo - ${fechaHoy()}`,
  tipo: datos.tipo,
  idSector: datos.idSector,
  fechaDesde: aFechaInput(datos.fechaDesde),
  fechaHasta: aFechaInput(datos.fechaHasta),
  destinatario: 'Jefatura EPA',
  observaciones: datos.resumen,
  incluirComparacion: true,
  incidentIds: [],
});

const descargarBlob = (archivo: Blob, nombre: string) => {
  const url = URL.createObjectURL(archivo);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  URL.revokeObjectURL(url);
};

const esperarListo = async (idInforme: number) => {
  for (let intento = 0; intento < 60; intento += 1) {
    const informe = await informesService.obtener(idInforme);
    if (informe.estado === 'LISTO') return informe;
    if (informe.estado === 'ERROR') {
      throw new Error('El informe se guardó, pero la generación del PDF falló.');
    }
    await new Promise((resolve) => window.setTimeout(resolve, 1000));
  }

  throw new Error(
    'El informe se guardó, pero el PDF todavía se está generando. Puedes descargarlo desde la lista.',
  );
};

export const ModalCrearInforme = ({
  datos,
  onClose,
  onCreado,
  inline = false,
}: Props) => {
  const { user } = useAuth();
  const [formulario, setFormulario] = useState<Formulario>(() =>
    crearFormulario(datos),
  );
  const [incidencias, setIncidencias] = useState<IncidenciaResumen[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;

    informesService
      .listarIncidencias()
      .then((listaIncidencias) => {
        if (activo) setIncidencias(listaIncidencias);
      })
      .catch((excepcion) => {
        if (activo) {
          setError(
            excepcion instanceof Error
              ? excepcion.message
              : 'No fue posible cargar los datos del informe.',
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

  const actualizar = <K extends keyof Formulario>(
    campo: K,
    valor: Formulario[K],
  ) =>
    setFormulario((actual) => ({
      ...actual,
      [campo]: valor,
    }));

  const alternarIncidencia = (idIncidencia: number) => {
    setFormulario((actual) => ({
      ...actual,
      incidentIds: actual.incidentIds.includes(idIncidencia)
        ? actual.incidentIds.filter((id) => id !== idIncidencia)
        : [...actual.incidentIds, idIncidencia],
    }));
  };

  const guardar = async (descargarPdf: boolean) => {
    if (guardando) return;
    if (!formulario.titulo.trim()) {
      setError('El título del informe es obligatorio.');
      return;
    }
    if (!formulario.idSector) {
      setError('Debes seleccionar un sector.');
      return;
    }

    const payload: CrearInformeInput = {
      titulo: formulario.titulo.trim(),
      tipo: formulario.tipo,
      idSector: formulario.idSector,
      fechaDesde: formulario.fechaDesde,
      fechaHasta: formulario.fechaHasta,
      destinatario: formulario.destinatario.trim(),
      observaciones: formulario.observaciones.trim(),
      incluirComparacion: formulario.incluirComparacion,
      fotoAId: datos.fotoAId ?? null,
      fotoBId: datos.fotoBId ?? null,
      incidentIds: formulario.incidentIds,
      hallazgos: datos.hallazgos ?? [],
      comparacion: datos.comparacion,
    };

    setGuardando(true);
    setError(null);

    try {
      const informe = await informesService.crear(payload);

      if (descargarPdf) {
        const listo = await esperarListo(informe.idInforme);
        const archivo = await informesService.descargarPdf(informe.idInforme);
        descargarBlob(archivo, `${listo.numero}.pdf`);
        ui.exito(
          'Informe creado',
          'El PDF se descargó correctamente.',
        );
      } else {
        ui.exito(
          'Informe guardado',
          'Puedes descargar el PDF desde la lista de informes.',
        );
      }

      await onCreado(informe);
    } catch (excepcion) {
      setError(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible crear el informe.',
      );
    } finally {
      setGuardando(false);
    }
  };

  const contenido = (
    <article
      className={
        inline
          ? 'min-h-full w-full overflow-hidden rounded-3xl border-0 bg-white shadow-none'
          : 'relative z-10 w-full max-w-4xl overflow-hidden rounded-3xl border border-white/20 bg-white shadow-[0_30px_80px_rgba(0,0,0,0.35)]'
      }
    >
      <header className="flex items-center justify-between gap-4 rounded-t-3xl bg-[#003B5C] px-5 py-3 text-white">
        <h2 className="text-xl font-black uppercase tracking-tight">
          Crear informe
        </h2>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-[9px] font-bold uppercase tracking-wider text-white/70">
            <input
              type="checkbox"
              checked={formulario.incluirComparacion}
              onChange={(event) =>
                actualizar('incluirComparacion', event.target.checked)
              }
              className="h-4 w-4 accent-[#7DD3FC]"
            />
            Incluir comparación
          </label>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/20 text-white/70 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {cargando ? (
        <div className="px-6 py-16 text-center text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
          Cargando datos del informe...
        </div>
      ) : (
        <>
          <div className="grid gap-3 p-4 sm:grid-cols-3">
            <Campo etiqueta="Título del informe" className="sm:col-span-3">
              <input
                value={formulario.titulo}
                onChange={(event) => actualizar('titulo', event.target.value)}
                className={COMPACT_INPUT}
              />
            </Campo>

            <Campo etiqueta="Fecha desde">
              <input
                type="date"
                value={formulario.fechaDesde}
                onChange={(event) =>
                  actualizar('fechaDesde', event.target.value)
                }
                className={COMPACT_INPUT}
              />
            </Campo>

            <Campo etiqueta="Fecha hasta">
              <input
                type="date"
                value={formulario.fechaHasta}
                onChange={(event) =>
                  actualizar('fechaHasta', event.target.value)
                }
                className={COMPACT_INPUT}
              />
            </Campo>

            <Campo etiqueta="Elaborado por">
              <input
                value={user?.nombre ?? ''}
                readOnly
                className={`${COMPACT_INPUT} cursor-default bg-slate-100 text-slate-500`}
              />
            </Campo>
          </div>

          <div className="grid gap-4 border-t border-slate-200 p-4 lg:grid-cols-[1.2fr_0.8fr]">
            <div className="flex flex-col gap-3">
              <Campo etiqueta="Observaciones">
                <textarea
                  value={formulario.observaciones}
                  onChange={(event) =>
                    actualizar('observaciones', event.target.value)
                  }
                  rows={10}
                  className={`${COMPACT_INPUT} resize-none py-2`}
                />
              </Campo>

            </div>

            <div className="flex flex-col gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[8px] font-black uppercase tracking-[0.16em] text-slate-500">
                    Hallazgos de la comparación
                  </p>
                  <span className="text-[8px] font-black uppercase tracking-wider text-[#0F766E]">
                    {datos.hallazgos?.filter((h) => h.confirmado).length ?? 0} confirmados
                  </span>
                </div>
                <div className="mt-2 max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
                  {(datos.hallazgos ?? []).length === 0 ? (
                    <p className="rounded-lg bg-slate-50 px-2.5 py-2 text-[9px] font-medium text-slate-400">
                      Sin hallazgos de comparación.
                    </p>
                  ) : (
                    datos.hallazgos?.map((hallazgo, indice) => (
                      <div
                        key={`${hallazgo.etiqueta}-${indice}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[9px] font-semibold text-slate-600"
                      >
                        <span className="min-w-0 truncate">{hallazgo.etiqueta}</span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[7px] font-black uppercase tracking-wider ${
                            hallazgo.confirmado
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {hallazgo.confirmado ? 'Confirmado' : 'Propuesto'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[8px] font-black uppercase tracking-[0.16em] text-slate-500">
                    Hallazgos asociados
                  </p>
                  <span className="text-[8px] font-black uppercase tracking-wider text-[#0F766E]">
                    {formulario.incidentIds.length} seleccionadas
                  </span>
                </div>
                {incidencias.length === 0 ? (
                  <p className="mt-2 text-[9px] font-medium text-slate-400">
                    No hay incidencias registradas.
                  </p>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    {incidencias.map((incidencia) => {
                      const activa = formulario.incidentIds.includes(
                        incidencia.idIncidencia,
                      );
                      return (
                        <button
                          key={incidencia.idIncidencia}
                          type="button"
                          onClick={() => alternarIncidencia(incidencia.idIncidencia)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                            activa
                              ? 'border-[#0F766E] bg-[#0F766E]/5'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <span className="min-w-0">
                            <span className="block text-[8px] font-black uppercase tracking-wider text-[#003B5C]">
                              {incidencia.codigoIncidencia}
                            </span>
                            <span className="block truncate text-[9px] font-medium text-slate-500">
                              {incidencia.categoria} · {incidencia.sectorCodigo}
                            </span>
                          </span>
                          <span
                            className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border text-[9px] font-black ${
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
                )}
              </div>
            </div>
          </div>

          {error && (
            <div className="border-t border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <footer className="flex flex-wrap items-center justify-end gap-3 rounded-b-3xl border-t border-slate-200 bg-slate-50 px-4 py-3">
            <div className="flex flex-wrap justify-end gap-2">
              <ModuloButton variant="secondary" onClick={onClose} disabled={guardando}>
                Cancelar
              </ModuloButton>
              <ModuloButton
                variant="secondary"
                onClick={() => void guardar(false)}
                disabled={guardando || cargando}
              >
                <Save className="h-4 w-4" />
                {guardando ? 'Guardando...' : 'Guardar'}
              </ModuloButton>
              <ModuloButton
                className="h-11 w-11 !px-0"
                onClick={() => void guardar(true)}
                disabled={guardando || cargando}
                aria-label="Guardar y descargar PDF"
                title="Guardar y descargar PDF"
              >
                <FileDown className="h-4 w-4" />
              </ModuloButton>
            </div>
          </footer>
        </>
      )}
    </article>
  );

  if (inline) return contenido;

  return (
    <div className="fixed inset-0 z-[210] flex items-start justify-center overflow-y-auto bg-[#001a35]/70 p-4 pt-20 backdrop-blur-sm">
      <button
        type="button"
        aria-label="Cerrar formulario de informe"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />
      {contenido}
    </div>
  );
};

const COMPACT_INPUT =
  'w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none transition-colors placeholder:text-slate-400 focus:border-[#0F766E] focus:bg-white';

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
