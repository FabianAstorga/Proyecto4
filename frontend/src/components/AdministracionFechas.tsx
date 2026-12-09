import { useEffect, useState, type ReactNode } from 'react';
import { CalendarDays, Plus, Save } from 'lucide-react';
import { ModuloButton } from '@/components/ModuloButton';
import {
  misionesService,
  type FechaEspecial,
} from '@/services/misiones.service';
import { ui } from '@/utils/SwalService';

const hoy = new Date().toISOString().slice(0, 10);

export const AdministracionFechas = () => {
  const [fechas, setFechas] = useState<FechaEspecial[]>([]);
  const [form, setForm] = useState({
    nombre: '',
    desde: hoy,
    hasta: hoy,
    color: '#F59E0B',
    notas: '',
  });
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = async () => {
    try {
      setFechas(await misionesService.listarFechasEspeciales());
    } catch (excepcion) {
      setError(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible cargar las fechas especiales.',
      );
    }
  };

  useEffect(() => {
    void cargar();
  }, []);

  const guardar = async () => {
    if (!form.nombre.trim() || guardando) return;
    setGuardando(true);
    setError(null);
    try {
      await misionesService.crearFechaEspecial(form);
      setForm({ nombre: '', desde: hoy, hasta: hoy, color: '#F59E0B', notas: '' });
      await cargar();
      ui.exito('Fecha especial guardada');
    } catch (excepcion) {
      setError(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible guardar la fecha especial.',
      );
    } finally {
      setGuardando(false);
    }
  };

  return (
    <section className="grid gap-4 lg:grid-cols-[1fr_380px]">
      <div className="border border-slate-200 bg-white shadow-sm">
        <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div>
            <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
              Fechas favoritas
            </p>
            <p className="mt-1 text-[10px] font-medium text-slate-400">
              Se usarán como base en la comparación por fecha especial.
            </p>
          </div>
        </header>
        <div className="divide-y divide-slate-100">
          {fechas.length === 0 ? (
            <p className="px-4 py-10 text-center text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Sin fechas favoritas registradas.
            </p>
          ) : (
            fechas.map((fecha) => (
              <div
                key={fecha.idFecha}
                className="flex items-center gap-3 px-4 py-3"
              >
                <span
                  className="h-9 w-1 shrink-0 rounded-full"
                  style={{ backgroundColor: fecha.color }}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-[10px] font-black uppercase tracking-wider text-[#003B5C]">
                    {fecha.nombre}
                  </span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-[9px] font-medium text-slate-400">
                    <CalendarDays className="h-3 w-3" />
                    {fecha.desde} al {fecha.hasta}
                  </span>
                  {fecha.notas && (
                    <span className="mt-1 block truncate text-[9px] text-slate-400">
                      {fecha.notas}
                    </span>
                  )}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      <article className="border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
          Nueva fecha favorita
        </p>
        <div className="mt-3 space-y-3">
          <Campo etiqueta="Nombre">
            <input
              value={form.nombre}
              onChange={(event) =>
                setForm((actual) => ({ ...actual, nombre: event.target.value }))
              }
              placeholder="Temporada alta junio"
              className={INPUT}
            />
          </Campo>
          <div className="grid grid-cols-2 gap-2">
            <Campo etiqueta="Desde">
              <input
                type="date"
                value={form.desde}
                onChange={(event) =>
                  setForm((actual) => ({ ...actual, desde: event.target.value }))
                }
                className={INPUT}
              />
            </Campo>
            <Campo etiqueta="Hasta">
              <input
                type="date"
                value={form.hasta}
                onChange={(event) =>
                  setForm((actual) => ({ ...actual, hasta: event.target.value }))
                }
                className={INPUT}
              />
            </Campo>
          </div>
          <Campo etiqueta="Color">
            <input
              type="color"
              value={form.color}
              onChange={(event) =>
                setForm((actual) => ({ ...actual, color: event.target.value }))
              }
              className="h-10 w-full cursor-pointer border border-slate-200 bg-white p-1"
            />
          </Campo>
          <Campo etiqueta="Notas">
            <textarea
              value={form.notas}
              onChange={(event) =>
                setForm((actual) => ({ ...actual, notas: event.target.value }))
              }
              rows={3}
              className={`${INPUT} resize-none`}
              placeholder="Contexto operativo de la fecha"
            />
          </Campo>
        </div>
        {error && (
          <p className="mt-3 border border-red-200 bg-red-50 px-3 py-2 text-[10px] text-red-700">
            {error}
          </p>
        )}
        <div className="mt-4 flex justify-end">
          <ModuloButton onClick={() => void guardar()} disabled={guardando}>
            {guardando ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {guardando ? 'Guardando...' : 'Guardar fecha favorita'}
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
