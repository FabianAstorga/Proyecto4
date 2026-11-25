import { useEffect, useState } from 'react';
import { Calendar, Columns2, X } from 'lucide-react';
import { ModuloButton } from '@/components/ModuloButton';
import { ModuloHeader } from '@/components/ModuloHeader';
import {
  comparacionesService,
  type ComparacionHistorial,
} from '@/services/comparaciones.service';

export const Comparaciones = () => {
  const [comparaciones, setComparaciones] = useState<ComparacionHistorial[]>([]);
  const [detalle, setDetalle] = useState<ComparacionHistorial | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;
    comparacionesService
      .listar()
      .then((lista) => {
        if (activo) setComparaciones(lista);
      })
      .catch((excepcion) => {
        if (activo) {
          setError(
            excepcion instanceof Error
              ? excepcion.message
              : 'No fue posible cargar el historial.',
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

  return (
    <div className="min-h-full bg-white/95">
      <ModuloHeader
        icon={Columns2}
        title="Historial de comparaciones"
        subtitle="Consulta las comparaciones realizadas desde el comparador y desde YOLO."
      />

      <div className="p-4 md:p-6">
        <section className="border border-slate-200 bg-white shadow-sm">
          <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
                Comparaciones registradas
              </p>
              <p className="mt-1 text-[10px] font-medium text-slate-400">
                Cada ejecución deja un registro con su resultado y fecha.
              </p>
            </div>
            <ModuloButton variant="secondary" onClick={() => window.location.reload()}>
              Actualizar
            </ModuloButton>
          </header>

          {error && (
            <div className="border-b border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {cargando ? (
            <div className="px-6 py-14 text-center text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
              Cargando historial...
            </div>
          ) : comparaciones.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <p className="text-sm font-black uppercase tracking-tight text-[#003B5C]">
                Aún no hay comparaciones registradas
              </p>
              <p className="mt-2 text-xs font-medium text-slate-400">
                Realiza una comparación en el comparador o en YOLO para comenzar.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {comparaciones.map((comparacion) => (
                <button
                  key={comparacion.idComparacion}
                  type="button"
                  onClick={() => setDetalle(comparacion)}
                  className="group grid w-full gap-3 px-4 py-3 text-left transition-colors hover:bg-sky-50 hover:shadow-[inset_3px_0_0_#0F766E] md:grid-cols-[120px_1fr_auto]"
                >
                  <span className="text-[9px] font-black uppercase tracking-wider text-[#0F766E]">
                    {comparacion.modulo}
                  </span>
                  <span>
                    <span className="block text-sm font-black uppercase tracking-tight text-[#003B5C]">
                      {texto(comparacion.datos, 'titulo') ||
                        texto(comparacion.datos, 'prompt') ||
                        'Comparación visual'}
                    </span>
                    <span className="mt-1 flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      <Calendar className="h-3 w-3 text-[#0EA5E9]" />
                      {new Date(comparacion.creadoEn).toLocaleString('es-CL')}
                    </span>
                  </span>
                  <span className="text-[8px] font-black uppercase tracking-wider text-slate-400 opacity-0 transition-opacity group-hover:opacity-100">
                    Abrir
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {detalle && (
        <div className="fixed inset-0 z-[200] flex items-start justify-center overflow-y-auto bg-[#001a35]/65 p-4 pt-20 backdrop-blur-sm">
          <button
            type="button"
            aria-label="Cerrar"
            onClick={() => setDetalle(null)}
            className="absolute inset-0 cursor-default"
          />
          <article className="relative z-10 w-full max-w-2xl border border-white/20 bg-white shadow-[0_40px_100px_rgba(0,0,0,0.45)]">
            <header className="flex items-start justify-between bg-[#003B5C] px-5 py-4 text-white">
              <div>
                <p className="text-[8px] font-black uppercase tracking-[0.2em] text-[#7DD3FC]">
                  Detalle de comparación
                </p>
                <h2 className="mt-1 text-xl font-black uppercase tracking-tight">
                  {detalle.modulo}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDetalle(null)}
                aria-label="Cerrar"
                className="grid h-8 w-8 place-items-center border border-white/20 text-white/70 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </header>
            <div className="grid gap-3 p-5 md:grid-cols-2">
              {Object.entries(detalle.datos).map(([clave, valor]) => (
                <div key={clave}>
                  <p className="text-[8px] font-black uppercase tracking-[0.14em] text-slate-400">
                    {clave}
                  </p>
                  <p className="mt-0.5 break-words text-[10px] font-bold text-slate-700">
                    {typeof valor === 'object'
                      ? JSON.stringify(valor)
                      : String(valor)}
                  </p>
                </div>
              ))}
            </div>
          </article>
        </div>
      )}
    </div>
  );
};

const texto = (datos: Record<string, unknown>, campo: string) => {
  const valor = datos[campo];
  return typeof valor === 'string' ? valor : '';
};
