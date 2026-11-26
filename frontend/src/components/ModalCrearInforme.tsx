import { useEffect, useState, type ReactNode } from 'react';
import { FileDown, Save, X } from 'lucide-react';
import { ModuloButton } from '@/components/ModuloButton';
import { useAuth } from '@/context/AuthContext';
import { ingestaService, type SectorOption } from '@/services/ingesta.service';
import {
  informesService,
  type CrearInformeInput,
  type IncidenciaResumen,
  type InformeDetalle,
} from '@/services/reports.service';
import { ui } from '@/utils/SwalService';

const TIPOS = [
  'Comparación visual',
  'Detección YOLOE',
  'Inspección periódica',
  'Consolidado mensual',
  'Reporte de incidencia crítica',
];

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
  const [sectores, setSectores] = useState<SectorOption[]>([]);
  const [incidencias, setIncidencias] = useState<IncidenciaResumen[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;

    Promise.all([
      ingestaService.listarSectores(),
      informesService.listarIncidencias(),
    ])
      .then(([listaSectores, listaIncidencias]) => {
        if (!activo) return;
        setSectores(listaSectores);
        setIncidencias(listaIncidencias);
        setFormulario((actual) => ({
          ...actual,
          idSector:
            actual.idSector && listaSectores.some(
              (sector) => sector.idSector === actual.idSector,
            )
              ? actual.idSector
              : listaSectores[0]?.idSector ?? 0,
        }));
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
      incidentIds: formulario.incidentIds,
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
          ? 'w-full border-0 bg-white shadow-none'
          : 'relative z-10 w-full max-w-4xl border border-white/20 bg-white shadow-[0_40px_100px_rgba(0,0,0,0.45)]'
      }
    >
        <header className="flex items-start justify-between gap-4 bg-[#003B5C] px-5 py-4 text-white">
          <div>
            <p className="text-[8px] font-black uppercase tracking-[0.2em] text-[#7DD3FC]">
              {datos.modulo === 'yolo' ? 'Detección YOLOE' : 'Comparador visual'}
            </p>
            <h2 className="mt-1 text-xl font-black uppercase tracking-tight">
              Crear informe
            </h2>
            <p className="mt-1 text-[10px] font-medium text-white/55">
              El formulario viene precargado con los datos de la comparación.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="grid h-8 w-8 shrink-0 place-items-center border border-white/20 text-white/70 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {cargando ? (
          <div className="px-6 py-16 text-center text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
            Cargando datos del informe...
          </div>
        ) : (
          <>
            <div className="grid gap-4 p-5 md:grid-cols-2">
              <Campo etiqueta="Título del informe" className="md:col-span-2">
                <input
                  value={formulario.titulo}
                  onChange={(event) => actualizar('titulo', event.target.value)}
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
                  className={`${INPUT} resize-none py-3`}
                />
              </Campo>
            </div>

            <div className="border-t border-slate-200 px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[9px] font-black uppercase tracking-[0.18em] text-slate-500">
                    Comparación adjunta
                  </p>
                  <p className="mt-1 text-[10px] font-medium text-slate-400">
                    {datos.sectorCodigo || 'Sin sector'} ·{' '}
                    {datos.modulo === 'yolo' ? 'YOLOE' : 'Comparador visual'}
                  </p>
                </div>
                <span className="border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[8px] font-black uppercase tracking-wider text-emerald-700">
                  Se adjuntará al informe
                </span>
              </div>

              <div className="mt-3 border-l-2 border-[#0F766E] bg-slate-50 px-3 py-2.5 text-[10px] font-medium leading-relaxed text-slate-600">
                {datos.resumen || 'Comparación registrada.'}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[#0F766E]/30 bg-[#0F766E]/10 px-2.5 py-1 text-[8px] font-black uppercase tracking-wider text-[#0F766E]">
                  Método: {datos.metodoNombre ?? (datos.modulo === 'yolo' ? 'YOLOE' : 'Comparación visual')}
                </span>
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[8px] font-bold uppercase tracking-wider text-slate-500">
                  {datos.hallazgos?.filter((hallazgo) => hallazgo.confirmado).length ?? 0} hallazgos confirmados
                </span>
              </div>

              {(datos.previewA || datos.previewB) && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {datos.previewA && (
                    <figure className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                      <img
                        src={datos.previewA}
                        alt="Imagen A"
                        className="h-28 w-full object-cover"
                      />
                      <figcaption className="bg-white px-2 py-1 text-[8px] font-black uppercase tracking-wider text-[#003B5C]">
                        Imagen A
                      </figcaption>
                    </figure>
                  )}
                  {datos.previewB && (
                    <figure className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                      <img
                        src={datos.previewB}
                        alt="Imagen B"
                        className="h-28 w-full object-cover"
                      />
                      <figcaption className="bg-white px-2 py-1 text-[8px] font-black uppercase tracking-wider text-[#003B5C]">
                        Imagen B
                      </figcaption>
                    </figure>
                  )}
                </div>
              )}
            </div>

            {datos.hallazgos && datos.hallazgos.length > 0 && (
              <div className="border-t border-slate-200 px-5 py-4">
                <p className="text-[9px] font-black uppercase tracking-[0.18em] text-slate-500">
                  Hallazgos de la comparación
                </p>
                <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto">
                  {datos.hallazgos.map((hallazgo, indice) => (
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
                  ))}
                </div>
              </div>
            )}

            <div className="border-t border-slate-200 px-5 py-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[9px] font-black uppercase tracking-[0.18em] text-slate-500">
                    Hallazgos asociados
                  </p>
                  <p className="mt-1 text-[10px] font-medium text-slate-400">
                    Puedes agregar incidencias al informe.
                  </p>
                </div>
                <span className="text-[9px] font-black uppercase tracking-wider text-[#0F766E]">
                  {formulario.incidentIds.length} seleccionadas
                </span>
              </div>

              {incidencias.length === 0 ? (
                <p className="mt-3 text-[10px] font-medium text-slate-400">
                  No hay incidencias registradas.
                </p>
              ) : (
                <div className="mt-3 grid max-h-40 gap-2 overflow-y-auto md:grid-cols-2">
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
              )}
            </div>

            {error && (
              <div className="border-t border-red-200 bg-red-50 px-5 py-3 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <label className="flex items-center gap-2 text-[10px] font-bold text-slate-500">
                <input
                  type="checkbox"
                  checked={formulario.incluirComparacion}
                  onChange={(event) =>
                    actualizar('incluirComparacion', event.target.checked)
                  }
                  className="h-4 w-4 accent-[#0F766E]"
                />
                Incluir comparación
              </label>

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
                  onClick={() => void guardar(true)}
                  disabled={guardando || cargando}
                >
                  <FileDown className="h-4 w-4" />
                  Guardar y descargar PDF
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
