import { useEffect, useState, type ReactNode } from 'react';
import { Ban, Plus, Save, Users } from 'lucide-react';
import { ModuloButton } from '@/components/ModuloButton';
import {
  adminService,
  type UsuarioAdmin,
} from '@/services/admin.service';
import { ui } from '@/utils/SwalService';

const ROLES = [
  { value: 'ADMIN', label: 'Administrador' },
  { value: 'OPERADOR', label: 'Usuario' },
];

const INICIAL = {
  nombre: '',
  email: '',
  rol: 'OPERADOR',
  password: '',
  activo: true,
};

export const AdministracionUsuarios = () => {
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[]>([]);
  const [editando, setEditando] = useState<number | null>(null);
  const [formulario, setFormulario] = useState(INICIAL);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;
    adminService
      .listarUsuarios()
      .then((lista) => {
        if (activo) setUsuarios(lista);
      })
      .catch((excepcion) => {
        if (activo) setError(
          excepcion instanceof Error ? excepcion.message : 'No fue posible cargar usuarios.',
        );
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, []);

  const nuevo = () => {
    setEditando(null);
    setFormulario(INICIAL);
    setError(null);
  };

  const seleccionar = (usuario: UsuarioAdmin) => {
    setEditando(usuario.idUsuario);
    setFormulario({
      nombre: usuario.nombre,
      email: usuario.email,
      rol: usuario.rol,
      password: '',
      activo: usuario.activo,
    });
    setError(null);
  };

  const guardar = async () => {
    if (guardando) return;
    setGuardando(true);
    setError(null);
    try {
      const guardado = await adminService.guardarUsuario(editando, {
        ...formulario,
        password: formulario.password || undefined,
      });
      setUsuarios((actual) => {
        const existe = actual.some((x) => x.idUsuario === guardado.idUsuario);
        return existe
          ? actual.map((x) => (x.idUsuario === guardado.idUsuario ? guardado : x))
          : [...actual, guardado];
      });
      setEditando(guardado.idUsuario);
      setFormulario((actual) => ({ ...actual, password: '' }));
      ui.exito('Usuario guardado');
    } catch (excepcion) {
      setError(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible guardar el usuario.',
      );
    } finally {
      setGuardando(false);
    }
  };

  const desactivar = async () => {
    if (!editando) return;
    const confirmar = await ui.confirmar(
      'Desactivar usuario',
      'El usuario no podrÃ¡ iniciar sesiÃ³n nuevamente.',
    );
    if (!confirmar) return;
    try {
      await adminService.desactivarUsuario(editando);
      setUsuarios((actual) =>
        actual.map((x) =>
          x.idUsuario === editando ? { ...x, activo: false } : x,
        ),
      );
      setFormulario((actual) => ({ ...actual, activo: false }));
      ui.exito('Usuario desactivado');
    } catch (excepcion) {
      ui.error(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible desactivar el usuario.',
      );
    }
  };

  if (cargando) {
    return (
      <div className="border border-slate-200 bg-white px-6 py-14 text-center text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
        Cargando usuarios...
      </div>
    );
  }

  return (
    <section className="grid gap-4 lg:grid-cols-[1fr_380px]">
      <div className="border border-slate-200 bg-white shadow-sm">
        <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div>
            <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
              Usuarios del sistema
            </p>
            <p className="mt-1 text-[10px] font-medium text-slate-400">
              Administra el acceso de los usuarios.
            </p>
          </div>
          <button
            type="button"
            onClick={nuevo}
            className="inline-flex items-center gap-1.5 border border-slate-200 bg-white px-2.5 py-2 text-[8px] font-black uppercase tracking-wider text-[#0F766E] hover:bg-[#0F766E]/5"
          >
            <Plus className="h-3.5 w-3.5" />
            Nuevo
          </button>
        </header>
        <div className="divide-y divide-slate-100">
          {usuarios.map((usuario) => (
            <button
              key={usuario.idUsuario}
              type="button"
              onClick={() => seleccionar(usuario)}
              className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-sky-50 ${
                editando === usuario.idUsuario ? 'bg-sky-50' : ''
              }`}
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center border border-slate-200 bg-slate-50 text-[#0F766E]">
                <Users className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[10px] font-black uppercase tracking-wider text-[#003B5C]">
                  {usuario.nombre}
                </span>
                <span className="mt-0.5 block truncate text-[10px] font-medium text-slate-400">
                  {usuario.email}
                </span>
              </span>
              <span className="text-[8px] font-black uppercase tracking-wider text-slate-400">
                {usuario.rol}
              </span>
              <span
                className={`border px-2 py-1 text-[7px] font-black uppercase tracking-wider ${
                  usuario.activo
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-slate-50 text-slate-400'
                }`}
              >
                {usuario.activo ? 'Activo' : 'Inactivo'}
              </span>
            </button>
          ))}
        </div>
      </div>

      <article className="border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
          {editando ? 'Editar usuario' : 'Nuevo usuario'}
        </p>
        {error && (
          <p className="mt-3 border border-red-200 bg-red-50 px-3 py-2 text-[10px] font-medium text-red-700">
            {error}
          </p>
        )}
        <div className="mt-3 space-y-3">
          <Campo etiqueta="Nombre">
            <input
              value={formulario.nombre}
              onChange={(event) =>
                setFormulario((actual) => ({
                  ...actual,
                  nombre: event.target.value,
                }))
              }
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="Email">
            <input
              type="email"
              value={formulario.email}
              onChange={(event) =>
                setFormulario((actual) => ({
                  ...actual,
                  email: event.target.value,
                }))
              }
              className={INPUT}
            />
          </Campo>
          <Campo etiqueta="Rol">
            <select
              value={formulario.rol}
              onChange={(event) =>
                setFormulario((actual) => ({
                  ...actual,
                  rol: event.target.value,
                }))
              }
              className={INPUT}
            >
              {ROLES.map((rol) => (
                <option key={rol.value} value={rol.value}>
                  {rol.label}
                </option>
              ))}
            </select>
          </Campo>
          <Campo etiqueta="ContraseÃ±a">
            <input
              type="password"
              value={formulario.password}
              onChange={(event) =>
                setFormulario((actual) => ({
                  ...actual,
                  password: event.target.value,
                }))
              }
              placeholder={editando ? 'Dejar vacÃ­o para mantener' : 'Epa2026!'}
              className={INPUT}
            />
          </Campo>
          <label className="flex items-center gap-2 text-[10px] font-bold text-slate-500">
            <input
              type="checkbox"
              checked={formulario.activo}
              onChange={(event) =>
                setFormulario((actual) => ({
                  ...actual,
                  activo: event.target.checked,
                }))
              }
              className="h-4 w-4 accent-[#0F766E]"
            />
            Usuario activo
          </label>
        </div>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {editando && (
            <ModuloButton variant="danger" onClick={() => void desactivar()}>
              <Ban className="h-4 w-4" />
              Desactivar
            </ModuloButton>
          )}
          <ModuloButton onClick={() => void guardar()} disabled={guardando}>
            <Save className="h-4 w-4" />
            Guardar
          </ModuloButton>
        </div>
      </article>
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

