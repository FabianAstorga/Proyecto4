import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Columns2,
  FilePlus2,
  Images,
  Layers,
  Loader2,
  MapPin,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { ModuloButton } from '@/components/ModuloButton';
import { ModuloHeader } from '@/components/ModuloHeader';
import type { DatosInformeComparacion } from '@/components/ModalCrearInforme';
import { YoloResultado, type CambioRect } from '@/components/YoloResultado';
import { Cortina, ImpresionComparacion } from '@/components/Comparador';
import { getSector } from '@/mocks/data';
import {
  compararArchivos,
  compararFotografias,
  type AlgoritmoComparador,
} from '@/services/comparison.service';
import {
  ingestaService,
  type FotografiaGaleria,
  type VueloResumen,
} from '@/services/ingesta.service';
import { ingestaDraftService } from '@/services/ingestaDraft.service';
import { reporteDraftService } from '@/services/reporteDraft.service';
import { comparacionesService } from '@/services/comparaciones.service';
import {
  compararConYolo,
  type ComparacionYolo,
} from '@/services/yolo.service';
import type { Capture, SectorId } from '@/types';
import { cn } from '@/utils/format';

type ComparadorModo = 'lote' | 'imagenes' | 'zona';
type MetodoComparacion = AlgoritmoComparador | 'yolo';
type Paso = 1 | 2 | 3;

const PROMPT_AUTOMATICO =
  'patio de contenedores, pila de contenedores, terminal de camiones';

const EJEMPLOS_YOLO = [
  'patio de contenedores',
  'pila de contenedores',
  'terminal de camiones',
  'contenedor',
  'camion',
];

const METODOS: Array<{
  value: MetodoComparacion;
  label: string;
  description: string;
}> = [
  {
    value: 'precision',
    label: 'Escala de Grises',
    description: 'Diferencia + ratio con agrupación de círculos.',
  },
  {
    value: 'ratio',
    label: 'Ratio',
    description: 'División de imagen A sobre imagen B.',
  },
  {
    value: 'hibrido',
    label: 'Híbrido',
    description: 'Diferencia + ratio con validación de consenso.',
  },
  {
    value: 'yolo',
    label: 'YOLOE',
    description: 'Detección semántica y cambios macro con rectángulos editables.',
  },
];

const esMetodoComparacion = (
  valor: string | null,
): valor is MetodoComparacion =>
  valor === 'precision' ||
  valor === 'ratio' ||
  valor === 'hibrido' ||
  valor === 'yolo';

const PASOS: Array<{ numero: Paso; label: string }> = [
  { numero: 1, label: 'Origen' },
  { numero: 2, label: 'Imágenes A y B' },
  { numero: 3, label: 'Comparación' },
];

const SECTOR_IDS: Record<string, SectorId> = {
  'ZEAP-C': 'zeap-c',
  'PATIO-NORTE': 'patio-norte',
  'PATIO-SUR': 'patio-sur',
  'MUELLE-1': 'muelle-1',
  'ACCESO-VIAL': 'acceso-vial',
};

const obtenerSectorId = (codigo: string): SectorId =>
  SECTOR_IDS[codigo.toUpperCase()] ?? 'zeap-c';

const crearCaptura = (foto: FotografiaGaleria): Capture => {
  const fecha = new Date(foto.fechaCaptura);

  return {
    id: `foto-${foto.idFoto}`,
    sectorId: obtenerSectorId(foto.sectorCodigo),
    fecha: Number.isNaN(fecha.getTime())
      ? foto.fechaCaptura.slice(0, 10)
      : fecha.toISOString().slice(0, 10),
    hora: Number.isNaN(fecha.getTime())
      ? '00:00'
      : fecha.toTimeString().slice(0, 5),
    altitud: 0,
    gimbal: 0,
    lat: 0,
    lng: 0,
    archivo: foto.nombreArchivo,
    src: foto.url,
    vuelo: foto.codigoVuelo,
    operador: 'Operador EPA',
  };
};

const formatearBytes = (bytes: number | null) => {
  if (bytes === null) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const formatearDimensiones = (foto: FotografiaGaleria) =>
  foto.anchoPx && foto.altoPx ? `${foto.anchoPx}×${foto.altoPx}` : '—';

const MIN_DIFERENCIA_COMPARACION_MS = 60 * 60 * 1000;

const validarFechasComparacion = (
  fotoA: FotografiaGaleria | null,
  fotoB: FotografiaGaleria | null,
) => {
  if (!fotoA || !fotoB) return null;
  if (!fotoA.esImagenDron || !fotoB.esImagenDron) return null;

  const fechaA = new Date(fotoA.fechaCaptura);
  const fechaB = new Date(fotoB.fechaCaptura);
  if (Number.isNaN(fechaA.getTime()) || Number.isNaN(fechaB.getTime())) {
    return null;
  }

  const mismoDia =
    fechaA.getFullYear() === fechaB.getFullYear() &&
    fechaA.getMonth() === fechaB.getMonth() &&
    fechaA.getDate() === fechaB.getDate();

  if (
    mismoDia &&
    Math.abs(fechaA.getTime() - fechaB.getTime()) <
      MIN_DIFERENCIA_COMPARACION_MS
  ) {
    return 'Las imágenes A y B son del mismo día y están separadas por menos de 60 minutos. Selecciona capturas de días distintos o con mayor separación horaria.';
  }

  return null;
};

const crearArchivoDesdeFoto = async (
  foto: FotografiaGaleria,
): Promise<File> => {
  if (foto.archivo) return foto.archivo;

  const respuesta = await fetch(foto.url);
  if (!respuesta.ok) {
    throw new Error(`No fue posible leer la imagen ${foto.nombreArchivo}.`);
  }

  const blob = await respuesta.blob();
  return new File([blob], foto.nombreArchivo, {
    type: foto.mimeType ?? blob.type ?? 'image/jpeg',
  });
};

const fechaCorta = (valor?: string) => {
  if (!valor) return new Date().toISOString().slice(0, 10);
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime())
    ? valor.slice(0, 10)
    : fecha.toISOString().slice(0, 10);
};

const compararFotografiasOArchivos = async (
  fotoA: FotografiaGaleria,
  fotoB: FotografiaGaleria,
  algoritmo: AlgoritmoComparador,
  signal: AbortSignal,
) => {
  if (!fotoA.archivo && !fotoB.archivo) {
    return compararFotografias(fotoA.idFoto, fotoB.idFoto, algoritmo, signal);
  }

  const [archivoA, archivoB] = await Promise.all([
    crearArchivoDesdeFoto(fotoA),
    crearArchivoDesdeFoto(fotoB),
  ]);
  return compararArchivos(archivoA, archivoB, algoritmo, signal);
};

export const Comparador = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryIdVuelo = searchParams.get('idVuelo');
  const queryModo = searchParams.get('modo');
  const queryMetodo = searchParams.get('metodo');
  const queryBorrador = searchParams.get('borrador');
  const queryPaso = searchParams.get('paso') === '2' ? 2 : 1;
  const modoInicial: ComparadorModo =
    queryModo === 'imagenes' || queryModo === 'zona' ? queryModo : 'lote';
  const metodoInicial: MetodoComparacion = esMetodoComparacion(queryMetodo)
    ? queryMetodo
    : 'yolo';

  const [paso, setPaso] = useState<Paso>(queryPaso);
  const [modo, setModo] = useState<ComparadorModo>(modoInicial);
  const [metodo, setMetodo] = useState<MetodoComparacion>(metodoInicial);
  const [vuelos, setVuelos] = useState<VueloResumen[]>([]);
  const [fotos, setFotos] = useState<FotografiaGaleria[]>([]);
  const [idVuelo, setIdVuelo] = useState('');
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  const [fotoA, setFotoA] = useState<FotografiaGaleria | null>(null);
  const [fotoB, setFotoB] = useState<FotografiaGaleria | null>(null);
  const [urlProcesada, setUrlProcesada] = useState<string | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [errorProceso, setErrorProceso] = useState<string | null>(null);

  const [promptYolo, setPromptYolo] = useState(PROMPT_AUTOMATICO);
  const [modoAutomaticoYolo, setModoAutomaticoYolo] = useState(true);
  const [resultadoYolo, setResultadoYolo] = useState<ComparacionYolo | null>(
    null,
  );
  const [cambiosYolo, setCambiosYolo] = useState<CambioRect[]>([]);
  const [procesandoYolo, setProcesandoYolo] = useState(false);
  const [errorYolo, setErrorYolo] = useState<string | null>(null);

  const promptFinal = modoAutomaticoYolo
    ? PROMPT_AUTOMATICO
    : promptYolo.trim();
  const esYolo = metodo === 'yolo';
  const usaBorrador = Boolean(fotoA?.archivo || fotoB?.archivo);

  useEffect(() => {
    if (queryModo !== 'lote' && queryModo !== 'imagenes' && queryModo !== 'zona') {
      return;
    }

    setModo(queryModo);
    setPaso(queryPaso);
    setFotoA(null);
    setFotoB(null);
    setUrlProcesada(null);
  }, [queryModo, queryPaso]);

  useEffect(() => {
    if (esMetodoComparacion(queryMetodo)) {
      setMetodo(queryMetodo);
    }
  }, [queryMetodo]);

  useEffect(() => {
    let active = true;
    const borrador =
      queryBorrador === '1' ? ingestaDraftService.obtener() : null;
    const vueloBorrador: VueloResumen | null = borrador
      ? {
          idVuelo: -1,
          codigoVuelo: 'BORRADOR',
          fechaInicio: new Date(borrador.creadoEn).toISOString(),
          estadoCarga: 'BORRADOR',
          totalArchivos: borrador.fotos.length,
          idSector: borrador.idSector,
          sectorCodigo: borrador.sectorCodigo,
        }
      : null;
    const fotosBorrador: FotografiaGaleria[] = borrador
      ? borrador.fotos.map((foto, indice) => ({
          idFoto: -(indice + 1),
          nombreArchivo: foto.file.name,
          url: foto.url,
          mimeType: foto.file.type || 'image/jpeg',
          tamanoBytes: foto.file.size,
          anchoPx: null,
          altoPx: null,
          fechaCaptura: new Date(borrador.creadoEn).toISOString(),
          idVuelo: -1,
          codigoVuelo: 'BORRADOR',
          esImagenDron: false,
          sectorCodigo: borrador.sectorCodigo,
          archivo: foto.file,
        }))
      : [];

    Promise.all([
      ingestaService.listarVuelos(),
      ingestaService.listarFotografias(),
    ])
      .then(([lotes, todasLasFotos]) => {
        if (!active) return;

        const vuelosDisponibles = vueloBorrador
          ? [vueloBorrador, ...lotes]
          : lotes;
        const fotosDisponibles = [
          ...fotosBorrador,
          ...todasLasFotos,
        ];

        setVuelos(vuelosDisponibles);
        setFotos(fotosDisponibles);

        const queryId = Number(queryIdVuelo);
        const inicial =
          vueloBorrador ??
          vuelosDisponibles.find((lote) => lote.idVuelo === queryId) ??
          vuelosDisponibles[0];

        setIdVuelo(inicial ? String(inicial.idVuelo) : '');
      })
      .catch((exception: unknown) => {
        if (!active) return;
        setErrorCarga(
          exception instanceof Error
            ? exception.message
            : 'No fue posible cargar los lotes y fotografías.',
        );
      })
      .finally(() => {
        if (active) setCargando(false);
      });

    return () => {
      active = false;
    };
  }, [queryIdVuelo, queryBorrador]);

  const fotosFiltradas = useMemo(() => {
    if (modo !== 'lote') return fotos;
    const seleccionado = Number(idVuelo);
    return fotos.filter((foto) => foto.idVuelo === seleccionado);
  }, [fotos, idVuelo, modo]);

  const vueloSeleccionado = vuelos.find(
    (vuelo) => vuelo.idVuelo === Number(idVuelo),
  );

  const lotesConFotos = new Set(fotos.map((foto) => foto.idVuelo)).size;

  const sectorId = fotoA
    ? obtenerSectorId(fotoA.sectorCodigo)
    : fotoB
      ? obtenerSectorId(fotoB.sectorCodigo)
      : vueloSeleccionado
        ? obtenerSectorId(vueloSeleccionado.sectorCodigo)
        : '';

  const sector = sectorId ? getSector(sectorId) : undefined;
  const errorFechas = validarFechasComparacion(fotoA, fotoB);
  const advertenciaMetadatos = (() => {
    const sinDron = [
      fotoA && !fotoA.esImagenDron ? 'A' : null,
      fotoB && !fotoB.esImagenDron ? 'B' : null,
    ].filter((slot): slot is 'A' | 'B' => slot !== null);

    if (sinDron.length === 0) return null;

    const sujeto =
      sinDron.length === 2
        ? 'Las imágenes A y B no son imágenes del dron'
        : `La imagen ${sinDron[0]} no es una imagen del dron`;

    return `${sujeto} (sin metadatos DJI). Se permite la comparación como referencia visual, pero no se validará la fecha de captura.`;
  })();

  const capturaA = fotoA ? crearCaptura(fotoA) : null;
  const capturaProcesada: Capture | null =
    capturaA && urlProcesada
      ? {
          ...capturaA,
          id: 'deteccion-cambios',
          archivo: 'Detección de cambios',
          src: urlProcesada,
        }
      : null;
  const comparacion =
    capturaA && capturaProcesada
      ? { captureA: capturaA, captureB: capturaProcesada }
      : null;

  useEffect(() => {
    if (metodo === 'yolo' || usaBorrador) return;
    if (!fotoA || !fotoB || !capturaA || !capturaProcesada) return;
    void comparacionesService.guardar('comparador', {
      algoritmo: metodo,
      imagenA: fotoA.nombreArchivo,
      imagenB: fotoB.nombreArchivo,
      capturaA: capturaA.id,
      capturaB: capturaProcesada.id,
      sector: sectorId,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fotoA?.idFoto, fotoB?.idFoto, metodo, sectorId]);

  useEffect(
    () => () => {
      if (urlProcesada) URL.revokeObjectURL(urlProcesada);
    },
    [urlProcesada],
  );

  useEffect(() => {
    if (metodo === 'yolo') return;
    if (paso !== 3 || !fotoA || !fotoB) {
      setUrlProcesada(null);
      setErrorProceso(null);
      setProcesando(false);
      return;
    }

    const controller = new AbortController();
    setUrlProcesada(null);
    setErrorProceso(null);
    setProcesando(true);

    compararFotografiasOArchivos(fotoA, fotoB, metodo, controller.signal)
      .then(({ imagen }) => {
        if (controller.signal.aborted) return;
        setUrlProcesada(URL.createObjectURL(imagen));
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        setErrorProceso(
          error instanceof Error
            ? error.message
            : 'No fue posible procesar las imágenes.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setProcesando(false);
      });

    return () => controller.abort();
  }, [paso, fotoA, fotoB, metodo]);

  useEffect(() => {
    if (metodo !== 'yolo' || paso !== 3 || !fotoA || !fotoB) {
      setResultadoYolo(null);
      setCambiosYolo([]);
      setErrorYolo(null);
      setProcesandoYolo(false);
      return;
    }

    if (!promptFinal) {
      setResultadoYolo(null);
      setErrorYolo('Indica al menos una clase para ejecutar YOLOE.');
      setProcesandoYolo(false);
      return;
    }

    let activo = true;
    setResultadoYolo(null);
    setErrorYolo(null);
    setProcesandoYolo(true);

    Promise.all([crearArchivoDesdeFoto(fotoA), crearArchivoDesdeFoto(fotoB)])
      .then(([archivoA, archivoB]) =>
        compararConYolo(promptFinal, archivoA, archivoB),
      )
      .then((resultado) => {
        if (!activo) return;
        setResultadoYolo(resultado);
        if (!fotoA.archivo && !fotoB.archivo) {
          void comparacionesService.guardar('yolo', {
            prompt: resultado.prompt,
            automatico: modoAutomaticoYolo,
            imagenA: fotoA.nombreArchivo,
            imagenB: fotoB.nombreArchivo,
            circulos: resultado.circulos.length,
            resumen: resultado.resumenCambios,
            sector: sectorId,
          });
        }
      })
      .catch((error: unknown) => {
        if (!activo) return;
        setErrorYolo(
          error instanceof Error
            ? error.message
            : 'No fue posible ejecutar la detección YOLOE.',
        );
      })
      .finally(() => {
        if (activo) setProcesandoYolo(false);
      });

    return () => {
      activo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    metodo,
    paso,
    fotoA?.idFoto,
    fotoB?.idFoto,
    promptFinal,
    modoAutomaticoYolo,
    sectorId,
  ]);

  const cambiarModo = (next: ComparadorModo) => {
    setModo(next);
    setPaso(1);
    setFotoA(null);
    setFotoB(null);
  };

  const cambiarVuelo = (value: string) => {
    setIdVuelo(value);
    setFotoA(null);
    setFotoB(null);
  };

  const seleccionarFoto = (slot: 'A' | 'B', foto: FotografiaGaleria) => {
    if (slot === 'A') {
      setFotoA((actual) => (actual?.idFoto === foto.idFoto ? null : foto));
      if (fotoB?.idFoto === foto.idFoto) setFotoB(null);
    } else {
      setFotoB((actual) => (actual?.idFoto === foto.idFoto ? null : foto));
      if (fotoA?.idFoto === foto.idFoto) setFotoA(null);
    }
  };

  const sectorDbId = fotoA
    ? vuelos.find((vuelo) => vuelo.idVuelo === fotoA.idVuelo)?.idSector ?? 0
    : vueloSeleccionado?.idSector ?? 0;
  const sectorCodigoComparacion =
    fotoA?.sectorCodigo ?? vueloSeleccionado?.sectorCodigo ?? '';

  const abrirRutaInforme = (datos: DatosInformeComparacion) => {
    reporteDraftService.guardar(datos);
    navigate('/reportes/nuevo', {
      state: { datosInforme: datos },
    });
  };

  const abrirInformeComparacion = () => {
    if (metodo === 'yolo' || !comparacion || !fotoA || !fotoB) return;

    const fechaA = fechaCorta(fotoA.fechaCaptura);
    const fechaB = fechaCorta(fotoB.fechaCaptura);
    const resumenBase =
      'Comparación visual de imágenes con detección de cambios.';
    const resumen = advertenciaMetadatos
      ? `${resumenBase} ${advertenciaMetadatos}`
      : resumenBase;

    abrirRutaInforme({
      modulo: 'comparador',
      idSector: sectorDbId,
      sectorCodigo: sectorCodigoComparacion,
      fechaDesde: fechaA,
      fechaHasta: fechaB,
      titulo: `Informe de comparación — ${sectorCodigoComparacion || 'Sector EPA'}`,
      tipo: 'Comparación visual',
      resumen,
      comparacion: {
        modulo: 'comparador',
        algoritmo: metodo,
        imagenA: fotoA.nombreArchivo,
        imagenB: fotoB.nombreArchivo,
        fechaA,
        fechaB,
        capturaA: capturaA?.id,
        capturaB: capturaProcesada?.id,
        sector: sectorCodigoComparacion,
        resumen,
      },
    });
  };

  const abrirInformeYolo = () => {
    if (!resultadoYolo || !fotoA || !fotoB) return;

    const fechaA = fechaCorta(fotoA.fechaCaptura);
    const fechaB = fechaCorta(fotoB.fechaCaptura);
    const resumenBase = resultadoYolo.resumenCambios;
    const resumen = advertenciaMetadatos
      ? `${resumenBase} ${advertenciaMetadatos}`
      : resumenBase;

    abrirRutaInforme({
      modulo: 'yolo',
      idSector: sectorDbId,
      sectorCodigo: sectorCodigoComparacion,
      fechaDesde: fechaA,
      fechaHasta: fechaB,
      titulo: `Informe de detección YOLOE — ${sectorCodigoComparacion || 'Sector EPA'}`,
      tipo: 'Detección YOLOE',
      resumen,
      comparacion: {
        modulo: 'yolo',
        prompt: resultadoYolo.prompt,
        automatico: modoAutomaticoYolo,
        imagenA: fotoA.nombreArchivo,
        imagenB: fotoB.nombreArchivo,
        fechaA,
        fechaB,
        circulos: resultadoYolo.circulos.length,
        resumen,
        cambios: cambiosYolo,
        confirmados: cambiosYolo.filter((cambio) => cambio.confirmado).length,
        sector: sectorCodigoComparacion,
      },
    });
  };

  const abrirInformeActual = () => {
    if (esYolo) {
      abrirInformeYolo();
    } else {
      abrirInformeComparacion();
    }
  };

  const puedeContinuar =
    (modo === 'lote'
      ? Boolean(idVuelo) && fotosFiltradas.length > 0
      : modo === 'imagenes'
        ? fotos.length > 0
        : false) &&
    (metodo !== 'yolo' || Boolean(promptFinal));

  const puedeAplicar =
    Boolean(fotoA && fotoB) &&
    !errorFechas &&
    (metodo !== 'yolo' || Boolean(promptFinal));

  const sinDatos = !cargando && fotos.length === 0;

  return (
    <>
      <div className="min-h-full bg-white/95">
        <ModuloHeader
          icon={Columns2}
          title={
            <>
              Comparador <span className="text-[#7DD3FC]">visual</span>
            </>
          }
          subtitle="Selecciona un lote o fotografías ya cargadas, define A y B y elige el método clásico o YOLOE."
        />

        <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 md:px-6">
          <div className="flex items-center gap-2">
            {PASOS.map((item, index) => {
              const activo = paso === item.numero;
              const completado = paso > item.numero;

              return (
                <div key={item.numero} className="flex flex-1 items-center gap-2">
                  <span
                    className={cn(
                      'grid h-7 w-7 shrink-0 place-items-center rounded-full text-[10px] font-black',
                      activo
                        ? 'bg-[#003B5C] text-white'
                        : completado
                          ? 'bg-[#0F766E] text-white'
                          : 'bg-slate-200 text-slate-500',
                    )}
                  >
                    {completado ? <Check className="h-3.5 w-3.5" /> : item.numero}
                  </span>
                  <span
                    className={cn(
                      'hidden text-[9px] font-black uppercase tracking-[0.14em] sm:block',
                      activo
                        ? 'text-[#003B5C]'
                        : completado
                          ? 'text-[#0F766E]'
                          : 'text-slate-400',
                    )}
                  >
                    {item.label}
                  </span>
                  {index < PASOS.length - 1 && (
                    <span
                      className={cn(
                        'mx-1 h-px flex-1',
                        paso > item.numero ? 'bg-[#0F766E]/30' : 'bg-slate-200',
                      )}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-4 md:p-6">
          {paso === 1 && (
            <section className="border border-slate-200 bg-white shadow-sm">
              <header className="flex items-center gap-4 border-b border-slate-200 px-4 py-4 md:px-6">
                <span className="grid h-10 w-10 shrink-0 place-items-center bg-[#002855] text-sm font-black text-white">
                  01
                </span>
                <div>
                  <h2 className="text-xl font-black uppercase leading-none tracking-tighter text-[#002855] md:text-2xl">
                    Selecciona el origen
                  </h2>
                  <p className="mt-1 text-[10px] font-medium text-slate-500">
                    Elige si compararás un lote completo, imágenes sueltas o una zona.
                  </p>
                </div>
              </header>

              <div className="space-y-5 p-4 md:p-6">
                <div className="grid gap-2 sm:grid-cols-3">
                  <ModoBoton
                    active={modo === 'lote'}
                    icon={Layers}
                    label="Por lote"
                    onClick={() => cambiarModo('lote')}
                  />
                  <ModoBoton
                    active={modo === 'imagenes'}
                    icon={Images}
                    label="Por imagen"
                    onClick={() => cambiarModo('imagenes')}
                  />
                  <ModoBoton
                    active={modo === 'zona'}
                    icon={MapPin}
                    label="Por zona"
                    hint="Pronto"
                    onClick={() => cambiarModo('zona')}
                  />
                </div>

                <div className="border border-slate-200 bg-slate-50 p-3">
                  <p className="mb-2 text-[9px] font-black uppercase tracking-[0.18em] text-slate-500">
                    Método de comparación
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {METODOS.map((opcion) => (
                      <OpcionAlgoritmo
                        key={opcion.value}
                        active={metodo === opcion.value}
                        label={opcion.label}
                        description={opcion.description}
                        value={opcion.value}
                        onChange={setMetodo}
                      />
                    ))}
                  </div>
                </div>

                {esYolo && (
                  <div className="border border-sky-200 bg-sky-50 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-[#0F766E]" />
                        <div>
                          <p className="text-[9px] font-black uppercase tracking-[0.18em] text-slate-600">
                            Clases YOLOE
                          </p>
                          <p className="mt-0.5 text-[9px] font-medium text-slate-500">
                            Se aplicarán sobre las imágenes A y B que elijas en el paso 2.
                          </p>
                        </div>
                      </div>
                      <div className="flex border border-slate-200 bg-white p-0.5">
                        <button
                          type="button"
                          onClick={() => setModoAutomaticoYolo(true)}
                          className={`px-2.5 py-1.5 text-[8px] font-black uppercase tracking-wider transition-colors ${
                            modoAutomaticoYolo
                              ? 'bg-[#0F766E] text-white'
                              : 'text-slate-500 hover:text-[#0F766E]'
                          }`}
                        >
                          Automático
                        </button>
                        <button
                          type="button"
                          onClick={() => setModoAutomaticoYolo(false)}
                          className={`px-2.5 py-1.5 text-[8px] font-black uppercase tracking-wider transition-colors ${
                            !modoAutomaticoYolo
                              ? 'bg-[#0F766E] text-white'
                              : 'text-slate-500 hover:text-[#0F766E]'
                          }`}
                        >
                          Personalizado
                        </button>
                      </div>
                    </div>

                    <input
                      value={modoAutomaticoYolo ? PROMPT_AUTOMATICO : promptYolo}
                      onChange={(event) => setPromptYolo(event.target.value)}
                      readOnly={modoAutomaticoYolo}
                      placeholder={PROMPT_AUTOMATICO}
                      className={`mt-3 w-full border border-slate-200 px-3.5 py-3 text-sm font-semibold outline-none transition-colors placeholder:text-slate-400 focus:border-[#0F766E] ${
                        modoAutomaticoYolo
                          ? 'cursor-default bg-white/70 text-slate-500'
                          : 'bg-white text-slate-800'
                      }`}
                    />

                    {!modoAutomaticoYolo && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {EJEMPLOS_YOLO.map((ejemplo) => (
                          <button
                            key={ejemplo}
                            type="button"
                            onClick={() => setPromptYolo(ejemplo)}
                            className="border border-slate-200 bg-white px-2.5 py-1.5 text-[9px] font-black uppercase tracking-wider text-slate-500 transition-colors hover:border-[#0F766E]/40 hover:text-[#0F766E]"
                          >
                            {ejemplo}
                          </button>
                        ))}
                      </div>
                    )}

                    {modoAutomaticoYolo && (
                      <p className="mt-2 text-[9px] font-medium uppercase tracking-[0.12em] text-slate-400">
                        Texto interno: patio de contenedores, pila de contenedores y terminal de camiones.
                      </p>
                    )}
                    <p className="mt-2 text-[9px] font-medium uppercase tracking-[0.12em] text-slate-400">
                      Precisión: análisis en mosaico 2×2 para detectar objetos pequeños.
                    </p>
                  </div>
                )}

                {modo === 'lote' && (
                  <div className="flex flex-col gap-3 border border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-[9px] font-black uppercase tracking-[0.18em] text-slate-500">
                        Lote de ingesta
                      </p>
                      <p className="mt-1 text-[10px] font-medium text-slate-400">
                        {vueloSeleccionado
                          ? `${vueloSeleccionado.totalArchivos} imágenes`
                          : 'Selecciona un lote cargado'}
                      </p>
                    </div>
                    <select
                      value={idVuelo}
                      onChange={(event) => cambiarVuelo(event.target.value)}
                      disabled={cargando || vuelos.length === 0}
                      className="min-w-[280px] border border-slate-200 bg-white px-3 py-2 text-[11px] font-bold text-[#003B5C] outline-none transition-colors focus:border-[#0F766E] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {vuelos.length === 0 && (
                        <option value="">Sin lotes con imágenes</option>
                      )}
                      {vuelos.map((vuelo) => (
                        <option key={vuelo.idVuelo} value={vuelo.idVuelo}>
                          {vuelo.codigoVuelo} · {vuelo.sectorCodigo}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {modo === 'imagenes' && (
                  <div className="border border-sky-200 bg-sky-50 px-4 py-3 text-[10px] font-medium leading-relaxed text-sky-800">
                    Se mostrarán todas las fotografías almacenadas en el sistema,
                    combinando todos los lotes. Actualmente hay {fotos.length}{' '}
                    imágenes en {lotesConFotos} lotes.
                  </div>
                )}

                {modo === 'zona' && (
                  <div className="flex flex-col items-center justify-center gap-3 border border-dashed border-slate-300 bg-slate-50 px-4 py-10 text-center">
                    <MapPin className="h-7 w-7 text-slate-400" />
                    <p className="text-sm font-black text-slate-600">
                      Comparación por zona
                    </p>
                    <p className="max-w-md text-[11px] font-medium text-slate-500">
                      Estará disponible cuando las fotografías tengan coordenadas
                      geográficas y podamos filtrarlas con PostGIS.
                    </p>
                  </div>
                )}

                {errorCarga && (
                  <div
                    role="alert"
                    className="border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
                  >
                    {errorCarga}
                  </div>
                )}
              </div>

              <footer className="flex justify-end border-t border-slate-200 px-4 py-3 md:px-6">
                <ModuloButton
                  onClick={() => setPaso(2)}
                  disabled={!puedeContinuar}
                >
                  Continuar
                  <ArrowRight className="h-4 w-4" />
                </ModuloButton>
              </footer>
            </section>
          )}

          {paso === 2 && (
            <section className="border border-slate-200 bg-white shadow-sm">
              <header className="flex items-center gap-4 border-b border-slate-200 px-4 py-4 md:px-6">
                <span className="grid h-10 w-10 shrink-0 place-items-center bg-[#002855] text-sm font-black text-white">
                  02
                </span>
                <div>
                  <h2 className="text-xl font-black uppercase leading-none tracking-tighter text-[#002855] md:text-2xl">
                    Elige las imágenes A y B
                  </h2>
                  <p className="mt-1 text-[10px] font-medium text-slate-500">
                    Usa los botones de cada fila para asignar una imagen a cada lado.
                  </p>
                </div>
              </header>

              <div className="p-4 md:p-6">
                {modo === 'imagenes' && (
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border border-sky-200 bg-sky-50 px-3 py-2.5">
                    <span className="flex items-center gap-2 text-[9px] font-black uppercase tracking-[0.16em] text-sky-800">
                      <Images className="h-3.5 w-3.5" />
                      Todas las imágenes del sistema
                    </span>
                    <span className="text-[9px] font-bold uppercase tracking-[0.12em] text-sky-700/70">
                      {fotos.length} imágenes · {lotesConFotos} lotes
                    </span>
                  </div>
                )}

                <div className="mb-4 grid gap-2 sm:grid-cols-2">
                  <ResumenSeleccion
                    slot="A"
                    foto={fotoA}
                    onClear={() => setFotoA(null)}
                  />
                  <ResumenSeleccion
                    slot="B"
                    foto={fotoB}
                    onClear={() => setFotoB(null)}
                  />
                </div>

                {errorFechas && (
                  <div
                    role="alert"
                    className="mb-4 border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800"
                  >
                    {errorFechas}
                  </div>
                )}

                {advertenciaMetadatos && (
                  <div
                    role="status"
                    className="mb-4 border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900"
                  >
                    {advertenciaMetadatos}
                  </div>
                )}

                {cargando ? (
                  <div className="flex min-h-[140px] items-center justify-center gap-3 text-slate-500">
                    <Loader2 className="h-5 w-5 animate-spin text-[#0F766E]" />
                    <span className="text-[10px] font-black uppercase tracking-[0.16em]">
                      Cargando fotografías…
                    </span>
                  </div>
                ) : sinDatos ? (
                  <div className="flex min-h-[140px] flex-col items-center justify-center gap-3 border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
                    <Images className="h-7 w-7 text-slate-400" />
                    <p className="text-sm font-semibold text-slate-600">
                      Todavía no hay fotografías cargadas.
                    </p>
                    <ModuloButton
                      variant="secondary"
                      onClick={() => navigate('/ingesta')}
                    >
                      <FilePlus2 className="h-4 w-4" />
                      Ir a ingesta
                    </ModuloButton>
                  </div>
                ) : fotosFiltradas.length === 0 ? (
                  <div className="flex min-h-[140px] flex-col items-center justify-center gap-3 border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
                    <Layers className="h-7 w-7 text-slate-400" />
                    <p className="text-sm font-semibold text-slate-600">
                      Este lote no tiene fotografías disponibles.
                    </p>
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100 border border-slate-200 bg-white">
                    {fotosFiltradas.map((foto, index) => {
                      const esA = fotoA?.idFoto === foto.idFoto;
                      const esB = fotoB?.idFoto === foto.idFoto;

                      return (
                        <li
                          key={foto.idFoto}
                          className={cn(
                            'flex flex-wrap items-center gap-3 px-3 py-3 transition-colors sm:flex-nowrap',
                            esA
                              ? 'bg-blue-50/80'
                              : esB
                                ? 'bg-amber-50/70'
                                : 'hover:bg-slate-50',
                          )}
                        >
                          <span className="w-5 shrink-0 text-center font-mono text-[9px] font-bold text-slate-400">
                            {String(index + 1).padStart(2, '0')}
                          </span>

                          <div className="relative shrink-0 overflow-hidden border border-slate-200 bg-slate-100">
                            <img
                              src={foto.url}
                              alt={foto.nombreArchivo}
                              className="h-14 w-20 object-cover"
                            />
                            {esA && (
                              <span className="absolute left-0 top-0 bg-blue-600 px-1.5 py-0.5 text-[8px] font-black text-white shadow">
                                A
                              </span>
                            )}
                            {esB && (
                              <span className="absolute right-0 top-0 bg-[#ffd700] px-1.5 py-0.5 text-[8px] font-black text-[#001a35] shadow">
                                B
                              </span>
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <p
                              className="truncate text-[11px] font-black uppercase tracking-wide text-[#003B5C]"
                              title={foto.nombreArchivo}
                            >
                              {foto.nombreArchivo}
                            </p>
                            <p className="mt-1 truncate text-[9px] font-medium text-slate-400">
                              {foto.codigoVuelo} · {formatearBytes(foto.tamanoBytes)} ·{' '}
                              {formatearDimensiones(foto)}
                              {foto.esImagenDron &&
                                foto.altitudRelativa !== null &&
                                foto.altitudRelativa !== undefined &&
                                ` · ${foto.altitudRelativa.toFixed(1)} m`}
                              {foto.esImagenDron &&
                                foto.gimbalPitch !== null &&
                                foto.gimbalPitch !== undefined &&
                                ` · pitch ${foto.gimbalPitch.toFixed(1)}°`}
                              {foto.esImagenDron && foto.rtkEstado && ` · ${foto.rtkEstado}`}
                            </p>
                            {!foto.esImagenDron && (
                              <span className="mt-1 inline-block bg-amber-100 px-1.5 py-0.5 text-[7px] font-black uppercase tracking-wider text-amber-800">
                                Sin metadatos de dron
                              </span>
                            )}
                          </div>

                          <div className="ml-auto flex shrink-0 items-center gap-1.5">
                            <SelectorFotoBoton
                              active={esA}
                              label="A"
                              tone="A"
                              onClick={() => seleccionarFoto('A', foto)}
                            />
                            <SelectorFotoBoton
                              active={esB}
                              label="B"
                              tone="B"
                              onClick={() => seleccionarFoto('B', foto)}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              <footer className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 md:px-6">
                <ModuloButton variant="secondary" onClick={() => setPaso(1)}>
                  <ArrowLeft className="h-4 w-4" />
                  Volver
                </ModuloButton>
                <ModuloButton
                  onClick={() => setPaso(3)}
                  disabled={!puedeAplicar}
                >
                  Aplicar comparación
                  <ArrowRight className="h-4 w-4" />
                </ModuloButton>
              </footer>
            </section>
          )}

          {paso === 3 && (
            <section className="border border-slate-200 bg-white shadow-sm">
              <div className="space-y-5 p-4 md:p-6">
                <div className="grid gap-2 sm:grid-cols-2">
                  <ResumenSeleccion
                    slot="A"
                    foto={fotoA}
                    onClear={() => {
                      setFotoA(null);
                      setPaso(2);
                    }}
                  />
                  <ResumenSeleccion
                    slot="B"
                    foto={fotoB}
                    onClear={() => {
                      setFotoB(null);
                      setPaso(2);
                    }}
                  />
                </div>

                {advertenciaMetadatos && (
                  <div
                    role="status"
                    className="border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900"
                  >
                    {advertenciaMetadatos}
                  </div>
                )}

                {esYolo ? (
                  <>
                    {procesandoYolo && (
                      <div className="flex items-center gap-3 border border-sky-200 bg-sky-50 px-4 py-3 text-sky-800">
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        <p className="text-[10px] font-black uppercase tracking-[0.16em]">
                          Analizando imágenes con YOLOE y detectando cambios…
                        </p>
                      </div>
                    )}

                    {errorYolo && (
                      <div
                        role="alert"
                        className="border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
                      >
                        {errorYolo}
                      </div>
                    )}

                    {resultadoYolo && fotoA && fotoB && (
                      <motion.div
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35, ease: 'easeOut' }}
                      >
                        <YoloResultado
                          resultado={resultadoYolo}
                          urlA={fotoA.url}
                          urlB={fotoB.url}
                          onCambiosChange={setCambiosYolo}
                        />
                      </motion.div>
                    )}
                  </>
                ) : (
                  <>
                    {procesando && (
                      <div className="flex items-center gap-3 border border-sky-200 bg-sky-50 px-4 py-3 text-sky-800">
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        <p className="text-[10px] font-black uppercase tracking-[0.16em]">
                          Procesando imágenes y detectando cambios…
                        </p>
                      </div>
                    )}

                    {errorProceso && (
                      <div
                        role="alert"
                        className="border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
                      >
                        {errorProceso}
                      </div>
                    )}

                    {comparacion && (
                      <motion.div
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.35, ease: 'easeOut' }}
                        className="space-y-3"
                      >
                        <div className="border border-white/10 bg-[#001a35] p-2 shadow-2xl md:p-3">
                          <Cortina
                            key={`${comparacion.captureA.id}-${comparacion.captureB.id}`}
                            captureA={comparacion.captureA}
                            captureB={comparacion.captureB}
                          />
                        </div>
                      </motion.div>
                    )}
                  </>
                )}
              </div>

              <footer className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 md:px-6">
                <ModuloButton variant="secondary" onClick={() => setPaso(2)}>
                  <ArrowLeft className="h-4 w-4" />
                  Volver a selección
                </ModuloButton>
                <ModuloButton
                  onClick={abrirInformeActual}
                  disabled={esYolo ? !resultadoYolo : !comparacion}
                >
                  <FilePlus2 className="h-4 w-4" />
                  Crear informe
                </ModuloButton>
              </footer>
            </section>
          )}
        </div>
      </div>

      {comparacion && !esYolo && (
        <ImpresionComparacion
          sectorName={sector?.nombre ?? vueloSeleccionado?.sectorCodigo ?? 'Sector EPA'}
          captureA={comparacion.captureA}
          captureB={comparacion.captureB}
        />
      )}
    </>
  );
};

const OpcionAlgoritmo = ({
  active,
  label,
  description,
  value,
  onChange,
}: {
  active: boolean;
  label: string;
  description: string;
  value: MetodoComparacion;
  onChange: (value: MetodoComparacion) => void;
}) => (
  <label
    className={cn(
      'flex cursor-pointer items-start gap-2.5 border p-3 transition-colors',
      active
        ? 'border-[#003B5C] bg-[#003B5C] text-white'
        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300',
    )}
  >
    <input
      type="radio"
      name="algoritmo-comparacion"
      value={value}
      checked={active}
      onChange={() => onChange(value)}
      className="sr-only"
    />
    <span
      className={cn(
        'mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border',
        active ? 'border-white bg-white' : 'border-slate-300 bg-white',
      )}
    >
      {active && <span className="h-2 w-2 rounded-full bg-[#003B5C]" />}
    </span>
    <span className="min-w-0">
      <span className="block text-[10px] font-black uppercase tracking-[0.14em]">
        {label}
      </span>
      <span
        className={cn(
          'mt-1 block text-[9px] font-medium leading-relaxed',
          active ? 'text-white/65' : 'text-slate-400',
        )}
      >
        {description}
      </span>
    </span>
  </label>
);

const ModoBoton = ({
  active,
  icon: Icon,
  label,
  hint,
  onClick,
}: {
  active: boolean;
  icon: typeof Layers;
  label: string;
  hint?: string;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    className={cn(
      'flex items-center justify-between gap-3 border px-4 py-3 text-left transition-colors',
      active
        ? 'border-[#003B5C] bg-[#003B5C] text-white'
        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50',
    )}
  >
    <span className="flex items-center gap-2.5">
      <Icon className="h-4 w-4" />
      <span className="text-[10px] font-black uppercase tracking-[0.16em]">
        {label}
      </span>
    </span>
    {hint && (
      <span
        className={cn(
          'border px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider',
          active
            ? 'border-white/20 text-white/70'
            : 'border-slate-200 text-slate-400',
        )}
      >
        {hint}
      </span>
    )}
  </button>
);

const SelectorFotoBoton = ({
  active,
  label,
  tone,
  onClick,
}: {
  active: boolean;
  label: string;
  tone: 'A' | 'B';
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={active}
    className={cn(
      'border px-2 py-1.5 text-[9px] font-black uppercase tracking-[0.14em] transition-colors',
      active
        ? tone === 'A'
          ? 'border-blue-600 bg-blue-600 text-white'
          : 'border-amber-400 bg-[#ffd700] text-[#001a35]'
        : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300',
    )}
  >
    {active ? `Quitar ${label}` : `Usar ${label}`}
  </button>
);

const ResumenSeleccion = ({
  slot,
  foto,
  onClear,
}: {
  slot: 'A' | 'B';
  foto: FotografiaGaleria | null;
  onClear: () => void;
}) => (
  <div
    className={cn(
      'flex items-center gap-3 border px-3 py-2',
      foto
        ? slot === 'A'
          ? 'border-blue-200 bg-blue-50/60'
          : 'border-amber-200 bg-amber-50/60'
        : 'border-slate-200 bg-slate-50',
    )}
  >
    <span
      className={cn(
        'grid h-7 w-7 shrink-0 place-items-center text-[10px] font-black',
        slot === 'A'
          ? 'bg-blue-600 text-white'
          : 'bg-[#ffd700] text-[#001a35]',
      )}
    >
      {slot}
    </span>

    {foto ? (
      <img
        src={foto.url}
        alt={`Imagen ${slot}`}
        className="h-10 w-14 shrink-0 border border-slate-200 object-cover"
      />
    ) : (
      <span className="grid h-10 w-14 shrink-0 place-items-center border border-slate-200 bg-white text-slate-300">
        <Images className="h-4 w-4" />
      </span>
    )}

    <div className="min-w-0 flex-1">
      <p className="truncate text-[10px] font-black uppercase tracking-wide text-[#003B5C]">
        {foto?.nombreArchivo ?? `Sin imagen ${slot}`}
      </p>
      <p className="mt-0.5 truncate text-[9px] font-medium text-slate-400">
        {foto ? `${foto.codigoVuelo} · ${formatearBytes(foto.tamanoBytes)}` : 'Pendiente de seleccionar'}
      </p>
      {foto && !foto.esImagenDron && (
        <span className="mt-1 inline-block bg-amber-100 px-1.5 py-0.5 text-[7px] font-black uppercase tracking-wider text-amber-800">
          Sin metadatos de dron
        </span>
      )}
    </div>

    {foto && (
      <button
        type="button"
        onClick={onClear}
        aria-label={`Quitar imagen ${slot}`}
        className="grid h-6 w-6 shrink-0 place-items-center text-slate-400 transition-colors hover:text-red-600"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    )}
  </div>
);
