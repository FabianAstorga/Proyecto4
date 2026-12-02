import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  Eye,
  EyeOff,
  FileText,
  ChevronLeft,
  ChevronRight,
  MousePointer2,
  Trash2,
} from 'lucide-react';
import type {
  ComparacionYolo,
  DeteccionImagenYolo,
  DeteccionYolo,
  EstadoDeteccion,
} from '@/services/yolo.service';

const COLORES: Record<EstadoDeteccion, string> = {
  'sin cambios': 'border-emerald-400 bg-emerald-400/10 text-emerald-300',
  'posible movimiento': 'border-amber-300 bg-amber-300/10 text-amber-200',
  eliminado: 'border-rose-400 bg-rose-400/10 text-rose-300',
  agregado: 'border-sky-400 bg-sky-400/10 text-sky-300',
};

const ETIQUETAS: Record<EstadoDeteccion, string> = {
  'sin cambios': 'Sin cambios',
  'posible movimiento': 'Posible movimiento',
  eliminado: 'Eliminado',
  agregado: 'Agregado',
};

export interface CambioRect {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  etiqueta: string;
  origen: 'auto' | 'manual';
  confirmado: boolean;
}

interface Props {
  resultado: ComparacionYolo;
  urlA: string;
  urlB: string;
  cambiosIniciales?: CambioRect[];
  onGenerarInforme?: (cambios: CambioRect[]) => void;
  generandoInforme?: boolean;
  onCambiosChange?: (cambios: CambioRect[]) => void;
}

const limitar = (valor: number, minimo: number, maximo: number) =>
  Math.min(maximo, Math.max(minimo, valor));

const nuevoId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const crearCambios = (resultado: ComparacionYolo): CambioRect[] => {
  const cambios: CambioRect[] = [];
  const deteccionesB = resultado.imagenB.detecciones;

  resultado.circulos.forEach((circulo, indice) => {
    const x1 = limitar(circulo.x - circulo.radio, 0, resultado.imagenB.ancho);
    const y1 = limitar(circulo.y - circulo.radio, 0, resultado.imagenB.alto);
    const x2 = limitar(circulo.x + circulo.radio, 0, resultado.imagenB.ancho);
    const y2 = limitar(circulo.y + circulo.radio, 0, resultado.imagenB.alto);
    const deteccion = deteccionesB.find(
      (item) =>
        circulo.x >= item.x1 &&
        circulo.x <= item.x2 &&
        circulo.y >= item.y1 &&
        circulo.y <= item.y2,
    );

    cambios.push({
      id: `auto-${indice}-${nuevoId()}`,
      x1,
      y1,
      x2,
      y2,
      etiqueta: deteccion
        ? `${deteccion.clase} · ${
            deteccion.estado === 'agregado' ||
            deteccion.estado === 'posible movimiento'
              ? ETIQUETAS[deteccion.estado]
              : 'cambio visual'
          }`
        : 'Cambio visual',
      origen: 'auto',
      confirmado: false,
    });
  });

  deteccionesB.forEach((deteccion, indice) => {
    if (
      deteccion.estado !== 'agregado' &&
      deteccion.estado !== 'posible movimiento'
    ) {
      return;
    }

    const centroX = (deteccion.x1 + deteccion.x2) / 2;
    const centroY = (deteccion.y1 + deteccion.y2) / 2;
    const yaRepresentado = cambios.some(
      (cambio) =>
        centroX >= cambio.x1 &&
        centroX <= cambio.x2 &&
        centroY >= cambio.y1 &&
        centroY <= cambio.y2,
    );

    if (yaRepresentado) return;

    cambios.push({
      id: `deteccion-${indice}-${nuevoId()}`,
      x1: deteccion.x1,
      y1: deteccion.y1,
      x2: deteccion.x2,
      y2: deteccion.y2,
      etiqueta: `${deteccion.clase} · ${ETIQUETAS[deteccion.estado ?? 'sin cambios']}`,
      origen: 'auto',
      confirmado: false,
    });
  });

  return cambios.slice(0, 20);
};

export const YoloResultado = ({
  resultado,
  urlA,
  urlB,
  cambiosIniciales,
  onGenerarInforme,
  generandoInforme = false,
  onCambiosChange,
}: Props) => {
  const [vistaCambios, setVistaCambios] = useState(true);
  const [vistaImagen, setVistaImagen] = useState<'A' | 'B'>('B');
  const [mostrarRecuadros, setMostrarRecuadros] = useState(true);
  const [modoAgregar, setModoAgregar] = useState(false);
  const [cambioHover, setCambioHover] = useState<string | null>(null);
  const [cambioSeleccionado, setCambioSeleccionado] = useState<string | null>(
    null,
  );
  const [cambios, setCambios] = useState<CambioRect[]>(() =>
    cambiosIniciales?.length ? cambiosIniciales : crearCambios(resultado),
  );
  const [sidePanel, setSidePanel] = useState<HTMLElement | null>(null);
  const [esEscritorio, setEsEscritorio] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(min-width: 1024px)').matches,
  );

  useEffect(() => {
    setSidePanel(document.getElementById('modulo-side-panel'));
  }, []);

  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)');
    const actualizar = () => setEsEscritorio(media.matches);
    actualizar();
    media.addEventListener('change', actualizar);
    return () => media.removeEventListener('change', actualizar);
  }, []);

  useEffect(() => {
    setCambios(
      cambiosIniciales?.length ? cambiosIniciales : crearCambios(resultado),
    );
    setVistaCambios(true);
    setMostrarRecuadros(true);
    setModoAgregar(false);
    setVistaImagen('B');
    setCambioHover(null);
    setCambioSeleccionado(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resultado]);

  useEffect(() => {
    onCambiosChange?.(cambios);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cambios]);

  const confirmados = cambios.filter((cambio) => cambio.confirmado).length;

  const listaCambios = (
    <aside className="comparador-lista-cambios flex h-full flex-col overflow-hidden rounded-2xl border border-[#0F766E]/30 bg-[#002855] text-white shadow-2xl">
      <ListaCambios
        cambios={cambios}
        onChange={setCambios}
        confirmados={confirmados}
        resaltadoId={cambioHover ?? cambioSeleccionado}
        onHover={setCambioHover}
        onSelect={(id) => {
          setCambioSeleccionado(id);
          setVistaImagen('B');
        }}
        vistaCambios={vistaCambios}
        onVistaCambios={(vista) => {
          setVistaCambios(vista);
          if (!vista) setModoAgregar(false);
        }}
      />
      <div className="mt-auto space-y-2 border-t border-white/10 bg-[#002855] p-3">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setVistaCambios(true);
              setVistaImagen('B');
              setMostrarRecuadros(true);
              setModoAgregar((actual) => !actual);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-[8px] font-black uppercase tracking-wider transition-colors ${
              modoAgregar
                ? 'border-[#0F766E] bg-[#0F766E] text-white'
                : 'border-white bg-white text-[#002855] hover:bg-slate-100'
            }`}
          >
            <MousePointer2 className="h-3.5 w-3.5" />
            {modoAgregar ? 'Dibuja' : 'Agregar cambio'}
          </button>
          <button
            type="button"
            onClick={() => setMostrarRecuadros((actual) => !actual)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white bg-white px-2.5 py-2 text-[8px] font-black uppercase tracking-wider text-[#002855] transition-colors hover:bg-slate-100"
          >
            {mostrarRecuadros ? (
              <EyeOff className="h-3.5 w-3.5" />
            ) : (
              <Eye className="h-3.5 w-3.5" />
            )}
            {mostrarRecuadros ? 'Ocultar' : 'Mostrar'}
          </button>
        </div>
        {onGenerarInforme && (
          <button
            type="button"
            onClick={() => onGenerarInforme(cambios)}
            disabled={generandoInforme}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white bg-white px-3 py-2.5 text-[9px] font-black uppercase tracking-wider text-[#002855] transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileText className="h-4 w-4" />
            {generandoInforme ? 'Generando...' : 'Crear informe'}
          </button>
        )}
        <LeyendaCambios />
      </div>
    </aside>
  );

  return (
    <section className="relative h-full">
      <div className="relative h-full min-h-[520px] overflow-hidden border border-slate-900/10 bg-[#001a35] shadow-2xl">
        <div className="absolute inset-0">
          <VisorYolo
            url={vistaImagen === 'A' ? urlA : urlB}
            anchoOverlay={resultado.imagenB.ancho}
            altoOverlay={resultado.imagenB.alto}
            cambios={cambios}
            mostrarCambios={mostrarRecuadros && vistaCambios}
            modoAgregar={modoAgregar}
            resaltadoId={cambioHover ?? cambioSeleccionado}
            onCambiosChange={setCambios}
            detecciones={
              !vistaCambios
                ? vistaImagen === 'A'
                  ? resultado.imagenA
                  : resultado.imagenB
                : null
            }
          />

          <div className="pointer-events-none absolute left-3 top-3 z-20">
            <span className="border border-white/15 bg-black/25 px-2 py-1.5 text-[8px] font-black uppercase tracking-[0.16em] text-white/75 backdrop-blur-sm">
              Imagen {vistaImagen}
            </span>
          </div>

          <div className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 gap-2">
            <button
              type="button"
              onClick={() => setVistaImagen('A')}
              aria-label="Ver imagen A"
              className="inline-flex h-10 items-center gap-1 rounded-full border border-sky-300 bg-sky-600 px-4 text-[9px] font-black uppercase tracking-wider text-white shadow-lg transition-colors hover:bg-sky-500"
            >
              <ChevronLeft className="h-4 w-4" />
              A
            </button>
            <button
              type="button"
              onClick={() => setVistaImagen('B')}
              aria-label="Ver imagen B"
              className="inline-flex h-10 items-center gap-1 rounded-full border border-sky-300 bg-sky-600 px-4 text-[9px] font-black uppercase tracking-wider text-white shadow-lg transition-colors hover:bg-sky-500"
            >
              B
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {esEscritorio && sidePanel
        ? createPortal(listaCambios, sidePanel)
        : <div className="mt-4">{listaCambios}</div>}
    </section>
  );
};

const VisorYolo = ({
  url,
  anchoOverlay,
  altoOverlay,
  cambios,
  mostrarCambios,
  modoAgregar,
  resaltadoId,
  onCambiosChange,
  detecciones,
}: {
  url: string;
  anchoOverlay: number;
  altoOverlay: number;
  cambios: CambioRect[];
  mostrarCambios: boolean;
  modoAgregar: boolean;
  resaltadoId: string | null;
  onCambiosChange: (cambios: CambioRect[]) => void;
  detecciones: DeteccionImagenYolo | null;
}) => {
  const contenedorRef = useRef<HTMLDivElement>(null);
  const [inicio, setInicio] = useState<{ x: number; y: number } | null>(null);
  const [dibujo, setDibujo] = useState<CambioRect | null>(null);

  const coords = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = contenedorRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };

    return {
      x: limitar(
        ((event.clientX - rect.left) / rect.width) * anchoOverlay,
        0,
        anchoOverlay,
      ),
      y: limitar(
        ((event.clientY - rect.top) / rect.height) * altoOverlay,
        0,
        altoOverlay,
      ),
    };
  };

  const iniciar = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!modoAgregar) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const punto = coords(event);
    setInicio(punto);
    setDibujo({
      id: 'draft',
      x1: punto.x,
      y1: punto.y,
      x2: punto.x,
      y2: punto.y,
      etiqueta: 'Cambio manual',
      origen: 'manual',
      confirmado: false,
    });
  };

  const mover = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!inicio || !dibujo) return;
    const punto = coords(event);
    setDibujo((actual) =>
      actual
        ? {
            ...actual,
            x1: Math.min(inicio.x, punto.x),
            y1: Math.min(inicio.y, punto.y),
            x2: Math.max(inicio.x, punto.x),
            y2: Math.max(inicio.y, punto.y),
          }
        : null,
    );
  };

  const terminar = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!dibujo) return;
    event.currentTarget.releasePointerCapture(event.pointerId);
    if (dibujo.x2 - dibujo.x1 > 10 && dibujo.y2 - dibujo.y1 > 10) {
      onCambiosChange([
        ...cambios,
        {
          ...dibujo,
          id: nuevoId(),
          x1: Math.round(dibujo.x1),
          y1: Math.round(dibujo.y1),
          x2: Math.round(dibujo.x2),
          y2: Math.round(dibujo.y2),
        },
      ]);
    }
    setInicio(null);
    setDibujo(null);
  };

  const visibles = dibujo ? [...cambios, dibujo] : cambios;

  return (
    <div
      ref={contenedorRef}
      className={`relative h-full w-full select-none overflow-hidden bg-black ${
        modoAgregar ? 'cursor-crosshair' : ''
      }`}
      onPointerDown={iniciar}
      onPointerMove={mover}
      onPointerUp={terminar}
      onPointerCancel={() => {
        setInicio(null);
        setDibujo(null);
      }}
    >
      <img
        src={url}
        alt="Imagen de comparación"
        className="absolute inset-0 h-full w-full object-fill"
      />

      {detecciones?.detecciones.map((deteccion, indice) => (
        <CajaDeteccion
          key={`${deteccion.clase}-${indice}`}
          deteccion={deteccion}
          ancho={detecciones.ancho}
          alto={detecciones.alto}
        />
      ))}

      {mostrarCambios && (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 ${anchoOverlay} ${altoOverlay}`}
          preserveAspectRatio="none"
        >
          {visibles.map((cambio) => {
            const color = cambio.confirmado ? '#ef4444' : '#f59e0b';
            const activo = cambio.id === resaltadoId;
            return (
              <g key={cambio.id}>
                <rect
                  x={cambio.x1}
                  y={cambio.y1}
                  width={Math.max(0, cambio.x2 - cambio.x1)}
                  height={Math.max(0, cambio.y2 - cambio.y1)}
                  fill={
                    activo
                      ? 'rgba(239,68,68,0.18)'
                      : cambio.confirmado
                        ? 'rgba(239,68,68,0.07)'
                        : 'rgba(245,158,11,0.06)'
                  }
                  stroke={color}
                  strokeWidth={activo ? 5 : 3}
                  strokeDasharray="8 6"
                  vectorEffect="non-scaling-stroke"
                />
                <text
                  x={cambio.x1 + 3}
                  y={Math.max(14, cambio.y1 - 6)}
                  fill="#111827"
                  fontSize={Math.max(14, anchoOverlay * 0.014)}
                  fontWeight="700"
                  style={{ paintOrder: 'stroke', stroke: 'white', strokeWidth: 4 }}
                >
                  {cambio.etiqueta}
                </text>
              </g>
            );
          })}
        </svg>
      )}
    </div>
  );
};

const ListaCambios = ({
  cambios,
  onChange,
  confirmados,
  resaltadoId,
  onHover,
  onSelect,
  vistaCambios,
  onVistaCambios,
}: {
  cambios: CambioRect[];
  onChange: (cambios: CambioRect[]) => void;
  confirmados: number;
  resaltadoId: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
  vistaCambios: boolean;
  onVistaCambios: (vista: boolean) => void;
}) => {
  const actualizar = (id: string, cambio: Partial<CambioRect>) =>
    onChange(
      cambios.map((item) => (item.id === id ? { ...item, ...cambio } : item)),
    );
  const todosConfirmados =
    cambios.length > 0 && cambios.every((cambio) => cambio.confirmado);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-x-hidden bg-[#002855]">
      <div className="rounded-t-2xl border-b border-white/10 bg-[#001a35] px-3 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[8px] font-black uppercase tracking-[0.16em] text-white/65">
            Cambios propuestos · {confirmados}/{cambios.length} confirmados
          </p>
          <div className="inline-flex rounded-full border border-white/10 bg-white/10 p-0.5">
            <button
              type="button"
              onClick={() => onVistaCambios(true)}
              className={`rounded-full px-2.5 py-1 text-[8px] font-black uppercase tracking-wider transition-colors ${
                vistaCambios
                  ? 'bg-white text-[#002855] shadow-sm'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              Cambios
            </button>
            <button
              type="button"
              onClick={() => onVistaCambios(false)}
              className={`rounded-full px-2.5 py-1 text-[8px] font-black uppercase tracking-wider transition-colors ${
                !vistaCambios
                  ? 'bg-white text-[#002855] shadow-sm'
                  : 'text-white/60 hover:text-white'
              }`}
            >
              Detección
            </button>
          </div>
        </div>
        {cambios.length > 0 && (
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              onClick={() =>
                onChange(
                  cambios.map((cambio) => ({
                    ...cambio,
                    confirmado: !todosConfirmados,
                  })),
                )
              }
              className="rounded-full border border-[#7DD3FC]/40 bg-[#7DD3FC]/10 px-2.5 py-1 text-[8px] font-black uppercase tracking-wider text-[#7DD3FC] transition-colors hover:bg-[#7DD3FC]/20 hover:text-white"
            >
              {todosConfirmados ? 'Desconfirmar todos' : 'Confirmar todos'}
            </button>
          </div>
        )}
      </div>

      {cambios.length === 0 ? (
        <p className="px-3 py-4 text-[10px] font-medium text-white/55">
          No hay cambios marcados. Usa «Agregar cambio» y dibuja un rectángulo
          sobre la imagen.
        </p>
      ) : (
        <div className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto overflow-x-hidden">
          {cambios.map((cambio) => (
            <div
              key={cambio.id}
              onMouseEnter={() => onHover(cambio.id)}
              onMouseLeave={() => onHover(null)}
              onClick={() => onSelect(cambio.id)}
              className={`flex w-full min-w-0 cursor-pointer items-center gap-2 px-3 py-2 transition-all duration-150 ${
                resaltadoId === cambio.id
                  ? 'bg-sky-100 shadow-[inset_3px_0_0_#0F766E]'
                  : 'bg-white hover:bg-sky-50'
              }`}
            >
              <input
                value={cambio.etiqueta}
                onChange={(event) =>
                  actualizar(cambio.id, { etiqueta: event.target.value })
                }
                onClick={(event) => event.stopPropagation()}
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[10px] font-semibold text-slate-700 outline-none focus:border-[#0F766E]"
                aria-label="Nombre del cambio"
              />
              <label
                className="flex items-center gap-1 text-[8px] font-black uppercase tracking-wider text-slate-400"
                onClick={(event) => event.stopPropagation()}
              >
                <input
                  type="checkbox"
                  checked={cambio.confirmado}
                  onChange={(event) =>
                    actualizar(cambio.id, { confirmado: event.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-[#0F766E]"
                />
                Confirmar
              </label>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onChange(cambios.filter((item) => item.id !== cambio.id));
                }}
                aria-label="Quitar cambio"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-slate-400 hover:border-red-200 hover:text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const CajaDeteccion = ({
  deteccion,
  ancho,
  alto,
}: {
  deteccion: DeteccionYolo;
  ancho: number;
  alto: number;
}) => {
  const estado = deteccion.estado ?? 'sin cambios';

  return (
    <div
      className={`pointer-events-none absolute border-2 ${COLORES[estado]}`}
      style={{
        left: `${(deteccion.x1 / ancho) * 100}%`,
        top: `${(deteccion.y1 / alto) * 100}%`,
        width: `${((deteccion.x2 - deteccion.x1) / ancho) * 100}%`,
        height: `${((deteccion.y2 - deteccion.y1) / alto) * 100}%`,
      }}
    >
      <span className="absolute -top-5 left-0 whitespace-nowrap border border-white/10 bg-[#001a35]/90 px-1.5 py-0.5 text-[8px] font-black text-white">
        {deteccion.clase} · {Math.round(deteccion.confianza * 100)}%
      </span>
    </div>
  );
};

const LeyendaCambios = () => (
  <div className="flex flex-wrap items-center gap-2">
    <span className="flex items-center gap-1.5 text-[8px] font-bold uppercase tracking-wider text-amber-300">
      <span className="h-3 w-3 border-2 border-dashed border-amber-500 bg-amber-500/10" />
      Propuesto
    </span>
    <span className="flex items-center gap-1.5 text-[8px] font-bold uppercase tracking-wider text-red-300">
      <span className="h-3 w-3 border-2 border-dashed border-red-500 bg-red-500/10" />
      Confirmado
    </span>
    <span className="text-[8px] font-medium text-white/55">
      La capa se ve sobre A y B.
    </span>
  </div>
);
