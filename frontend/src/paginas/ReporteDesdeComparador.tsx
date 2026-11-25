import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FilePlus2, FileText } from 'lucide-react';
import { ModuloHeader } from '@/components/ModuloHeader';
import {
  ModalCrearInforme,
  type DatosInformeComparacion,
} from '@/components/ModalCrearInforme';
import { ingestaService } from '@/services/ingesta.service';
import { ingestaDraftService } from '@/services/ingestaDraft.service';
import { reporteDraftService } from '@/services/reporteDraft.service';
import type { InformeDetalle } from '@/services/reports.service';
import { ui } from '@/utils/SwalService';

export const ReporteDesdeComparador = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [datos] = useState<DatosInformeComparacion | null>(() => {
    const desdeRuta = (
      location.state as { datosInforme?: DatosInformeComparacion } | null
    )?.datosInforme;

    return desdeRuta ?? reporteDraftService.obtener();
  });

  const cerrar = () => {
    reporteDraftService.limpiar();
    navigate('/comparador');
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
      } catch (excepcion) {
        ui.error(
          'El informe se guardó, pero no fue posible respaldar el lote local.',
          excepcion instanceof Error
            ? excepcion.message
            : 'Puedes volver a cargar las imágenes desde Ingesta.',
        );
      }
    }

    reporteDraftService.limpiar();
    navigate('/reportes', {
      state: { abrirInforme: informe.idInforme },
    });
  };

  return (
    <div className="min-h-full bg-slate-50">
      <ModuloHeader
        icon={FileText}
        eyebrow="Informe desde comparación"
        title="Crear informe"
        subtitle="Completa los datos del informe antes de guardarlo en el sistema."
      />

      {!datos ? (
        <div className="p-4 md:p-6">
          <div className="flex min-h-[260px] flex-col items-center justify-center gap-4 border border-slate-200 bg-white p-8 text-center shadow-sm">
            <FilePlus2 className="h-8 w-8 text-slate-300" />
            <div>
              <p className="text-sm font-black uppercase tracking-tight text-[#003B5C]">
                No hay una comparación preparada
              </p>
              <p className="mt-2 max-w-md text-xs font-medium text-slate-400">
                Crea una comparación primero y luego usa el botón Crear informe.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/comparador')}
              className="border border-[#003B5C] bg-[#003B5C] px-4 py-2 text-[9px] font-black uppercase tracking-wider text-white hover:bg-[#002B45]"
            >
              Volver al comparador
            </button>
          </div>
        </div>
      ) : (
        <div className="p-4 md:p-6">
          <div className="border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[9px] font-black uppercase tracking-[0.18em] text-[#003B5C]">
              Formulario de informe
            </p>
            <p className="mt-2 max-w-2xl text-xs font-medium leading-relaxed text-slate-500">
              El formulario se abrirá con los datos de la comparación. Puedes
              guardarlo o guardarlo y descargar el PDF.
            </p>
          </div>
        </div>
      )}

      {datos && (
        <ModalCrearInforme
          datos={datos}
          onClose={cerrar}
          onCreado={alCrearInforme}
        />
      )}
    </div>
  );
};
