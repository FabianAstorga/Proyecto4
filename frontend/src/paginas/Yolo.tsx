import { useEffect, useRef, useState, type RefObject } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileText,
  ImagePlus,
  Loader2,
  ScanSearch,
  Sparkles,
  X,
} from 'lucide-react';
import { ModuloButton } from '@/components/ModuloButton';
import { ModuloHeader } from '@/components/ModuloHeader';
import { informesService } from '@/services/reports.service';
import { ui } from '@/utils/SwalService';
import {
  compararConYolo,
  type CirculoCambio,
  type ComparacionYolo,
  type DeteccionImagenYolo,
  type DeteccionYolo,
  type EstadoDeteccion,
} from '@/services/yolo.service';

interface ImagenSeleccionada {
  archivo: File;
  url: string;
}

const EJEMPLOS = [
  'patio de contenedores',
  'pila de contenedores',
  'terminal de camiones',
  'contenedor',
  'camion',
];

const PROMPT_AUTOMATICO =
  'patio de contenedores, pila de contenedores, terminal de camiones';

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

export const Yolo = () => {
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState(PROMPT_AUTOMATICO);
  const [modoAutomatico, setModoAutomatico] = useState(true);
  const [imagenA, setImagenA] = useState<ImagenSeleccionada | null>(null);
  const [imagenB, setImagenB] = useState<ImagenSeleccionada | null>(null);
  const [resultado, setResultado] = useState<ComparacionYolo | null>(null);
  const [vistaCambios, setVistaCambios] = useState(true);
  const [cargando, setCargando] = useState(false);
  const [generandoInforme, setGenerandoInforme] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputARef = useRef<HTMLInputElement>(null);
  const inputBRef = useRef<HTMLInputElement>(null);

  useEffect(
    () => () => {
      if (imagenA) URL.revokeObjectURL(imagenA.url);
    },
    [imagenA],
  );

  useEffect(
    () => () => {
      if (imagenB) URL.revokeObjectURL(imagenB.url);
    },
    [imagenB],
  );

  const seleccionarImagen = (
    archivo: File | undefined,
    setter: (imagen: ImagenSeleccionada | null) => void,
  ) => {
    if (!archivo) return;
    setter({ archivo, url: URL.createObjectURL(archivo) });
    setResultado(null);
    setError(null);
  };

  const promptFinal = modoAutomatico ? PROMPT_AUTOMATICO : prompt.trim();

  const ejecutar = async () => {
    if (!promptFinal || !imagenA || !imagenB || cargando) return;
    setCargando(true);
    setError(null);
    setResultado(null);

    try {
      const comparacion = await compararConYolo(
        promptFinal,
        imagenA.archivo,
        imagenB.archivo,
      );
      setResultado(comparacion);
    } catch (exception) {
      setError(
        exception instanceof Error
          ? exception.message
          : 'No fue posible ejecutar la deteccion.',
      );
    } finally {
      setCargando(false);
    }
  };

  const generarInforme = async () => {
    if (!resultado || !imagenA || !imagenB || generandoInforme) return;
    setGenerandoInforme(true);
    setError(null);

    try {
      const informe = await informesService.crear({
        modulo: 'yolo',
        prompt: resultado.prompt,
        automatico: modoAutomatico,
        imagenA: imagenA.archivo.name,
        imagenB: imagenB.archivo.name,
        circulos: resultado.circulos.length,
        resumen: resultado.resumenCambios,
      });

      navigate('/reportes', {
        state: { abrirInforme: informe.idInforme },
      });
    } catch (excepcion) {
      ui.error(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible generar el informe.',
      );
    } finally {
      setGenerandoInforme(false);
    }
  };

  return (
    <div className="min-h-full bg-white/95">
      <ModuloHeader
        icon={ScanSearch}
        title="Deteccion YOLOE"
        subtitle="Sube dos imagenes de la misma zona; el sistema marca automaticamente los sectores que cambiaron."
      />

      <div className="space-y-4 p-4 md:p-6">
        <section className="border border-slate-200 bg-white shadow-sm">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
            <div className="flex items-center gap-3">
              <Sparkles className="h-4 w-4 text-[#0F766E]" />
              <div>
                <p className="text-[9px] font-black uppercase tracking-[0.18em] text-slate-500">
                  Clases de detección
                </p>
                <p className="mt-0.5 text-[10px] font-medium text-slate-400">
                  Las imágenes se procesan sin escribir el texto manualmente.
                </p>
              </div>
            </div>
            <div className="flex border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setModoAutomatico(true)}
                className={`px-2.5 py-1.5 text-[8px] font-black uppercase tracking-wider transition-colors ${
                  modoAutomatico
                    ? 'bg-[#0F766E] text-white'
                    : 'text-slate-500 hover:text-[#0F766E]'
                }`}
              >
                Automático
              </button>
              <button
                type="button"
                onClick={() => setModoAutomatico(false)}
                className={`px-2.5 py-1.5 text-[8px] font-black uppercase tracking-wider transition-colors ${
                  !modoAutomatico
                    ? 'bg-[#0F766E] text-white'
                    : 'text-slate-500 hover:text-[#0F766E]'
                }`}
              >
                Personalizado
              </button>
            </div>
          </header>

          <div className="space-y-3 p-4">
            <input
              value={modoAutomatico ? PROMPT_AUTOMATICO : prompt}
              onChange={(event) => setPrompt(event.target.value)}
              readOnly={modoAutomatico}
              placeholder={PROMPT_AUTOMATICO}
              className={`w-full border border-slate-200 px-3.5 py-3 text-sm font-semibold outline-none transition-colors placeholder:text-slate-400 focus:border-[#0F766E] ${
                modoAutomatico
                  ? 'cursor-default bg-slate-100 text-slate-500'
                  : 'bg-slate-50 text-slate-800 focus:bg-white'
              }`}
            />

            {!modoAutomatico && (
              <div className="flex flex-wrap gap-1.5">
                {EJEMPLOS.map((ejemplo) => (
                  <button
                    key={ejemplo}
                    type="button"
                    onClick={() => setPrompt(ejemplo)}
                    className="border border-slate-200 bg-white px-2.5 py-1.5 text-[9px] font-black uppercase tracking-wider text-slate-500 transition-colors hover:border-[#0F766E]/40 hover:text-[#0F766E]"
                  >
                    {ejemplo}
                  </button>
                ))}
              </div>
            )}

            {modoAutomatico && (
              <p className="text-[9px] font-medium uppercase tracking-[0.12em] text-slate-400">
                Texto interno: patio de contenedores, pila de contenedores y terminal de camiones.
              </p>
            )}
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          <SelectorYolo
            slot="A"
            imagen={imagenA}
            inputRef={inputARef}
            onSelect={(archivo) => seleccionarImagen(archivo, setImagenA)}
            onClear={() => {
              setImagenA(null);
              setResultado(null);
            }}
          />
          <SelectorYolo
            slot="B"
            imagen={imagenB}
            inputRef={inputBRef}
            onSelect={(archivo) => seleccionarImagen(archivo, setImagenB)}
            onClear={() => {
              setImagenB(null);
              setResultado(null);
            }}
          />
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 bg-white px-4 py-3">
          <p className="text-[9px] font-medium uppercase tracking-[0.14em] text-slate-400">
            La primera deteccion puede tardar mientras se carga el modelo.
          </p>
          <ModuloButton
            onClick={() => void ejecutar()}
            disabled={!promptFinal || !imagenA || !imagenB || cargando}
          >
            {cargando ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ScanSearch className="h-4 w-4" />
            )}
            {cargando ? 'Analizando...' : 'Detectar y comparar'}
          </ModuloButton>
        </div>

        {error && (
          <div
            role="alert"
            className="border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
          >
            {error}
          </div>
        )}

        {resultado && (
          <section className="space-y-4 border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[9px] font-black uppercase tracking-[0.18em] text-slate-400">
                  Resultado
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
                <button
                  type="button"
                  onClick={() => void generarInforme()}
                  disabled={generandoInforme}
                  className="inline-flex items-center gap-1.5 bg-[#003B5C] px-3 py-2 text-[8px] font-black uppercase tracking-wider text-white transition-colors hover:bg-[#002B45] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <FileText className="h-3.5 w-3.5" />
                  {generandoInforme ? 'Generando...' : 'Generar informe'}
                </button>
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

                <div className="grid gap-4 md:grid-cols-2">
                  {imagenA && (
                    <ImagenCambios
                      titulo="Imagen A"
                      url={imagenA.url}
                      ancho={resultado.imagenA.ancho}
                      alto={resultado.imagenA.alto}
                      circulos={[]}
                    />
                  )}
                  {imagenB && (
                    <ImagenCambios
                      titulo="Imagen B"
                      url={imagenB.url}
                      ancho={resultado.imagenB.ancho}
                      alto={resultado.imagenB.alto}
                      circulos={resultado.circulos}
                    />
                  )}
                </div>

                <LeyendaCambios />
              </>
            ) : (
              <>
                <div className="grid gap-4 md:grid-cols-2">
                  {imagenA && (
                    <ImagenDetectada
                      titulo="Imagen A"
                      url={imagenA.url}
                      resultado={resultado.imagenA}
                    />
                  )}
                  {imagenB && (
                    <ImagenDetectada
                      titulo="Imagen B"
                      url={imagenB.url}
                      resultado={resultado.imagenB}
                    />
                  )}
                </div>
                <Leyenda />
              </>
            )}
          </section>
        )}
      </div>
    </div>
  );
};

const SelectorYolo = ({
  slot,
  imagen,
  inputRef,
  onSelect,
  onClear,
}: {
  slot: 'A' | 'B';
  imagen: ImagenSeleccionada | null;
  inputRef: RefObject<HTMLInputElement | null>;
  onSelect: (archivo: File | undefined) => void;
  onClear: () => void;
}) => (
  <article className="overflow-hidden border border-slate-200 bg-white shadow-sm">
    <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-3 py-2.5">
      <div className="flex items-center gap-2">
        <span
          className={
            slot === 'A'
              ? 'grid h-6 w-6 place-items-center bg-blue-600 text-[10px] font-black text-white'
              : 'grid h-6 w-6 place-items-center bg-[#ffd700] text-[10px] font-black text-[#001a35]'
          }
        >
          {slot}
        </span>
        <span className="text-[8px] font-black uppercase tracking-[0.18em] text-slate-400">
          Imagen {slot}
        </span>
      </div>
      {imagen && (
        <button
          type="button"
          onClick={onClear}
          aria-label={`Quitar imagen ${slot}`}
          className="grid h-6 w-6 place-items-center text-slate-400 transition-colors hover:text-red-600"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </header>

    <input
      ref={inputRef}
      type="file"
      accept="image/*"
      className="hidden"
      onChange={(event) => {
        onSelect(event.target.files?.[0]);
        event.target.value = '';
      }}
    />

    <button
      type="button"
      onClick={() => inputRef.current?.click()}
      className="group block h-52 w-full overflow-hidden bg-slate-50 text-left"
    >
      {imagen ? (
        <img
          src={imagen.url}
          alt={`Imagen ${slot}`}
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
        />
      ) : (
        <span className="flex h-full flex-col items-center justify-center gap-3 border border-dashed border-slate-200 bg-white/60">
          <span className="grid h-11 w-11 place-items-center rounded-full border border-slate-200 bg-white text-slate-400 shadow-sm">
            <ImagePlus className="h-5 w-5" />
          </span>
          <span className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-500">
            Seleccionar imagen {slot}
          </span>
        </span>
      )}
    </button>

    <p className="truncate border-t border-slate-100 px-3 py-2 text-[9px] font-bold uppercase tracking-wider text-slate-400">
      {imagen?.archivo.name ?? 'Sin imagen'}
    </p>
  </article>
);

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

const ImagenCambios = ({
  titulo,
  url,
  ancho,
  alto,
  circulos,
}: {
  titulo: string;
  url: string;
  ancho: number;
  alto: number;
  circulos: CirculoCambio[];
}) => (
  <article className="overflow-hidden border border-slate-200 bg-slate-50">
    <header className="flex items-center justify-between border-b border-slate-200 bg-white px-3 py-2">
      <p className="text-[9px] font-black uppercase tracking-[0.18em] text-slate-500">
        {titulo}
      </p>
      <p className="text-[9px] font-bold text-slate-400">
        {circulos.length > 0 ? 'Cambios marcados' : 'Sin cambios marcados'}
      </p>
    </header>
    <div className="relative">
      <img src={url} alt={titulo} className="block w-full" />
      {circulos.length > 0 && (
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 ${ancho} ${alto}`}
          preserveAspectRatio="none"
        >
          {circulos.map((circulo, indice) => (
            <g key={`${circulo.x}-${circulo.y}-${indice}`}>
              <circle
                cx={circulo.x}
                cy={circulo.y}
                r={circulo.radio}
                fill="rgba(239, 68, 68, 0.14)"
                stroke="#ef4444"
                strokeWidth={4}
                vectorEffect="non-scaling-stroke"
              />
              <circle
                cx={circulo.x}
                cy={circulo.y}
                r={4}
                fill="#ef4444"
              />
            </g>
          ))}
        </svg>
      )}
    </div>
  </article>
);

const LeyendaCambios = () => (
  <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
    <span className="flex items-center gap-1.5 text-[8px] font-bold uppercase tracking-wider text-red-600">
      <span className="h-3 w-3 rounded-full border-2 border-red-500 bg-red-500/10" />
      Cambio detectado
    </span>
    <span className="text-[8px] font-medium text-slate-400">
      Los círculos se marcan sobre la imagen B.
    </span>
  </div>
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

const Leyenda = () => (
  <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
    {(Object.keys(ETIQUETAS) as EstadoDeteccion[]).map((estado) => (
      <span key={estado} className="flex items-center gap-1.5 text-[8px] font-bold uppercase tracking-wider text-slate-400">
        <span className={`h-2.5 w-2.5 border ${COLORES[estado]}`} />
        {ETIQUETAS[estado]}
      </span>
    ))}
  </div>
);
