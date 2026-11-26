import { useEffect, useState } from 'react';
import { Calendar, Columns2 } from 'lucide-react';
import { ModuloButton } from '@/components/ModuloButton';
import { ModuloHeader } from '@/components/ModuloHeader';
import {
  comparacionesService,
  type ComparacionHistorial,
} from '@/services/comparaciones.service';

export const Comparaciones = () => {
  const [comparaciones, setComparaciones] = useState<ComparacionHistorial[]>([]);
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
    <div className="page-fill flex flex-col bg-white/95">
      <ModuloHeader
        icon={Columns2}
        title="Historial de comparaciones"
        subtitle="Consulta las comparaciones realizadas desde el comparador y desde YOLO."
      />

      <div className="flex flex-1 flex-col p-4 md:p-6">
        <section className="flex flex-1 flex-col border border-slate-200 bg-white shadow-sm">
          <header className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
              Comparaciones registradas
            </p>
            <ModuloButton
              variant="secondary"
              onClick={() => window.location.reload()}
            >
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
                <div
                  key={comparacion.idComparacion}
                  className="grid w-full gap-3 px-4 py-3 md:grid-cols-[120px_1fr]"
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
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

const texto = (datos: Record<string, unknown>, campo: string) => {
  const valor = datos[campo];
  return typeof valor === 'string' ? valor : '';
};
