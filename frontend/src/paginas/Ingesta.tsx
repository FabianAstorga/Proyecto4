import { useEffect, useRef, useState, type DragEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Check,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { ModuloButton } from '@/components/ModuloButton';
import { ModuloHeader } from '@/components/ModuloHeader';
import { ingestaService, type SectorOption } from '@/services/ingesta.service';
import { ingestaDraftService } from '@/services/ingestaDraft.service';
import { ui } from '@/utils/SwalService';
import { cn } from '@/utils/format';

interface ImagenCargada {
  id: string;
  file: File;
  url: string;
  esDron: boolean | null;
}

const nuevoId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const detectarImagenDron = async (file: File): Promise<boolean> => {
  try {
    const cabecera = await file.slice(0, 1_048_576).text();
    return /drone-dji:|DroneModel\s*=\s*["']?DJI|(?:tiff|exif):Make\s*=\s*["']?DJI/i.test(
      cabecera,
    );
  } catch {
    return false;
  }
};

export const Ingesta = () => {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const borradorInicialRef = useRef(ingestaDraftService.obtener());
  const itemsRef = useRef<ImagenCargada[]>([]);
  const conservarUrlsRef = useRef(Boolean(borradorInicialRef.current));
  const [gridRef] = useAutoAnimate<HTMLDivElement>();
  const [items, setItems] = useState<ImagenCargada[]>(() =>
    (borradorInicialRef.current?.fotos ?? []).map((foto) => ({
      id: foto.id,
      file: foto.file,
      url: foto.url,
      esDron: null,
    })),
  );
  const [dragging, setDragging] = useState(false);
  const [sectores, setSectores] = useState<SectorOption[]>([]);
  const [idSector, setIdSector] = useState(
    borradorInicialRef.current
      ? String(borradorInicialRef.current.idSector)
      : '',
  );
  const [cargandoSectores, setCargandoSectores] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [hayBorrador, setHayBorrador] = useState(
    Boolean(borradorInicialRef.current),
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    ingestaService
      .listarSectores()
      .then((lista) => {
        if (!active) return;
        setSectores(lista);
        const preferido =
          lista.find((sector) => sector.codigo === 'ZEAP-C') ?? lista[0];
        setIdSector((actual) =>
          actual || String(preferido?.idSector ?? ''),
        );
      })
      .catch((exception: unknown) => {
        if (!active) return;
        setError(
          exception instanceof Error
            ? exception.message
            : 'No fue posible cargar los sectores.',
        );
      })
      .finally(() => {
        if (active) setCargandoSectores(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    const pendientes = items.filter((item) => item.esDron === null);
    if (pendientes.length === 0) return;

    let active = true;
    void Promise.all(
      pendientes.map(async (item) => ({
        id: item.id,
        esDron: await detectarImagenDron(item.file),
      })),
    ).then((resultados) => {
      if (!active) return;
      const detectados = new Map(
        resultados.map((resultado) => [resultado.id, resultado.esDron]),
      );
      setItems((prev) =>
        prev.map((item) =>
          detectados.has(item.id)
            ? { ...item, esDron: detectados.get(item.id) ?? false }
            : item,
        ),
      );
    });

    return () => {
      active = false;
    };
    // Solo se ejecuta al recuperar un borrador local.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(
    () => () => {
      if (conservarUrlsRef.current) return;
      itemsRef.current.forEach((item) => URL.revokeObjectURL(item.url));
    },
    [],
  );

  const agregarArchivos = async (files: FileList | File[]) => {
    const lista = Array.from(files);
    if (lista.length === 0) return;

    const next = await Promise.all(
      lista.map(async (file) => ({
        id: nuevoId(),
        file,
        url: URL.createObjectURL(file),
        esDron: await detectarImagenDron(file),
      })),
    );

    setItems((prev) => [...prev, ...next]);
  };

  const duplicarImagen = (id: string) => {
    setItems((prev) => {
      const index = prev.findIndex((item) => item.id === id);
      if (index < 0) return prev;

      const source = prev[index];
      const copy: ImagenCargada = {
        ...source,
        id: nuevoId(),
        url: URL.createObjectURL(source.file),
      };

      return [...prev.slice(0, index + 1), copy, ...prev.slice(index + 1)];
    });
  };

  const eliminarImagen = (id: string) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((item) => item.id !== id);
    });
  };

  const guardarLote = async (irAlComparador = false) => {
    if (items.length === 0 || !idSector || guardando) return;

    setGuardando(true);
    setError(null);

    try {
      const vuelo = await ingestaService.crearVuelo(
        Number(idSector),
        items.map((item) => item.file),
      );

      ingestaDraftService.limpiar();
      conservarUrlsRef.current = false;
      setItems([]);
      setHayBorrador(false);
      ui.exito(
        'Lote guardado',
        `${vuelo.codigoVuelo} · ${vuelo.totalArchivos} imágenes`,
      );

      if (irAlComparador) {
        navigate(
          `/comparador?idVuelo=${vuelo.idVuelo}&modo=lote&paso=1`,
        );
      }
    } catch (exception) {
      setError(
        exception instanceof Error
          ? exception.message
          : 'No fue posible guardar el lote.',
      );
    } finally {
      setGuardando(false);
    }
  };

  const descartarBorrador = () => {
    ingestaDraftService.limpiar();
    conservarUrlsRef.current = false;
    setHayBorrador(false);
    setItems([]);
    setError(null);
  };

  const manejarSoltar = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    void agregarArchivos(event.dataTransfer.files);
  };

  const imagenesSinDron = items.filter((item) => item.esDron === false).length;

  return (
    <div className="min-h-full bg-white/95">
      <ModuloHeader
        icon={ImagePlus}
        title="Ingesta de imágenes"
        subtitle="Selecciona o arrastra las imágenes del vuelo. Puedes guardar el lote sin ir al comparador y cargar más vuelos cuando quieras."
      />

      <div className="p-4 md:p-6">
        <div className="mb-4 flex flex-col gap-2 border border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <label
            htmlFor="sector-ingesta"
            className="text-[9px] font-black uppercase tracking-[0.18em] text-slate-500"
          >
            Sector del lote
          </label>
          <select
            id="sector-ingesta"
            value={idSector}
            onChange={(event) => setIdSector(event.target.value)}
            disabled={cargandoSectores}
            className="min-w-[220px] border border-slate-200 bg-white px-3 py-2 text-[11px] font-bold text-[#003B5C] outline-none transition-colors focus:border-[#0F766E] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {cargandoSectores && <option value="">Cargando sectores…</option>}
            {!cargandoSectores && sectores.length === 0 && (
              <option value="">Sin sectores disponibles</option>
            )}
            {sectores.map((sector) => (
              <option key={sector.idSector} value={sector.idSector}>
                {sector.codigo}
              </option>
            ))}
          </select>
        </div>

        {imagenesSinDron > 0 && (
          <div
            role="status"
            className="mb-4 flex items-start gap-3 border border-amber-300 bg-amber-50 px-4 py-3"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.16em] text-amber-800">
                Imágenes sin metadatos de dron
              </p>
              <p className="mt-1 text-[10px] font-medium text-amber-800">
                {imagenesSinDron === 1
                  ? '1 imagen no es una imagen del dron.'
                  : `${imagenesSinDron} imágenes no son imágenes del dron.`}{' '}
                Se guardarán igualmente, pero no se usarán metadatos de vuelo
                para ellas.
              </p>
            </div>
          </div>
        )}

        {hayBorrador && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border border-amber-200 bg-amber-50 px-4 py-3">
            <div>
              <p className="text-[9px] font-black uppercase tracking-[0.16em] text-amber-800">
                Borrador local
              </p>
              <p className="mt-1 text-[10px] font-medium text-amber-700">
                Estas imágenes todavía no están guardadas en el sistema. Se mantendrán hasta cerrar o recargar la página.
              </p>
            </div>
            <button
              type="button"
              onClick={descartarBorrador}
              className="border border-amber-300 bg-white px-3 py-2 text-[8px] font-black uppercase tracking-wider text-amber-800 transition-colors hover:bg-amber-100"
            >
              Descartar
            </button>
          </div>
        )}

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
            'relative h-[360px] cursor-pointer overflow-hidden border-2 border-dashed bg-slate-50 outline-none transition-colors md:h-[420px]',
            dragging
              ? 'border-[#0F766E] bg-emerald-50'
              : 'border-slate-300 hover:border-[#0F766E]/60 hover:bg-emerald-50/20',
          )}
          aria-label="Agregar imágenes desde el computador"
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(event) => {
              if (event.target.files) void agregarArchivos(event.target.files);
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
                  Puedes seleccionar varias imágenes a la vez.
                </p>
              </div>
            </div>
          ) : (
            <div className="h-full overflow-y-auto p-3 pr-2">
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

                    {item.esDron === false && (
                      <span className="absolute left-2 top-2 z-10 bg-amber-300 px-2 py-1 text-[7px] font-black uppercase tracking-wider text-amber-950 shadow">
                        No es una imagen del dron
                      </span>
                    )}

                    <div className="absolute inset-0 flex items-center justify-center gap-2 bg-[#002B45]/60 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          duplicarImagen(item.id);
                        }}
                        aria-label={`Duplicar ${item.file.name}`}
                        title="Duplicar imagen"
                        className="grid h-9 w-9 place-items-center rounded-full bg-white text-[#003B5C] shadow-lg transition-transform hover:scale-110"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          eliminarImagen(item.id);
                        }}
                        aria-label={`Eliminar ${item.file.name}`}
                        title="Eliminar imagen"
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
            onClick={() => void guardarLote(false)}
            disabled={items.length === 0 || !idSector || guardando}
          >
            {guardando ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            {guardando ? 'Guardando...' : 'Guardar lote'}
          </ModuloButton>
          <ModuloButton
            variant="secondary"
            onClick={() => void guardarLote(true)}
            disabled={items.length === 0 || !idSector || guardando}
          >
            <ArrowRight className="h-4 w-4" />
            Guardar y comparar
          </ModuloButton>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-3 text-center text-[10px] font-bold text-red-600"
          >
            {error}
          </p>
        )}
      </div>
    </div>
  );
};
