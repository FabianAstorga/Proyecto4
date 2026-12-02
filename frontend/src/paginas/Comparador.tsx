import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Columns2,
  FilePlus2,
  Images,
  Layers,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { ModuloButton } from '@/components/ModuloButton';
import { ModuloHeader } from '@/components/ModuloHeader';
import {
  ModalCrearInforme,
  type DatosInformeComparacion,
} from '@/components/ModalCrearInforme';
import { YoloResultado, type CambioRect } from '@/components/YoloResultado';
import { ImpresionComparacion } from '@/components/Comparador';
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
import type { InformeDetalle } from '@/services/reports.service';
import {
  compararConYolo,
  type ComparacionYolo,
} from '@/services/yolo.service';
import type { Capture, SectorId } from '@/types';
import { cn } from '@/utils/format';

type ComparadorModo = 'lote' | 'imagenes';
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
    src: foto.urlPreview ?? foto.url ?? '',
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
    queryModo === 'imagenes' ? 'imagenes' : 'lote';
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
  const [vistaClasica, setVistaClasica] = useState<'A' | 'B'>('B');
  const [procesando, setProcesando] = useState(false);
  const [errorProceso, setErrorProceso] = useState<string | null>(null);
  const [datosInforme, setDatosInforme] =
    useState<DatosInformeComparacion | null>(null);
  const [mostrandoInforme, setMostrandoInforme] = useState(false);
  const [sidePanel, setSidePanel] = useState<HTMLElement | null>(null);
  const [esEscritorio, setEsEscritorio] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(min-width: 1024px)').matches,
  );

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
    if (queryModo !== 'lote' && queryModo !== 'imagenes') {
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
    const hayResultado = esYolo ? Boolean(resultadoYolo) : Boolean(urlProcesada);
    document.body.classList.toggle(
      'comparador-resultado',
      paso === 3 && !mostrandoInforme && hayResultado,
    );
    document.body.classList.toggle(
      'comparador-informe',
      paso === 3 && mostrandoInforme,
    );
    return () => {
      document.body.classList.remove('comparador-resultado');
      document.body.classList.remove('comparador-informe');
    };
  }, [paso, mostrandoInforme, esYolo, resultadoYolo, urlProcesada]);

  useEffect(() => {
    setSidePanel(document.getElementById('modulo-side-panel'));
    const media = window.matchMedia('(min-width: 1024px)');
    const actualizar = () => setEsEscritorio(media.matches);
    actualizar();
    media.addEventListener('change', actualizar);
    return () => media.removeEventListener('change', actualizar);
  }, []);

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
    setCambiosYolo([]);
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
    if (next === 'lote') {
      const fotoReferencia = fotoA ?? fotoB;
      if (fotoReferencia && fotoReferencia.idVuelo > 0) {
        setIdVuelo(String(fotoReferencia.idVuelo));
      }
    }
  };

  const cambiarVuelo = (value: string) => {
    setIdVuelo(value);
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
    setDatosInforme(datos);
    setMostrandoInforme(true);
  };

  const cerrarInforme = () => {
    setMostrandoInforme(false);
    setDatosInforme(null);
  };

  const alCrearInforme = async (informe: InformeDetalle) => {
    const borrador = ingestaDraftService.obtener();

    if (borrador) {
      try {
        await ingestaService.crearVuelo(
          borrador.idSector,
          borrador.fotos.map((foto) => foto.file),
        );
        ingestaDraftService.limpiar();
      } catch {
        // El informe ya fue creado; el lote local puede volver a cargarse.
      }
    }

    reporteDraftService.limpiar();
    navigate('/reportes', {
      state: { abrirInforme: informe.idInforme },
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
      titulo: `Informe de comparación - ${sectorCodigoComparacion || 'Sector EPA'}`,
      tipo: 'Comparación visual',
      metodoNombre: metodoLabel,
      fotoAId: fotoA.idFoto,
      fotoBId: fotoB.idFoto,
      previewA: fotoA.urlPreview ?? fotoA.url ?? '',
      previewB: urlProcesada ?? fotoB.urlPreview ?? fotoB.url ?? '',
      hallazgos: [],
      resumen,
      comparacion: {
        modulo: 'comparador',
        algoritmo: metodo,
        metodoNombre: metodoLabel,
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

  const abrirInformeYolo = (cambiosActuales: CambioRect[] = cambiosYolo) => {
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
      titulo: `Informe de detección YOLOE - ${sectorCodigoComparacion || 'Sector EPA'}`,
      tipo: 'Detección YOLOE',
      metodoNombre: 'YOLOE',
      fotoAId: fotoA.idFoto,
      fotoBId: fotoB.idFoto,
      previewA: fotoA.urlPreview ?? fotoA.url ?? '',
      previewB: fotoB.urlPreview ?? fotoB.url ?? '',
      hallazgos: cambiosActuales.map((cambio) => ({
        etiqueta: cambio.etiqueta,
        confirmado: cambio.confirmado,
      })),
      resumen,
      comparacion: {
        modulo: 'yolo',
        metodoNombre: 'YOLOE',
        prompt: resultadoYolo.prompt,
        automatico: modoAutomaticoYolo,
        imagenA: fotoA.nombreArchivo,
        imagenB: fotoB.nombreArchivo,
        fechaA,
        fechaB,
        circulos: resultadoYolo.circulos.length,
        resumen,
        cambios: cambiosActuales,
        confirmados: cambiosActuales.filter((cambio) => cambio.confirmado).length,
        sector: sectorCodigoComparacion,
      },
    });
  };

  const abrirInformeActual = (cambiosActuales?: CambioRect[]) => {
    if (esYolo) {
      abrirInformeYolo(cambiosActuales);
    } else {
      abrirInformeComparacion();
    }
  };

  const puedeAplicar =
    Boolean(fotoA && fotoB) &&
    !errorFechas &&
    (metodo !== 'yolo' || Boolean(promptFinal));

  const sinDatos = !cargando && fotos.length === 0;
  const metodoLabel =
    METODOS.find((opcion) => opcion.value === metodo)?.label ?? metodo;

  const panelMetadatos = comparacion ? (
    <aside className="flex h-full flex-col overflow-x-hidden bg-[#002855] text-white shadow-2xl">
      <header className="border-b border-white/10 bg-[#001a35] px-4 py-3">
        <p className="text-[8px] font-black uppercase tracking-[0.18em] text-[#7DD3FC]">
          Comparación clásica
        </p>
        <p className="mt-1 text-sm font-black uppercase tracking-tight">
          {metodoLabel}
        </p>
      </header>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overflow-x-hidden p-3">
        {[fotoA, fotoB].map((foto, index) =>
          foto ? (
            <article
              key={`${foto.idFoto}-${index}`}
              className="overflow-hidden rounded-xl bg-white text-slate-700 shadow-lg"
            >
              <div className="flex items-center gap-3 border-b border-slate-100 p-2.5">
                <img
                  src={foto.urlMiniatura ?? foto.url ?? ''}
                  alt={foto.nombreArchivo}
                  className="h-12 w-16 rounded-lg object-cover"
                />
                <div className="min-w-0">
                  <p className="text-[8px] font-black uppercase tracking-wider text-[#0F766E]">
                    Imagen {index === 0 ? 'A' : 'B'}
                  </p>
                  <p className="truncate text-[10px] font-black uppercase text-[#003B5C]">
                    {foto.nombreArchivo}
                  </p>
                </div>
              </div>
              <dl className="space-y-1.5 p-3 text-[9px]">
                <FilaMetadato etiqueta="Lote" valor={foto.codigoVuelo} />
                <FilaMetadato etiqueta="Sector" valor={foto.sectorCodigo} />
                <FilaMetadato
                  etiqueta="Fecha"
                  valor={new Date(foto.fechaCaptura).toLocaleString('es-CL')}
                />
                <FilaMetadato
                  etiqueta="Dimensiones"
                  valor={formatearDimensiones(foto)}
                />
                <FilaMetadato
                  etiqueta="Tamaño"
                  valor={formatearBytes(foto.tamanoBytes)}
                />
                {foto.esImagenDron ? (
                  <>
                    <FilaMetadato
                      etiqueta="Cámara"
                      valor={foto.modeloCamara ?? 'Sin dato'}
                    />
                    <FilaMetadato
                      etiqueta="GPS"
                      valor={
                        foto.latitud != null && foto.longitud != null
                          ? `${foto.latitud.toFixed(6)}, ${foto.longitud.toFixed(6)}`
                          : 'Sin dato'
                      }
                    />
                    <FilaMetadato
                      etiqueta="Altitud"
                      valor={
                        foto.altitudRelativa != null
                          ? `${foto.altitudRelativa.toFixed(1)} m`
                          : 'Sin dato'
                      }
                    />
                    <FilaMetadato
                      etiqueta="RTK"
                      valor={
                        foto.rtkEstado ??
                        (foto.rtkStdLat != null
                          ? `±${foto.rtkStdLat.toFixed(2)} m`
                          : 'Sin dato')
                      }
                    />
                    <FilaMetadato
                      etiqueta="GSD"
                      valor={
                        foto.gsdCmPx != null
                          ? `${foto.gsdCmPx.toFixed(2)} cm/px`
                          : 'Sin dato'
                      }
                    />
                  </>
                ) : (
                  <p className="rounded-lg bg-amber-50 px-2 py-1.5 text-[8px] font-bold text-amber-700">
                    Sin metadatos de dron
                  </p>
                )}
              </dl>
            </article>
          ) : null,
        )}
      </div>

      <div className="border-t border-white/10 p-3">
        <button
          type="button"
          onClick={() => abrirInformeActual()}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white bg-white px-3 py-2.5 text-[9px] font-black uppercase tracking-wider text-[#002855] transition-colors hover:bg-slate-100"
        >
          <FilePlus2 className="h-4 w-4" />
          Crear informe
        </button>
      </div>
    </aside>
  ) : null;

  return (
    <>
      <div
        className={
          paso === 3
            ? mostrandoInforme
              ? 'min-h-full bg-transparent'
              : 'comparador-panel-resultado bg-transparent'
            : 'page-fill flex flex-col bg-white/95'
        }
      >
        {paso !== 3 && (
          <ModuloHeader
            icon={Columns2}
            title={
              <>
                Comparador <span className="text-[#7DD3FC]">visual</span>
              </>
            }
            subtitle="Elige el método de comparación para las imágenes del vuelo."
          />
        )}

        <div
          className={
            paso === 3
              ? cn(
                  'h-full p-0',
                  !mostrandoInforme && 'flex items-center justify-center',
                )
              : 'flex flex-1 flex-col p-4 md:p-6'
          }
        >
          {paso === 1 && (
            <section className="flex flex-1 flex-col border border-slate-200 bg-white shadow-sm">
              <header className="border-b border-slate-200 px-4 py-5 md:px-6">
                <h2 className="text-xl font-black uppercase leading-none tracking-tighter text-[#002855] md:text-2xl">
                  Selecciona el Método
                </h2>
                <p className="mt-2 text-[10px] font-medium text-slate-500">
                  Elige cómo comparar las imágenes del vuelo.
                </p>
              </header>

              <div className="flex flex-1 flex-col space-y-5 p-4 md:p-6">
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
                            Se aplicarán sobre las imágenes A y B elegidas.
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
                  disabled={metodo === 'yolo' && !promptFinal}
                >
                  Continuar
                  <ArrowRight className="h-4 w-4" />
                </ModuloButton>
              </footer>
            </section>
          )}

          {paso === 2 && (
            <section className="flex flex-1 flex-col border border-slate-200 bg-white shadow-sm">
              <header className="border-b border-slate-200 px-4 py-5 md:px-6">
                <h2 className="text-xl font-black uppercase leading-none tracking-tighter text-[#002855] md:text-2xl">
                  Elige las imágenes A y B
                </h2>
                <p className="mt-2 text-[10px] font-medium text-slate-500">
                  Usa los botones de cada fila para asignar una imagen a cada lado.
                </p>
              </header>

              <div className="flex flex-1 flex-col p-4 md:p-6">
                <div className="mb-4 flex flex-wrap items-center gap-2">
                  <span className="mr-1 text-[9px] font-black uppercase tracking-[0.16em] text-slate-400">
                    Organizar
                  </span>
                  <button
                    type="button"
                    onClick={() => cambiarModo('lote')}
                    className={`rounded-full border px-3 py-1.5 text-[8px] font-black uppercase tracking-wider transition-colors ${
                      modo === 'lote'
                        ? 'border-[#003B5C] bg-[#003B5C] text-white'
                        : 'border-slate-200 bg-white text-slate-500 hover:border-[#0F766E]/40 hover:text-[#0F766E]'
                    }`}
                  >
                    Por lote
                  </button>
                  <button
                    type="button"
                    onClick={() => cambiarModo('imagenes')}
                    className={`rounded-full border px-3 py-1.5 text-[8px] font-black uppercase tracking-wider transition-colors ${
                      modo === 'imagenes'
                        ? 'border-[#003B5C] bg-[#003B5C] text-white'
                        : 'border-slate-200 bg-white text-slate-500 hover:border-[#0F766E]/40 hover:text-[#0F766E]'
                    }`}
                  >
                    Todas las imágenes
                  </button>
                </div>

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

                {modo === 'lote' && (
                  <div className="mb-4 flex flex-col gap-3 border border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-[9px] font-black uppercase tracking-[0.18em] text-slate-500">
                        Lote visible
                      </p>
                      <p className="mt-1 text-[10px] font-medium text-slate-400">
                        Cambia de lote sin perder las imágenes A y B ya elegidas.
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
                              src={foto.urlMiniatura ?? foto.url ?? ''}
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

          {paso === 3 &&
            (mostrandoInforme && datosInforme ? (
              <div className="min-h-full w-full">
                <ModalCrearInforme
                  datos={datosInforme}
                  onClose={cerrarInforme}
                  onCreado={alCrearInforme}
                  inline
                />
              </div>
            ) : esYolo ? (
              <div className="mx-auto h-full w-full max-w-[1600px]">
                {procesandoYolo && !resultadoYolo && (
                  <div className="flex h-full min-h-[420px] flex-col items-center justify-center gap-4 border border-slate-200 bg-white shadow-sm">
                    <RefreshCw className="h-6 w-6 animate-spin text-[#0F766E]" />
                    <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-500">
                      Procesando imágenes con YOLOE…
                    </p>
                  </div>
                )}

                {errorYolo && (
                  <div className="border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                    {errorYolo}
                  </div>
                )}

                {resultadoYolo && fotoA && fotoB && (
                  <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, ease: 'easeOut' }}
                    className="h-full"
                  >
                    <YoloResultado
                      resultado={resultadoYolo}
                      urlA={fotoA.urlPreview ?? fotoA.url ?? ''}
                      urlB={fotoB.urlPreview ?? fotoB.url ?? ''}
                      cambiosIniciales={cambiosYolo}
                      onGenerarInforme={abrirInformeActual}
                      onCambiosChange={setCambiosYolo}
                    />
                  </motion.div>
                )}
              </div>
            ) : (
              <div className="mx-auto h-full w-full max-w-[1600px]">
                {procesando && (
                  <div className="flex h-full min-h-[420px] flex-col items-center justify-center gap-4 border border-slate-200 bg-white shadow-sm">
                    <RefreshCw className="h-6 w-6 animate-spin text-[#0F766E]" />
                    <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-500">
                      Procesando imágenes…
                    </p>
                  </div>
                )}

                {errorProceso && (
                  <div className="border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                    {errorProceso}
                  </div>
                )}

                {comparacion && (
                  <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, ease: 'easeOut' }}
                    className="relative h-full"
                  >
                    <div className="relative h-full min-h-[520px] overflow-hidden border border-white/10 bg-[#001a35] shadow-2xl">
                      <img
                        src={
                          vistaClasica === 'A'
                            ? comparacion.captureA.src
                            : comparacion.captureB.src
                        }
                        alt={`Imagen ${vistaClasica}`}
                        className="absolute inset-0 h-full w-full object-fill"
                      />
                      <span className="pointer-events-none absolute left-3 top-3 z-20 border border-white/15 bg-black/25 px-2 py-1.5 text-[8px] font-black uppercase tracking-[0.16em] text-white/75 backdrop-blur-sm">
                        Imagen {vistaClasica}
                      </span>
                      <div className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 gap-2">
                        <button
                          type="button"
                          onClick={() => setVistaClasica('A')}
                          aria-label="Ver imagen A"
                          className="inline-flex h-10 items-center gap-1 rounded-full border border-sky-300 bg-sky-600 px-4 text-[9px] font-black uppercase tracking-wider text-white shadow-lg transition-colors hover:bg-sky-500"
                        >
                          <ChevronLeft className="h-4 w-4" />
                          A
                        </button>
                        <button
                          type="button"
                          onClick={() => setVistaClasica('B')}
                          aria-label="Ver imagen B"
                          className="inline-flex h-10 items-center gap-1 rounded-full border border-sky-300 bg-sky-600 px-4 text-[9px] font-black uppercase tracking-wider text-white shadow-lg transition-colors hover:bg-sky-500"
                        >
                          B
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}

                {comparacion &&
                  (esEscritorio && sidePanel
                    ? createPortal(panelMetadatos, sidePanel)
                    : <div className="mt-4">{panelMetadatos}</div>)}
              </div>
            ))}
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

const FilaMetadato = ({
  etiqueta,
  valor,
}: {
  etiqueta: string;
  valor: string;
}) => (
  <div className="flex items-start justify-between gap-3">
    <dt className="shrink-0 text-[8px] font-black uppercase tracking-wider text-slate-400">
      {etiqueta}
    </dt>
    <dd className="min-w-0 break-words text-right text-[9px] font-semibold text-slate-600">
      {valor}
    </dd>
  </div>
);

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
        src={foto.urlMiniatura ?? foto.url ?? ''}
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
