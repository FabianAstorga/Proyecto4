import { useEffect, useState, type ReactNode } from 'react';
import { Camera, Plus, Save, Trash2, X } from 'lucide-react';
import { ModuloButton } from '@/components/ModuloButton';
import {
  adminService,
  type IncidenciaAdmin,
  type CategoriaAdmin,
  type SectorAdmin,
} from '@/services/admin.service';
import {
  ingestaService,
  type FotografiaGaleria,
} from '@/services/ingesta.service';
import { ui } from '@/utils/SwalService';

interface FormIncidencia {
  idCategoria: number | null;
  descripcion: string;
  estado: string;
  severidad: string;
  idSector: number;
  latitud: string;
  longitud: string;
  fotoIds: number[];
}

const INICIAL: FormIncidencia = {
  idCategoria: null,
  descripcion: '',
  estado: 'Pendiente',
  severidad: 'Media',
  idSector: 0,
  latitud: '',
  longitud: '',
  fotoIds: [],
};

const ESTADOS = ['Pendiente', 'En Gestión', 'Resuelto'];
const SEVERIDADES = ['Alta', 'Media', 'Baja'];

export const AdministracionIncidencias = () => {
  const [incidencias, setIncidencias] = useState<IncidenciaAdmin[]>([]);
  const [categorias, setCategorias] = useState<CategoriaAdmin[]>([]);
  const [sectores, setSectores] = useState<SectorAdmin[]>([]);
  const [fotos, setFotos] = useState<FotografiaGaleria[]>([]);
  const [editando, setEditando] = useState<number | null>(null);
  const [formulario, setFormulario] = useState<FormIncidencia>(INICIAL);
  const [historial, setHistorial] = useState<IncidenciaAdmin['historial']>([]);
  const [selectorEvidencias, setSelectorEvidencias] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = async () => {
    setCargando(true);
    setError(null);
    try {
      const [listaIncidencias, listaCategorias, listaSectores, listaFotos] =
        await Promise.all([
          adminService.listarIncidencias(),
          adminService.listarCategorias(),
          adminService.listarSectores(),
          ingestaService.listarFotografias(),
        ]);
      setIncidencias(listaIncidencias);
      setCategorias(listaCategorias.filter((x) => x.activo));
      setSectores(listaSectores.filter((x) => x.activo));
      setFotos(listaFotos);
    } catch (excepcion) {
      setError(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible cargar las incidencias.',
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargar();
  }, []);

  const nuevo = () => {
    setEditando(null);
    setFormulario({
      ...INICIAL,
      idSector: sectores[0]?.idSector ?? 0,
      idCategoria: categorias[0]?.idCategoria ?? null,
    });
    setHistorial([]);
    setError(null);
  };

  const seleccionar = (incidencia: IncidenciaAdmin) => {
    setEditando(incidencia.idIncidencia);
    setFormulario({
      idCategoria: incidencia.idCategoria,
      descripcion: incidencia.descripcion,
      estado: incidencia.estado,
      severidad: incidencia.severidad,
      idSector: incidencia.idSector,
      latitud: incidencia.latitud?.toString() ?? '',
      longitud: incidencia.longitud?.toString() ?? '',
      fotoIds: incidencia.evidencias.map((evidencia) => evidencia.idFoto),
    });
    setHistorial(incidencia.historial);
    setError(null);
  };

  const alternarFoto = (idFoto: number) => {
    setFormulario((actual) => ({
      ...actual,
      fotoIds: actual.fotoIds.includes(idFoto)
        ? actual.fotoIds.filter((id) => id !== idFoto)
        : [...actual.fotoIds, idFoto],
    }));
  };

  const guardar = async () => {
    if (guardando) return;
    setGuardando(true);
    setError(null);
    try {
      const guardada = await adminService.guardarIncidencia(editando, {
        idCategoria: formulario.idCategoria,
        descripcion: formulario.descripcion,
        estado: formulario.estado,
        severidad: formulario.severidad,
        idSector: formulario.idSector,
        latitud: formulario.latitud ? Number(formulario.latitud) : null,
        longitud: formulario.longitud ? Number(formulario.longitud) : null,
        fotoIds: formulario.fotoIds,
      });
      setIncidencias((actual) => {
        const existe = actual.some(
          (x) => x.idIncidencia === guardada.idIncidencia,
        );
        return existe
          ? actual.map((x) =>
              x.idIncidencia === guardada.idIncidencia ? guardada : x,
            )
          : [guardada, ...actual];
      });
      setEditando(guardada.idIncidencia);
      setHistorial(guardada.historial);
      ui.exito('Incidencia guardada');
    } catch (excepcion) {
      setError(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible guardar la incidencia.',
      );
    } finally {
      setGuardando(false);
    }
  };

  const eliminar = async () => {
    if (!editando) return;
    const confirmar = await ui.confirmar(
      'Eliminar incidencia',
      'La incidencia se eliminará del sistema.',
    );
    if (!confirmar) return;

    try {
      await adminService.eliminarIncidencia(editando);
      setIncidencias((actual) =>
        actual.filter((x) => x.idIncidencia !== editando),
      );
      nuevo();
      ui.exito('Incidencia eliminada');
    } catch (excepcion) {
      ui.error(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible eliminar la incidencia.',
      );
    }
  };

  if (cargando) {
    return (
      <div className="border border-slate-200 bg-white px-6 py-14 text-center text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
        Cargando incidencias...
      </div>
    );
  }

  const incidenciaSeleccionada = editando
    ? incidencias.find((incidencia) => incidencia.idIncidencia === editando)
    : undefined;

  const evidenciasAsignadas = formulario.fotoIds.flatMap((idFoto) => {
    const evidencia = incidenciaSeleccionada?.evidencias.find(
      (item) => item.idFoto === idFoto,
    );
    if (evidencia) return [evidencia];

    const foto = fotos.find((item) => item.idFoto === idFoto);
    return foto
      ? [
          {
            idFoto: foto.idFoto,
            nombreArchivo: foto.nombreArchivo,
            url: foto.url,
            tipo: 'DETALLE',
            orden: 0,
          },
        ]
      : [];
  });

  return (
    <section className="grid gap-4 lg:grid-cols-[1fr_440px]">
      <div className="border border-slate-200 bg-white shadow-sm">
        <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div>
            <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
              Incidencias registradas
            </p>
            <p className="mt-1 text-[10px] font-medium text-slate-400">
              Hallazgos asociados a sectores y categorías.
            </p>
          </div>
          <button
            type="button"
            onClick={nuevo}
            className="inline-flex items-center gap-1.5 border border-slate-200 bg-white px-2.5 py-2 text-[8px] font-black uppercase tracking-wider text-[#0F766E] hover:bg-[#0F766E]/5"
          >
            <Plus className="h-3.5 w-3.5" />
            Nueva
          </button>
        </header>

        {error && (
          <div className="border-b border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <div className="max-h-[620px] divide-y divide-slate-100 overflow-y-auto">
          {incidencias.length === 0 ? (
            <p className="px-4 py-10 text-center text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Sin incidencias registradas.
            </p>
          ) : (
            incidencias.map((incidencia) => (
              <button
                key={incidencia.idIncidencia}
                type="button"
                onClick={() => seleccionar(incidencia)}
                className={`flex w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-sky-50 ${
                  editando === incidencia.idIncidencia ? 'bg-sky-50' : ''
                }`}
              >
                <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center border border-slate-200 bg-slate-50 text-[#0F766E]">
                  <Camera className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-[9px] font-black uppercase tracking-wider text-[#003B5C]">
                      {incidencia.codigoIncidencia}
                    </span>
                    <span className="border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[7px] font-black uppercase tracking-wider text-slate-500">
                      {incidencia.estado}
                    </span>
                    <span className="text-[7px] font-black uppercase tracking-wider text-slate-400">
                      {incidencia.severidad}
                    </span>
                  </span>
                  <span className="mt-1 block line-clamp-2 text-[10px] font-medium text-slate-500">
                    {incidencia.descripcion}
                  </span>
                  <span className="mt-1 block text-[8px] font-bold uppercase tracking-wider text-slate-400">
                    {incidencia.categoria} · {incidencia.sectorCodigo}
                  </span>
                </span>
                <span className="text-[8px] font-black text-slate-400">
                  {incidencia.evidencias.length} evid.
                </span>
              </button>
            ))
          )}
        </div>
      </div>

      <article className="border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
          {editando ? 'Editar incidencia' : 'Nueva incidencia'}
        </p>

        <div className="mt-3 space-y-3">
          <Campo etiqueta="Categoría">
            <select
              value={formulario.idCategoria ?? ''}
              onChange={(event) =>
                setFormulario((actual) => ({
                  ...actual,
                  idCategoria: event.target.value
                    ? Number(event.target.value)
                    : null,
                }))
              }
              className={INPUT}
            >
              <option value="">Seleccionar categoría</option>
              {categorias.map((categoria) => (
                <option key={categoria.idCategoria} value={categoria.idCategoria}>
                  {categoria.nombre}
                </option>
              ))}
            </select>
          </Campo>

          <Campo etiqueta="Sector">
            <select
              value={formulario.idSector}
              onChange={(event) =>
                setFormulario((actual) => ({
                  ...actual,
                  idSector: Number(event.target.value),
                }))
              }
              className={INPUT}
            >
              <option value={0}>Seleccionar sector</option>
              {sectores.map((sector) => (
                <option key={sector.idSector} value={sector.idSector}>
                  {sector.codigo} · {sector.nombre}
                </option>
              ))}
            </select>
          </Campo>

          <Campo etiqueta="Descripción">
            <textarea
              value={formulario.descripcion}
              onChange={(event) =>
                setFormulario((actual) => ({
                  ...actual,
                  descripcion: event.target.value,
                }))
              }
              rows={3}
              className={`${INPUT} resize-none`}
              placeholder="Describe el hallazgo..."
            />
          </Campo>

          <div className="grid grid-cols-2 gap-2">
            <Campo etiqueta="Estado">
              <select
                value={formulario.estado}
                onChange={(event) =>
                  setFormulario((actual) => ({
                    ...actual,
                    estado: event.target.value,
                  }))
                }
                className={INPUT}
              >
                {ESTADOS.map((estado) => (
                  <option key={estado} value={estado}>
                    {estado}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Severidad">
              <select
                value={formulario.severidad}
                onChange={(event) =>
                  setFormulario((actual) => ({
                    ...actual,
                    severidad: event.target.value,
                  }))
                }
                className={INPUT}
              >
                {SEVERIDADES.map((severidad) => (
                  <option key={severidad} value={severidad}>
                    {severidad}
                  </option>
                ))}
              </select>
            </Campo>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Campo etiqueta="Latitud">
              <input
                type="number"
                step="any"
                value={formulario.latitud}
                onChange={(event) =>
                  setFormulario((actual) => ({
                    ...actual,
                    latitud: event.target.value,
                  }))
                }
                className={INPUT}
                placeholder="-18.3986"
              />
            </Campo>
            <Campo etiqueta="Longitud">
              <input
                type="number"
                step="any"
                value={formulario.longitud}
                onChange={(event) =>
                  setFormulario((actual) => ({
                    ...actual,
                    longitud: event.target.value,
                  }))
                }
                className={INPUT}
                placeholder="-70.2872"
              />
            </Campo>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <p className="text-[8px] font-black uppercase tracking-[0.16em] text-slate-400">
                Evidencias asignadas
              </p>
              <button
                type="button"
                onClick={() => setSelectorEvidencias(true)}
                className="border border-slate-200 bg-white px-2 py-1 text-[8px] font-black uppercase tracking-wider text-[#0F766E] hover:bg-[#0F766E]/5"
              >
                Seleccionar
              </button>
            </div>

            {evidenciasAsignadas.length === 0 ? (
              <div className="border border-dashed border-slate-200 bg-slate-50 px-3 py-4 text-center text-[9px] font-medium text-slate-400">
                Sin evidencias asignadas.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 border border-slate-200 bg-slate-50 p-2">
                {evidenciasAsignadas.map((evidencia) => (
                  <div
                    key={evidencia.idFoto}
                    className="group relative overflow-hidden border border-[#0F766E]/40 bg-white"
                  >
                    {evidencia.url ? (
                      <img
                        src={evidencia.url}
                        alt={evidencia.nombreArchivo}
                        className="h-16 w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-16 w-full flex-col items-center justify-center gap-1 bg-slate-100 px-1 text-center text-[7px] font-bold text-slate-400">
                        <Camera className="h-3.5 w-3.5" />
                        <span className="line-clamp-2 break-all">
                          {evidencia.nombreArchivo}
                        </span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => alternarFoto(evidencia.idFoto)}
                      title="Quitar evidencia"
                      aria-label={`Quitar ${evidencia.nombreArchivo}`}
                      className="absolute right-1 top-1 grid h-4 w-4 place-items-center bg-red-600 text-white opacity-0 transition-opacity group-hover:opacity-100"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {historial.length > 0 && (
          <div className="mt-4 border-t border-slate-200 pt-3">
            <p className="text-[8px] font-black uppercase tracking-[0.16em] text-slate-400">
              Historial de estado
            </p>
            <div className="mt-1 space-y-1">
              {historial.map((item) => (
                <p key={`${item.fechaCambio}-${item.estadoNuevo}`} className="text-[9px] font-medium text-slate-500">
                  {new Date(item.fechaCambio).toLocaleString('es-CL')} ·{' '}
                  {item.estadoAnterior ?? 'Inicial'} → {item.estadoNuevo}
                </p>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {editando && (
            <ModuloButton variant="danger" onClick={() => void eliminar()}>
              <Trash2 className="h-4 w-4" />
              Eliminar
            </ModuloButton>
          )}
          <ModuloButton onClick={() => void guardar()} disabled={guardando}>
            <Save className="h-4 w-4" />
            {guardando ? 'Guardando...' : 'Guardar'}
          </ModuloButton>
        </div>
      </article>

      {selectorEvidencias && (
        <div className="fixed inset-0 z-[160] flex items-start justify-center overflow-y-auto bg-slate-950/60 p-4 pt-20 backdrop-blur-sm">
          <button
            type="button"
            aria-label="Cerrar selector de evidencias"
            onClick={() => setSelectorEvidencias(false)}
            className="absolute inset-0 cursor-default"
          />
          <div className="relative z-10 w-full max-w-3xl border border-white/20 bg-white shadow-2xl">
            <header className="flex items-start justify-between border-b border-slate-200 bg-[#003B5C] px-5 py-4 text-white">
              <div>
                <p className="text-[8px] font-black uppercase tracking-[0.2em] text-[#7DD3FC]">
                  Evidencias fotográficas
                </p>
                <h3 className="mt-1 text-lg font-black uppercase tracking-tight">
                  Fotos disponibles
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectorEvidencias(false)}
                aria-label="Cerrar"
                className="grid h-8 w-8 place-items-center border border-white/20 text-white/70 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            <div className="max-h-[55vh] overflow-y-auto p-4">
              {fotos.length === 0 ? (
                <p className="py-10 text-center text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  No hay fotografías cargadas.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                  {fotos.map((foto) => {
                    const activa = formulario.fotoIds.includes(foto.idFoto);
                    return (
                      <button
                        key={foto.idFoto}
                        type="button"
                        onClick={() => alternarFoto(foto.idFoto)}
                        className={`group relative overflow-hidden border-2 text-left ${
                          activa
                            ? 'border-[#0F766E]'
                            : 'border-transparent hover:border-slate-300'
                        }`}
                        title={foto.nombreArchivo}
                      >
                        <img
                          src={foto.url}
                          alt={foto.nombreArchivo}
                          className="h-24 w-full object-cover"
                        />
                        {activa && (
                          <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center bg-[#0F766E] text-[10px] font-black text-white">
                            ✓
                          </span>
                        )}
                        <span className="block truncate bg-white px-1.5 py-1 text-[7px] font-bold text-slate-500">
                          {foto.nombreArchivo}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <footer className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3">
              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                {formulario.fotoIds.length} seleccionadas
              </p>
              <button
                type="button"
                onClick={() => setSelectorEvidencias(false)}
                className="border border-slate-200 bg-white px-3 py-2 text-[9px] font-black uppercase tracking-wider text-[#0F766E] hover:bg-[#0F766E]/5"
              >
                Listo
              </button>
            </footer>
          </div>
        </div>
      )}
    </section>
  );
};

const INPUT =
  'w-full border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-800 outline-none transition-colors placeholder:text-slate-400 focus:border-[#0F766E] focus:bg-white';

const Campo = ({
  etiqueta,
  children,
}: {
  etiqueta: string;
  children: ReactNode;
}) => (
  <label className="block">
    <span className="mb-1.5 block text-[8px] font-black uppercase tracking-[0.16em] text-slate-400">
      {etiqueta}
    </span>
    {children}
  </label>
);
