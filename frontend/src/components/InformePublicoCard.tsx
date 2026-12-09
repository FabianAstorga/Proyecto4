import { Calendar, ImageOff, MapPin } from 'lucide-react';
import type { InformeResumen } from '@/services/reports.service';

interface Props {
  reporte: InformeResumen;
  onOpen: () => void;
}

const formatearFecha = (valor?: string | null) => {
  if (!valor) return 'Sin fecha';
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime())
    ? valor
    : fecha.toLocaleDateString('es-CL', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
};

export const InformePublicoCard = ({ reporte, onOpen }: Props) => (
  <button
    type="button"
    onClick={onOpen}
    className="group flex h-full w-full flex-col overflow-hidden rounded-3xl border border-[#003B5C]/10 bg-white text-left shadow-[0_18px_45px_rgba(0,43,69,0.12)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_24px_60px_rgba(0,43,69,0.2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]/40"
  >
    <div className="relative h-40 shrink-0 overflow-hidden bg-[#003B5C] md:h-44">
      {reporte.miniaturaUrl ? (
        <img
          src={reporte.miniaturaUrl}
          alt={`Miniatura de ${reporte.titulo}`}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          loading="lazy"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_20%_20%,rgba(56,189,248,0.35),transparent_50%),radial-gradient(circle_at_85%_75%,rgba(52,211,153,0.25),transparent_45%)]">
          <ImageOff className="h-9 w-9 text-white/40" />
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-[#001a35]/85 via-[#001a35]/10 to-transparent" />
      <span className="absolute left-4 top-4 rounded-full border border-white/20 bg-[#003B5C]/85 px-3 py-1.5 text-[8px] font-black uppercase tracking-[0.18em] text-white backdrop-blur-sm">
        {reporte.numero}
      </span>
      <span className="absolute bottom-3 left-4 flex items-center gap-1.5 text-[8px] font-black uppercase tracking-[0.16em] text-white/85">
        <MapPin className="h-3 w-3 text-[#7DD3FC]" />
        {reporte.sectorCodigo || 'Sin sector'}
      </span>
    </div>

    <div className="flex flex-1 flex-col p-5">
      <h3 className="line-clamp-2 text-lg font-black uppercase leading-tight tracking-tighter text-[#003B5C]">
        {reporte.titulo || 'Informe de inspección'}
      </h3>

      {reporte.resumen && (
        <p className="mt-2 line-clamp-3 text-[10px] font-medium leading-relaxed text-slate-500">
          {reporte.resumen}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[9px] font-bold uppercase tracking-wider text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <Calendar className="h-3.5 w-3.5 text-[#0EA5E9]" />
          {formatearFecha(reporte.fechaHasta || reporte.creadoEn)}
        </span>
      </div>

      <span className="mt-auto flex items-center justify-between border-t border-slate-100 pt-3 text-[8px] font-black uppercase tracking-[0.16em] text-[#0F766E]">
        Abrir informe
        <span className="text-base leading-none transition-transform duration-300 group-hover:translate-x-1">
          →
        </span>
      </span>
    </div>
  </button>
);

export default InformePublicoCard;
