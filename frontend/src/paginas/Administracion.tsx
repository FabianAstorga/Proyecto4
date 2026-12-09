import { useEffect, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Ban,
  CalendarDays,
  Plus,
  Save,
  Scan,
  Settings,
  Tag,
  Users,
} from 'lucide-react';
import { ModuloButton } from '@/components/ModuloButton';
import { ModuloHeader } from '@/components/ModuloHeader';
import { useAuth } from '@/context/AuthContext';
import { AdministracionRoi } from '@/components/AdministracionRoi';
import { AdministracionFechas } from '@/components/AdministracionFechas';
import { AdministracionUsuarios } from '@/paginas/AdministracionUsuarios';
import {
  adminService,
  type CategoriaAdmin,
} from '@/services/admin.service';
import { ui } from '@/utils/SwalService';

type Tab = 'categorias' | 'roi' | 'fechas' | 'usuarios';

interface FormCategoria {
  nombre: string;
  descripcion: string;
  color: string;
  activo: boolean;
}

const CATEGORIA_INICIAL: FormCategoria = {
  nombre: '',
  descripcion: '',
  color: '#0EA5E9',
  activo: true,
};

export const Administracion = () => {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<Tab>(
    searchParams.get('tab') === 'roi' ? 'roi' : 'categorias',
  );
  const [categorias, setCategorias] = useState<CategoriaAdmin[]>([]);
  const [categoriaEditando, setCategoriaEditando] = useState<number | null>(null);
  const [formCategoria, setFormCategoria] =
    useState<FormCategoria>(CATEGORIA_INICIAL);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = async () => {
    setCargando(true);
    setError(null);
    try {
      const listaCategorias = await adminService.listarCategorias();
      setCategorias(listaCategorias);
    } catch (excepcion) {
      setError(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible cargar la administración.',
      );
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    void cargar();
  }, []);

  const seleccionarCategoria = (categoria: CategoriaAdmin) => {
    setCategoriaEditando(categoria.idCategoria);
    setFormCategoria({
      nombre: categoria.nombre,
      descripcion: categoria.descripcion,
      color: categoria.color,
      activo: categoria.activo,
    });
    setError(null);
  };

  const nuevaCategoria = () => {
    setCategoriaEditando(null);
    setFormCategoria(CATEGORIA_INICIAL);
    setError(null);
  };

  const guardarCategoria = async () => {
    if (guardando) return;
    setGuardando(true);
    setError(null);
    try {
      const guardada = await adminService.guardarCategoria(
        categoriaEditando,
        formCategoria,
      );
      setCategorias((actual) => {
        const existe = actual.some((x) => x.idCategoria === guardada.idCategoria);
        return existe
          ? actual.map((x) =>
              x.idCategoria === guardada.idCategoria ? guardada : x,
            )
          : [...actual, guardada].sort((a, b) =>
              a.nombre.localeCompare(b.nombre),
            );
      });
      setCategoriaEditando(guardada.idCategoria);
      ui.exito('Categoría guardada', 'Los cambios quedaron registrados.');
    } catch (excepcion) {
      setError(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible guardar la categoría.',
      );
    } finally {
      setGuardando(false);
    }
  };

  const desactivarCategoria = async (categoria: CategoriaAdmin) => {
    const confirmar = await ui.confirmar(
      'Desactivar categoría',
      `La categoría ${categoria.nombre} dejará de estar disponible para nuevas clasificaciones.`,
    );
    if (!confirmar) return;
    try {
      await adminService.desactivarCategoria(categoria.idCategoria);
      setCategorias((actual) =>
        actual.map((x) =>
          x.idCategoria === categoria.idCategoria ? { ...x, activo: false } : x,
        ),
      );
      ui.exito('Categoría desactivada');
    } catch (excepcion) {
      ui.error(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible desactivar la categoría.',
      );
    }
  };

  if (user?.rol !== 'Admin') {
    return (
      <div className="page-fill flex items-center justify-center bg-white/95 p-6">
        <div className="w-full max-w-lg border border-red-200 bg-red-50 px-6 py-8 text-center shadow-sm">
          <p className="text-sm font-black uppercase tracking-tight text-red-700">
            Acceso restringido
          </p>
          <p className="mt-2 text-xs font-medium text-red-500">
            Esta sección está disponible solo para administradores.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-fill flex flex-col bg-white/95">
      <ModuloHeader
        icon={Settings}
        title="Administración"
        subtitle="Gestiona usuarios, categorías, ROI y fechas favoritas."
      />

      <div className="flex-1 space-y-4 p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-2 border border-slate-200 bg-white p-1.5">
          <button
            type="button"
            onClick={() => setTab('categorias')}
            className={`inline-flex items-center gap-2 px-3 py-2 text-[9px] font-black uppercase tracking-wider transition-colors ${
              tab === 'categorias'
                ? 'bg-[#003B5C] text-white'
                : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            <Tag className="h-3.5 w-3.5" />
            Categorías
          </button>
          <button
            type="button"
            onClick={() => setTab('roi')}
            className={`inline-flex items-center gap-2 px-3 py-2 text-[9px] font-black uppercase tracking-wider transition-colors ${
              tab === 'roi'
                ? 'bg-[#003B5C] text-white'
                : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            <Scan className="h-3.5 w-3.5" />
            ROI
          </button>
          <button
            type="button"
            onClick={() => setTab('fechas')}
            className={`inline-flex items-center gap-2 px-3 py-2 text-[9px] font-black uppercase tracking-wider transition-colors ${
              tab === 'fechas'
                ? 'bg-[#003B5C] text-white'
                : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Fechas favoritas
          </button>
          <button
            type="button"
            onClick={() => setTab('usuarios')}
            className={`inline-flex items-center gap-2 px-3 py-2 text-[9px] font-black uppercase tracking-wider transition-colors ${
              tab === 'usuarios'
                ? 'bg-[#003B5C] text-white'
                : 'text-slate-500 hover:bg-slate-50'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Usuarios
          </button>
        </div>

        {error && (
          <div className="border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        {cargando ? (
          <div className="border border-slate-200 bg-white px-6 py-14 text-center text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
            Cargando administración...
          </div>
        ) : tab === 'categorias' ? (
          <section className="grid gap-4 lg:grid-cols-[1fr_380px]">
            <div className="border border-slate-200 bg-white shadow-sm">
              <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <div>
                  <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
                    Categorías registradas
                  </p>
                  <p className="mt-1 text-[10px] font-medium text-slate-400">
                    Categorías disponibles para clasificar hallazgos.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={nuevaCategoria}
                  className="inline-flex items-center gap-1.5 border border-slate-200 bg-white px-2.5 py-2 text-[8px] font-black uppercase tracking-wider text-[#0F766E] hover:bg-[#0F766E]/5"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nueva
                </button>
              </header>
              <div className="divide-y divide-slate-100">
                {categorias.map((categoria) => (
                  <button
                    key={categoria.idCategoria}
                    type="button"
                    onClick={() => seleccionarCategoria(categoria)}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-sky-50 ${
                      categoriaEditando === categoria.idCategoria ? 'bg-sky-50' : ''
                    }`}
                  >
                    <span
                      className="h-8 w-1 shrink-0"
                      style={{ backgroundColor: categoria.color }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[10px] font-black uppercase tracking-wider text-[#003B5C]">
                        {categoria.nombre}
                      </span>
                      <span className="mt-0.5 block truncate text-[10px] font-medium text-slate-400">
                        {categoria.descripcion || 'Sin descripción'}
                      </span>
                    </span>
                    <span
                      className={`border px-2 py-1 text-[7px] font-black uppercase tracking-wider ${
                        categoria.activo
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-slate-50 text-slate-400'
                      }`}
                    >
                      {categoria.activo ? 'Activa' : 'Inactiva'}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <article className="border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
                {categoriaEditando ? 'Editar categoría' : 'Nueva categoría'}
              </p>
              <div className="mt-3 space-y-3">
                <Campo etiqueta="Nombre">
                  <input
                    value={formCategoria.nombre}
                    onChange={(event) =>
                      setFormCategoria((actual) => ({
                        ...actual,
                        nombre: event.target.value,
                      }))
                    }
                    className={INPUT}
                    placeholder="Congestión"
                  />
                </Campo>
                <Campo etiqueta="Descripción">
                  <textarea
                    value={formCategoria.descripcion}
                    onChange={(event) =>
                      setFormCategoria((actual) => ({
                        ...actual,
                        descripcion: event.target.value,
                      }))
                    }
                    rows={3}
                    className={`${INPUT} resize-none`}
                  />
                </Campo>
                <Campo etiqueta="Color">
                  <input
                    type="color"
                    value={formCategoria.color}
                    onChange={(event) =>
                      setFormCategoria((actual) => ({
                        ...actual,
                        color: event.target.value,
                      }))
                    }
                    className="h-10 w-full cursor-pointer border border-slate-200 bg-white p-1"
                  />
                </Campo>
                <label className="flex items-center gap-2 text-[10px] font-bold text-slate-500">
                  <input
                    type="checkbox"
                    checked={formCategoria.activo}
                    onChange={(event) =>
                      setFormCategoria((actual) => ({
                        ...actual,
                        activo: event.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-[#0F766E]"
                  />
                  Categoría activa
                </label>
              </div>
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                {categoriaEditando && (
                  <ModuloButton
                    variant="danger"
                    onClick={() => {
                      const categoria = categorias.find(
                        (x) => x.idCategoria === categoriaEditando,
                      );
                      if (categoria) void desactivarCategoria(categoria);
                    }}
                  >
                    <Ban className="h-4 w-4" />
                    Desactivar
                  </ModuloButton>
                )}
                <ModuloButton
                  onClick={() => void guardarCategoria()}
                  disabled={guardando}
                >
                  <Save className="h-4 w-4" />
                  Guardar
                </ModuloButton>
              </div>
            </article>
          </section>
        ) : tab === 'roi' ? (
          <AdministracionRoi />
        ) : tab === 'fechas' ? (
          <AdministracionFechas />
        ) : (
          <AdministracionUsuarios />
        )}
      </div>
    </div>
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
