import type { ComparacionMision } from '@/services/misiones.service';

const ORDEN_INFORME = [
  'Acceso Principal',
  'Patio 1 - Antepuerto',
  'Patio 2',
  'Galpón Falabella',
  'Calle Las Américas',
  'Patio Tierra 1',
  'Patio Tierra 2',
];

export const ComparacionReporte = ({
  comparacion,
}: {
  comparacion: ComparacionMision;
}) => {
  const capturas = [...comparacion.capturas].sort((a, b) => {
    const posicionA = ORDEN_INFORME.indexOf(a.sectorNombre);
    const posicionB = ORDEN_INFORME.indexOf(b.sectorNombre);
    return (
      (posicionA === -1 ? Number.MAX_SAFE_INTEGER : posicionA) -
      (posicionB === -1 ? Number.MAX_SAFE_INTEGER : posicionB)
    );
  });
  const totalBase = capturas.reduce(
    (total, captura) => total + (captura.conteoBase?.total ?? 0),
    0,
  );
  const totalActual = capturas.reduce(
    (total, captura) => total + (captura.conteoActual?.total ?? 0),
    0,
  );
  const totalNuevos = capturas.reduce((total, captura) => total + captura.nuevos, 0);
  const totalRetirados = capturas.reduce(
    (total, captura) => total + captura.retirados,
    0,
  );
  const totalMovidos = capturas.reduce((total, captura) => total + captura.movidos, 0);
  const totalPermanecen = capturas.reduce(
    (total, captura) => total + captura.permanecen,
    0,
  );

  return (
    <div className="space-y-4">
      <div className="border border-slate-200 bg-slate-50 p-3">
        <p className="text-[8px] font-black uppercase tracking-[0.18em] text-[#0F766E]">
          Lotes comparados
        </p>
        <div className="mt-2 grid gap-2 text-[10px] md:grid-cols-2">
          <div className="border border-slate-200 bg-white p-2.5">
            <p className="text-[7px] font-black uppercase tracking-wider text-slate-500">
              {etiquetaModo(comparacion.modo)}
            </p>
            <p className="mt-1 font-black text-[#003B5C]">
              {comparacion.codigoMisionBase ?? 'Sin lote base'}
            </p>
            <p className="mt-1 text-slate-500">
              Subida: {formatearFechaHora(comparacion.fechaSubidaMisionBase)}
            </p>
            <p className="text-slate-500">
              Imágenes: {formatearFechaHora(comparacion.fechaMisionBase)}
            </p>
          </div>
          <div className="border border-emerald-200 bg-white p-2.5">
            <p className="text-[7px] font-black uppercase tracking-wider text-emerald-700">
              Lote actual
            </p>
            <p className="mt-1 font-black text-[#003B5C]">
              {comparacion.codigoMision}
            </p>
            <p className="mt-1 text-slate-500">
              Subida: {formatearFechaHora(comparacion.fechaSubidaMision)}
            </p>
            <p className="text-slate-500">
              Imágenes: {formatearFechaHora(comparacion.fechaMision)}
            </p>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto border border-slate-200">
        <table className="w-full min-w-[640px] border-collapse text-left text-[9px]">
          <thead className="bg-[#003B5C] text-white">
            <tr>
              {['Sector', 'Base', 'Actual', 'Dif.', 'Nuevos', 'Retirados', 'Movidos', 'Permanecen'].map(
                (titulo) => (
                  <th
                    key={titulo}
                    className="px-2 py-1.5 font-black uppercase tracking-wider"
                  >
                    {titulo}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {capturas.map((captura) => (
              <tr key={`${captura.idCaptura}-${captura.sectorNombre}`}>
                <td className="px-2 py-1.5 font-bold text-slate-700">
                  {captura.capturaNombre || captura.sectorNombre}
                </td>
                <td className="px-2 py-1.5">{captura.conteoBase?.total ?? '—'}</td>
                <td className="px-2 py-1.5">{captura.conteoActual?.total ?? '—'}</td>
                <td className="px-2 py-1.5 font-bold text-[#003B5C]">
                  {captura.diferencia === null
                    ? '—'
                    : captura.diferencia > 0
                      ? `+${captura.diferencia}`
                      : captura.diferencia}
                </td>
                <td className="px-2 py-1.5">{captura.nuevos}</td>
                <td className="px-2 py-1.5">{captura.retirados}</td>
                <td className="px-2 py-1.5">{captura.movidos}</td>
                <td className="px-2 py-1.5">{captura.permanecen}</td>
              </tr>
            ))}
            <tr className="bg-slate-50 font-black text-[#003B5C]">
              <td className="px-2 py-1.5">Total</td>
              <td className="px-2 py-1.5">{totalBase}</td>
              <td className="px-2 py-1.5">{totalActual}</td>
              <td className="px-2 py-1.5">{totalActual - totalBase}</td>
              <td className="px-2 py-1.5">{totalNuevos}</td>
              <td className="px-2 py-1.5">{totalRetirados}</td>
              <td className="px-2 py-1.5">{totalMovidos}</td>
              <td className="px-2 py-1.5">{totalPermanecen}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div>
        <p className="text-[8px] font-black uppercase tracking-[0.18em] text-slate-400">
          Lectura general
        </p>
        <p className="mt-1 whitespace-pre-wrap text-xs font-medium leading-relaxed text-slate-600">
          {comparacion.resumen || 'Sin lectura general registrada.'}
        </p>
      </div>

      <div>
        <p className="text-[8px] font-black uppercase tracking-[0.18em] text-slate-400">
          Imágenes del informe · sin ROI
        </p>
        <div className="mt-2 space-y-4">
          {capturas.map((captura, indice) => (
            <article
              key={`${captura.idCaptura}-imagen`}
              className="border border-slate-200 bg-white p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[10px] font-black uppercase tracking-tight text-[#003B5C]">
                  {indice + 1}. {captura.capturaNombre || captura.sectorNombre}
                </p>
                <p className="text-[8px] font-bold uppercase tracking-wider text-slate-400">
                  Base {captura.conteoBase?.total ?? '—'} · Actual{' '}
                  {captura.conteoActual?.total ?? '—'}
                </p>
              </div>
              <div className="mt-2 grid gap-3 md:grid-cols-2">
                <figure>
                  <figcaption className="mb-1 text-[8px] font-bold uppercase tracking-wider text-slate-500">
                    {etiquetaModo(comparacion.modo)} ·{' '}
                    {formatearFechaHora(captura.fechaImagenBase)}
                  </figcaption>
                  {captura.imagenBaseCompletaUrl || captura.imagenBaseUrl ? (
                    <img
                      src={
                        captura.imagenBaseCompletaUrl ?? captura.imagenBaseUrl ?? ''
                      }
                      alt={`${captura.sectorNombre} base`}
                      className="h-52 w-full border border-slate-200 bg-slate-100 object-contain"
                    />
                  ) : (
                    <div className="grid h-44 place-items-center border border-slate-200 bg-slate-50 text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      Sin imagen
                    </div>
                  )}
                </figure>
                <figure>
                  <figcaption className="mb-1 text-[8px] font-bold uppercase tracking-wider text-[#0F766E]">
                    Lote actual · {formatearFechaHora(captura.fechaImagenActual)}
                  </figcaption>
                  {captura.imagenActualCompletaUrl || captura.imagenActualUrl ? (
                    <img
                      src={
                        captura.imagenActualCompletaUrl ??
                        captura.imagenActualUrl ??
                        ''
                      }
                      alt={`${captura.sectorNombre} actual`}
                      className="h-52 w-full border border-slate-200 bg-slate-100 object-contain"
                    />
                  ) : (
                    <div className="grid h-44 place-items-center border border-slate-200 bg-slate-50 text-[9px] font-bold uppercase tracking-wider text-slate-400">
                      Sin imagen
                    </div>
                  )}
                </figure>
              </div>
              <p className="mt-2 text-[10px] font-medium leading-relaxed text-slate-500">
                {captura.observacion}
              </p>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
};

const etiquetaModo = (modo: string) => {
  if (modo === 'anterior') return 'Lote anterior';
  if (modo === 'favorito') return 'Lote favorito';
  if (modo === 'fecha') return 'Lote por fecha';
  return 'Lote a comparar';
};

const formatearFechaHora = (valor?: string | null) => {
  if (!valor) return 'sin fecha';
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return valor;
  return fecha.toLocaleString('es-CL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
};
