import { Calendar, FileText, X } from 'lucide-react';
import { ComparacionReporte } from '@/components/ComparacionReporte';
import type { InformeDetalle } from '@/services/reports.service';

interface Props {
  informe: InformeDetalle;
  onClose: () => void;
}

const formatearFecha = (valor?: string | null) => {
  if (!valor) return '—';
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime())
    ? valor
    : fecha.toLocaleDateString('es-CL', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });
};

export const InformePublicoDetalle = ({ informe, onClose }: Props) => {
  const datos = informe.datos;
  const hallazgos = datos.hallazgos ?? [];
  const imagenes = [
    { etiqueta: 'Imagen A', url: informe.imagenAUrl },
    { etiqueta: 'Imagen B', url: informe.imagenBUrl },
  ].filter((imagen) => Boolean(imagen.url));

  return (
    <div className="fixed inset-0 z-[180] flex items-start justify-center overflow-y-auto bg-[#001a35]/70 p-4 pt-20 backdrop-blur-sm">
      <button
        type="button"
        aria-label="Cerrar informe público"
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />

      <article className="relative z-10 w-full max-w-5xl overflow-hidden rounded-3xl border border-white/20 bg-white shadow-[0_30px_90px_rgba(0,0,0,0.35)]">
        <header className="flex items-start justify-between gap-4 rounded-t-3xl bg-[#003B5C] px-5 py-5 text-white md:px-7">
          <div>
            <p className="flex items-center gap-2 text-[8px] font-black uppercase tracking-[0.22em] text-[#7DD3FC]">
              <FileText className="h-3 w-3" />
              Informe público
            </p>
            <h2 className="mt-1 text-2xl font-black uppercase tracking-tight">
              {informe.numero}
            </h2>
            <p className="mt-2 max-w-2xl text-sm font-semibold leading-snug text-white/80">
              {datos.titulo || 'Informe de inspección'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/20 text-white/75 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="space-y-5 p-5 md:p-7">
          <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-[10px] sm:grid-cols-2 lg:grid-cols-3">
            <Dato etiqueta="Tipo" valor={datos.tipo || '—'} />
            <Dato etiqueta="Sector" valor={datos.sectorCodigo || '—'} />
            <Dato
              etiqueta="Periodo"
              valor={`${formatearFecha(datos.fechaDesde)} al ${formatearFecha(datos.fechaHasta)}`}
            />
            <Dato etiqueta="Destinatario" valor={datos.destinatario || '—'} />
            <Dato
              etiqueta="Hallazgos"
              valor={`${hallazgos.length} registrados`}
            />
          </div>

          {informe.comparacionMision && (
            <section>
              <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#0F766E]">
                Comparación de lotes
              </p>
              <div className="mt-3">
                <ComparacionReporte
                  comparacion={informe.comparacionMision}
                />
              </div>
            </section>
          )}

          {imagenes.length > 0 && (
            <section>
              <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#0F766E]">
                Evidencia de la comparación
              </p>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                {imagenes.map((imagen) => (
                  <figure
                    key={imagen.etiqueta}
                    className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100"
                  >
                    <img
                      src={imagen.url ?? ''}
                      alt={imagen.etiqueta}
                      className="h-56 w-full object-cover"
                      loading="lazy"
                    />
                    <figcaption className="bg-white px-3 py-2 text-[8px] font-black uppercase tracking-[0.16em] text-slate-500">
                      {imagen.etiqueta}
                    </figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}

          <section>
            <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#0F766E]">
              Resumen y observaciones
            </p>
            <p className="mt-2 whitespace-pre-wrap text-xs font-medium leading-relaxed text-slate-600">
              {datos.observaciones || 'Sin observaciones registradas.'}
            </p>
          </section>

          <section>
            <div className="flex items-center justify-between gap-2">
              <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#0F766E]">
                Hallazgos de la comparación
              </p>
              <span className="flex items-center gap-1 text-[8px] font-black uppercase tracking-wider text-slate-400">
                <Calendar className="h-3 w-3" />
                {formatearFecha(informe.creadoEn)}
              </span>
            </div>

            {hallazgos.length === 0 ? (
              <p className="mt-2 rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-xs font-medium text-slate-400">
                Este informe no tiene hallazgos registrados.
              </p>
            ) : (
              <div className="mt-3 grid gap-2 md:grid-cols-2">
                {hallazgos.map((hallazgo, indice) => (
                  <div
                    key={`${hallazgo.etiqueta}-${indice}`}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-3"
                  >
                    <span className="min-w-0 text-[10px] font-semibold text-slate-600">
                      {hallazgo.etiqueta}
                    </span>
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
            )}
          </section>

        </div>
      </article>
    </div>
  );
};

const Dato = ({ etiqueta, valor }: { etiqueta: string; valor: string }) => (
  <div>
    <p className="text-[8px] font-black uppercase tracking-[0.14em] text-slate-400">
      {etiqueta}
    </p>
    <p className="mt-0.5 text-[10px] font-bold leading-relaxed text-slate-700">
      {valor || '—'}
    </p>
  </div>
);

export default InformePublicoDetalle;
