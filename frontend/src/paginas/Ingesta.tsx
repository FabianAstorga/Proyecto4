import { useEffect, useRef, useState, type DragEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ImagePlus,
  Loader2,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { ModuloButton } from '@/components/ModuloButton';
import { ModuloHeader } from '@/components/ModuloHeader';
import { useAuth } from '@/context/AuthContext';
import {
  misionesService,
  type MisionDetalle,
} from '@/services/misiones.service';
import { ui } from '@/utils/SwalService';
import { cn } from '@/utils/format';

interface ImagenCargada {
  id: string;
  file: File;
  url: string;
}

const nuevoId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const formatearFecha = (valor: string) => {
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime())
    ? valor
    : fecha.toLocaleString('es-CL', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
};

export const Ingesta = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const itemsRef = useRef<ImagenCargada[]>([]);
  const [gridRef] = useAutoAnimate<HTMLDivElement>();
  const [items, setItems] = useState<ImagenCargada[]>([]);
  const [dragging, setDragging] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [resultado, setResultado] = useState<MisionDetalle | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(
    () => () => {
      itemsRef.current.forEach((item) => URL.revokeObjectURL(item.url));
    },
    [],
  );

  const agregarArchivos = (files: FileList | File[]) => {
    const lista = Array.from(files).filter((file) =>
      file.type.startsWith('image/'),
    );
    if (lista.length === 0) return;

    setError(null);
    setResultado(null);
    setItems((prev) => [
      ...prev,
      ...lista.map((file) => ({
        id: nuevoId(),
        file,
        url: URL.createObjectURL(file),
      })),
    ]);
  };

  const eliminarImagen = (id: string) => {
    setItems((prev) => {
      const objetivo = prev.find((item) => item.id === id);
      if (objetivo) URL.revokeObjectURL(objetivo.url);
      return prev.filter((item) => item.id !== id);
    });
  };

  const guardarLote = async () => {
    if (items.length === 0 || guardando) return;

    setGuardando(true);
    setError(null);
    try {
      const lote = await misionesService.crear(
        items.map((item) => item.file),
      );
      items.forEach((item) => URL.revokeObjectURL(item.url));
      setItems([]);
      setResultado(lote);
      ui.exito(
        'Lote guardado',
        `${lote.codigo} · ${lote.totalFotos} fotos asignadas por GPS.`,
      );
    } catch (excepcion) {
      setError(
        excepcion instanceof Error
          ? excepcion.message
          : 'No fue posible guardar el lote.',
      );
    } finally {
      setGuardando(false);
    }
  };

  const manejarSoltar = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    agregarArchivos(event.dataTransfer.files);
  };

  const irARoi = () => navigate('/administracion?tab=roi');

  return (
    <div className="page-fill flex flex-col bg-white/95">
      <ModuloHeader
        icon={ImagePlus}
        title="Ingesta de lotes"
      />

      <div className="flex flex-1 flex-col p-4 md:p-6">

        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragEnter={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={manejarSoltar}
          className={cn(
            'relative min-h-[340px] flex-1 cursor-pointer overflow-hidden border-2 border-dashed bg-slate-50 outline-none transition-colors md:min-h-[400px]',
            dragging
              ? 'border-[#0F766E] bg-emerald-50'
              : 'border-slate-300 hover:border-[#0F766E]/60 hover:bg-emerald-50/20',
          )}
          aria-label="Agregar imágenes del lote"
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(event) => {
              if (event.target.files) agregarArchivos(event.target.files);
              event.target.value = '';
            }}
          />

          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
              <div className="grid h-16 w-16 place-items-center rounded-full border border-slate-200 bg-white text-[#0F766E] shadow-sm">
                <ImagePlus className="h-8 w-8" />
              </div>
              <div>
                <p className="text-sm font-black uppercase tracking-[0.18em] text-[#003B5C]">
                  Haz clic o arrastra imágenes aquí
                </p>
                <p className="mt-2 text-xs font-medium text-slate-500">
                  Puedes seleccionar varias imágenes del mismo vuelo.
                </p>
              </div>
            </div>
          ) : (
            <div className="p-3 pr-2">
              <div
                ref={gridRef}
                className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4"
              >
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="group relative aspect-square overflow-hidden border border-slate-200 bg-white shadow-sm"
                    onClick={(event) => event.stopPropagation()}
                    onKeyDown={(event) => event.stopPropagation()}
                  >
                    <img
                      src={item.url}
                      alt={item.file.name}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-[#002B45]/60 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          eliminarImagen(item.id);
                        }}
                        aria-label={`Eliminar ${item.file.name}`}
                        title="Quitar imagen"
                        className="grid h-9 w-9 place-items-center rounded-full bg-white text-red-600 shadow-lg transition-transform hover:scale-110"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-2 py-1 text-[8px] font-bold text-white">
                      {item.file.name}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <ModuloButton
            onClick={() => void guardarLote()}
            disabled={items.length === 0 || guardando}
          >
            {guardando ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {guardando ? 'Guardando lote...' : 'Guardar lote'}
          </ModuloButton>
          {items.length > 0 && (
            <ModuloButton
              variant="secondary"
              onClick={() => {
                items.forEach((item) => URL.revokeObjectURL(item.url));
                setItems([]);
                setError(null);
              }}
            >
              <RefreshCw className="h-4 w-4" />
              Limpiar selección
            </ModuloButton>
          )}
        </div>

        {error && (
          <p
            role="alert"
            className="mt-3 text-center text-[10px] font-bold text-red-600"
          >
            {error}
          </p>
        )}

        {resultado && (
          <section className="mt-5 border border-emerald-200 bg-emerald-50/60 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[9px] font-black uppercase tracking-[0.18em] text-emerald-700">
                  Lote guardado
                </p>
                <p className="mt-1 text-sm font-black uppercase tracking-tight text-[#003B5C]">
                  {resultado.codigo}
                </p>
                <p className="mt-1 text-[10px] font-medium text-slate-500">
                  Subido {formatearFecha(resultado.fechaSubida)} -{' '}
                  {resultado.totalFotos} fotos - {resultado.capturasCompletas}/7 capturas
                </p>
                <p className="mt-1 text-[10px] font-medium text-slate-500">
                  Imágenes {formatearFecha(resultado.fecha)}
                </p>

              </div>
            </div>

            {resultado.estado === 'PENDIENTE_ROI' && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-emerald-200 pt-3">
                <p className="text-[10px] font-medium leading-relaxed text-amber-800">
                  Las fotos ya están cargadas. Falta que el administrador
                  configure los ROI para generar los conteos automáticos.
                </p>
                {user?.rol === 'Admin' && (
                  <button
                    type="button"
                    onClick={irARoi}
                    className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-4 py-2 text-[8px] font-black uppercase tracking-wider text-white"
                  >
                    Configurar ROI
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {resultado.notas && (
              <div className="mt-3 border-t border-emerald-200 pt-3 text-[9px] font-medium leading-relaxed text-amber-800">
                {resultado.notas}
              </div>
            )}

            <div className="mt-3 flex flex-wrap gap-2 border-t border-emerald-200 pt-3">
              <ModuloButton
                variant="secondary"
                onClick={() => navigate('/comparador')}
              >
                <ArrowRight className="h-4 w-4" />
                Ir al comparador
              </ModuloButton>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
