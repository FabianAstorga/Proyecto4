import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { FileText, ChevronLeft, ChevronRight, MousePointer2, RotateCcw, Trash2 } from 'lucide-react';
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
  onGenerarInforme?: () => void;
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
  onGenerarInforme,
  generandoInforme = false,
  onCambiosChange,
}: Props) => {
  const [vistaCambios, setVistaCambios] = useState(true);
  const [vistaImagen, setVistaImagen] = useState<'A' | 'B'>('B');
  const [modoAgregar, setModoAgregar] = useState(false);
  const [cambioHover, setCambioHover] = useState<string | null>(null);
  const [cambioSeleccionado, setCambioSeleccionado] = useState<string | null>(
    null,
  );
  const [cambios, setCambios] = useState<CambioRect[]>(() =>
    crearCambios(resultado),
  );

  useEffect(() => {
    setCambios(crearCambios(resultado));
    setModoAgregar(false);
    setVistaImagen('B');
    setCambioHover(null);
    setCambioSeleccionado(null);
  }, [resultado]);

  useEffect(() => {
    onCambiosChange?.(cambios);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cambios]);

  const confirmados = cambios.filter((cambio) => cambio.confirmado).length;

  return (
    <section className="space-y-4 border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[9px] font-black uppercase tracking-[0.18em] text-slate-400">
            Resultado YOLOE
          </p>
          <p className="mt-1 text-sm font-black uppercase tracking-tight text-[#003B5C]">
            {resultado.prompt}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setVistaCambios(true)}
              className={`px-2.5 py-1.5 text-[8px] font-black uppercase tracking-wider transition-colors ${
                vistaCambios
                  ? 'bg-[#003B5C] text-white'
                  : 'text-slate-500 hover:text-[#003B5C]'
              }`}
            >
              Cambios
            </button>
            <button
              type="button"
              onClick={() => setVistaCambios(false)}
              className={`px-2.5 py-1.5 text-[8px] font-black uppercase tracking-wider transition-colors ${
                !vistaCambios
                  ? 'bg-[#003B5C] text-white'
                  : 'text-slate-500 hover:text-[#003B5C]'
              }`}
            >
              Detección
            </button>
          </div>
          {!vistaCambios && <Resumen resumen={resultado.resumen} />}
          {onGenerarInforme && (
            <button
              type="button"
              onClick={onGenerarInforme}
              disabled={generandoInforme}
              className="inline-flex items-center gap-1.5 bg-[#003B5C] px-3 py-2 text-[8px] font-black uppercase tracking-wider text-white transition-colors hover:bg-[#002B45] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileText className="h-3.5 w-3.5" />
              {generandoInforme ? 'Generando...' : 'Crear informe'}
            </button>
          )}
        </div>
      </div>

      {vistaCambios ? (
        <>
          <div className="border-l-2 border-red-500 bg-red-50 px-3 py-2.5">
            <p className="text-[8px] font-black uppercase tracking-[0.16em] text-red-500">
              Cambios en la imagen B
            </p>
            <p className="mt-1 text-xs font-bold text-slate-700">
              {resultado.resumenCambios}
            </p>
          </div>

          <div className="border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2">
              <button
                type="button"
                onClick={() => setVistaImagen('A')}
                aria-label="Ver imagen A"
                className={`grid h-8 w-8 place-items-center border transition-colors ${
                  vistaImagen === 'A'
                    ? 'border-[#003B5C] bg-[#003B5C] text-white'
                    : 'border-slate-200 bg-white text-slate-500 hover:text-[#003B5C]'
                }`}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="text-center">
                <p className="text-[8px] font-black uppercase tracking-[0.18em] text-slate-400">
                  Comparación visual
                </p>
                <p className="mt-1 text-[10px] font-black uppercase tracking-wider text-[#003B5C]">
                  Imagen {vistaImagen} de 2
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVistaImagen('B')}
                aria-label="Ver imagen B"
                className={`grid h-8 w-8 place-items-center border transition-colors ${
                  vistaImagen === 'B'
                    ? 'border-[#003B5C] bg-[#003B5C] text-white'
                    : 'border-slate-200 bg-white text-slate-500 hover:text-[#003B5C]'
                }`}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            {vistaImagen === 'A' ? (
              <ImagenSimple titulo="Imagen A" url={urlA} />
            ) : (
              <EditorCambios
                url={urlB}
                ancho={resultado.imagenB.ancho}
                alto={resultado.imagenB.alto}
                cambios={cambios}
                modoAgregar={modoAgregar}
                resaltadoId={cambioHover ?? cambioSeleccionado}
                onCambiosChange={setCambios}
              />
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <LeyendaCambios />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setModoAgregar((actual) => !actual)}
                className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-[8px] font-black uppercase tracking-wider transition-colors ${
                  modoAgregar
                    ? 'border-[#0F766E] bg-[#0F766E] text-white'
                    : 'border-slate-200 bg-white text-[#0F766E] hover:bg-[#0F766E]/5'
                }`}
              >
                <MousePointer2 className="h-3.5 w-3.5" />
                {modoAgregar ? 'Dibuja en la imagen B' : 'Agregar cambio'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setCambios(crearCambios(resultado));
                  setModoAgregar(false);
                }}
                className="inline-flex items-center gap-1.5 border border-slate-200 bg-white px-2.5 py-1.5 text-[8px] font-black uppercase tracking-wider text-slate-500 transition-colors hover:border-[#0F766E]/40 hover:text-[#0F766E]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restablecer
              </button>
            </div>
          </div>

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
          />
        </>
      ) : (
        <>
          <div className="border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-3 py-2">
              <button
                type="button"
                onClick={() => setVistaImagen('A')}
                aria-label="Ver detección de imagen A"
                className={`grid h-8 w-8 place-items-center border transition-colors ${
                  vistaImagen === 'A'
                    ? 'border-[#003B5C] bg-[#003B5C] text-white'
                    : 'border-slate-200 bg-white text-slate-500 hover:text-[#003B5C]'
                }`}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="text-center">
                <p className="text-[8px] font-black uppercase tracking-[0.18em] text-slate-400">
                  Detección semántica
                </p>
                <p className="mt-1 text-[10px] font-black uppercase tracking-wider text-[#003B5C]">
                  Imagen {vistaImagen} de 2
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVistaImagen('B')}
                aria-label="Ver detección de imagen B"
                className={`grid h-8 w-8 place-items-center border transition-colors ${
                  vistaImagen === 'B'
                    ? 'border-[#003B5C] bg-[#003B5C] text-white'
                    : 'border-slate-200 bg-white text-slate-500 hover:text-[#003B5C]'
                }`}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            {vistaImagen === 'A' ? (
              <ImagenDetectada
                titulo="Imagen A"
                url={urlA}
                resultado={resultado.imagenA}
              />
            ) : (
              <ImagenDetectada
                titulo="Imagen B"
                url={urlB}
                resultado={resultado.imagenB}
              />
            )}
          </div>
          <Leyenda />
        </>
      )}
    </section>
  );
};

const ImagenSimple = ({ titulo, url }: { titulo: string; url: string }) => (
  <article className="overflow-hidden border border-slate-200 bg-slate-50">
    <header className="flex items-center justify-between border-b border-slate-200 bg-white px-3 py-2">
      <p className="text-[9px] font-black uppercase tracking-[0.18em] text-slate-500">
        {titulo}
      </p>
      <p className="text-[9px] font-bold text-slate-400">Referencia</p>
    </header>
    <img src={url} alt={titulo} className="block w-full" />
  </article>
);

const EditorCambios = ({
  url,
  ancho,
  alto,
  cambios,
  modoAgregar,
  resaltadoId,
  onCambiosChange,
}: {
  url: string;
  ancho: number;
  alto: number;
  cambios: CambioRect[];
  modoAgregar: boolean;
  resaltadoId: string | null;
  onCambiosChange: (cambios: CambioRect[]) => void;
}) => {
  const contenedorRef = useRef<HTMLDivElement>(null);
  const [inicio, setInicio] = useState<{ x: number; y: number } | null>(null);
  const [dibujo, setDibujo] = useState<CambioRect | null>(null);

  const coords = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = contenedorRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };

    return {
      x: limitar(((event.clientX - rect.left) / rect.width) * ancho, 0, ancho),
      y: limitar(((event.clientY - rect.top) / rect.height) * alto, 0, alto),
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
    <article className="overflow-hidden border border-slate-200 bg-slate-50">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-3 py-2">
        <p className="text-[9px] font-black uppercase tracking-[0.18em] text-slate-500">
          Imagen B · editor
        </p>
        <p className="text-[9px] font-bold text-slate-400">
          {cambios.length} cambios
        </p>
      </header>
      <div
        ref={contenedorRef}
        className={`relative select-none ${modoAgregar ? 'cursor-crosshair' : ''}`}
        onPointerDown={iniciar}
        onPointerMove={mover}
        onPointerUp={terminar}
        onPointerCancel={() => {
          setInicio(null);
          setDibujo(null);
        }}
      >
        <img src={url} alt="Imagen B" className="block w-full" />
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 ${ancho} ${alto}`}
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
                  fontSize={Math.max(14, ancho * 0.014)}
                  fontWeight="700"
                  style={{ paintOrder: 'stroke', stroke: 'white', strokeWidth: 4 }}
                >
                  {cambio.etiqueta}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </article>
  );
};

const ListaCambios = ({
  cambios,
  onChange,
  confirmados,
  resaltadoId,
  onHover,
  onSelect,
}: {
  cambios: CambioRect[];
  onChange: (cambios: CambioRect[]) => void;
  confirmados: number;
  resaltadoId: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}) => {
  const actualizar = (id: string, cambio: Partial<CambioRect>) =>
    onChange(
      cambios.map((item) => (item.id === id ? { ...item, ...cambio } : item)),
    );

  return (
    <div className="border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
        <p className="text-[8px] font-black uppercase tracking-[0.16em] text-slate-500">
          Cambios propuestos · {confirmados}/{cambios.length} confirmados
        </p>
        {cambios.length > 0 && (
          <button
            type="button"
            onClick={() =>
              onChange(cambios.map((cambio) => ({ ...cambio, confirmado: true })))
            }
            className="text-[8px] font-black uppercase tracking-wider text-[#0F766E] hover:text-[#003B5C]"
          >
            Confirmar todos
          </button>
        )}
      </div>

      {cambios.length === 0 ? (
        <p className="px-3 py-4 text-[10px] font-medium text-slate-400">
          No hay cambios marcados. Usa “Agregar cambio” y dibuja un rectángulo sobre la imagen B.
        </p>
      ) : (
        <div className="max-h-48 divide-y divide-slate-100 overflow-y-auto">
          {cambios.map((cambio) => (
            <div
              key={cambio.id}
              onMouseEnter={() => onHover(cambio.id)}
              onMouseLeave={() => onHover(null)}
              onClick={() => onSelect(cambio.id)}
              className={`flex cursor-pointer items-center gap-2 px-3 py-2 transition-all duration-150 hover:translate-x-1 ${
                resaltadoId === cambio.id
                  ? 'bg-sky-50 shadow-[inset_3px_0_0_#0F766E]'
                  : 'bg-white hover:bg-sky-50/60'
              }`}
            >
              <input
                value={cambio.etiqueta}
                onChange={(event) =>
                  actualizar(cambio.id, { etiqueta: event.target.value })
                }
                onClick={(event) => event.stopPropagation()}
                className="min-w-0 flex-1 border border-slate-200 bg-slate-50 px-2 py-1.5 text-[10px] font-semibold text-slate-700 outline-none focus:border-[#0F766E] focus:bg-white"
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
                className="grid h-7 w-7 shrink-0 place-items-center border border-slate-200 text-slate-400 hover:border-red-200 hover:text-red-600"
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

const ImagenDetectada = ({
  titulo,
  url,
  resultado,
}: {
  titulo: string;
  url: string;
  resultado: DeteccionImagenYolo;
}) => (
  <article className="overflow-hidden border border-slate-200 bg-slate-50">
    <header className="flex items-center justify-between border-b border-slate-200 bg-white px-3 py-2">
      <p className="text-[9px] font-black uppercase tracking-[0.18em] text-slate-500">
        {titulo}
      </p>
      <p className="text-[9px] font-bold text-slate-400">
        {resultado.detecciones.length} detecciones
      </p>
    </header>
    <div className="relative">
      <img src={url} alt={titulo} className="block w-full" />
      {resultado.detecciones.map((deteccion, indice) => (
        <CajaDeteccion
          key={`${deteccion.clase}-${indice}`}
          deteccion={deteccion}
          ancho={resultado.ancho}
          alto={resultado.alto}
        />
      ))}
    </div>
  </article>
);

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

const Resumen = ({ resumen }: { resumen: ComparacionYolo['resumen'] }) => (
  <div className="flex flex-wrap gap-1.5">
    <Contador valor={resumen.agregados} etiqueta="Agregados" color="text-sky-600" />
    <Contador valor={resumen.eliminados} etiqueta="Eliminados" color="text-rose-600" />
    <Contador valor={resumen.movidos} etiqueta="Movidos" color="text-amber-600" />
    <Contador valor={resumen.sinCambios} etiqueta="Sin cambios" color="text-emerald-600" />
  </div>
);

const Contador = ({
  valor,
  etiqueta,
  color,
}: {
  valor: number;
  etiqueta: string;
  color: string;
}) => (
  <span className="border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[8px] font-black uppercase tracking-wider">
    <strong className={`text-sm ${color}`}>{valor}</strong>{' '}
    <span className="text-slate-400">{etiqueta}</span>
  </span>
);

const LeyendaCambios = () => (
  <div className="flex flex-wrap items-center gap-2">
    <span className="flex items-center gap-1.5 text-[8px] font-bold uppercase tracking-wider text-amber-600">
      <span className="h-3 w-3 border-2 border-dashed border-amber-500 bg-amber-500/10" />
      Propuesto
    </span>
    <span className="flex items-center gap-1.5 text-[8px] font-bold uppercase tracking-wider text-red-600">
      <span className="h-3 w-3 border-2 border-dashed border-red-500 bg-red-500/10" />
      Confirmado
    </span>
    <span className="text-[8px] font-medium text-slate-400">
      Los rectángulos se marcan sobre la imagen B.
    </span>
  </div>
);

const Leyenda = () => (
  <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
    {(Object.keys(ETIQUETAS) as EstadoDeteccion[]).map((estado) => (
      <span
        key={estado}
        className="flex items-center gap-1.5 text-[8px] font-bold uppercase tracking-wider text-slate-400"
      >
        <span className={`h-2.5 w-2.5 border ${COLORES[estado]}`} />
        {ETIQUETAS[estado]}
      </span>
    ))}
  </div>
);
