import type { DatosInformeComparacion } from '@/components/ModalCrearInforme';

const CLAVE = 'epa_informe_desde_comparador';

export const reporteDraftService = {
  guardar: (datos: DatosInformeComparacion) => {
    sessionStorage.setItem(CLAVE, JSON.stringify(datos));
  },
  obtener: (): DatosInformeComparacion | null => {
    const valor = sessionStorage.getItem(CLAVE);
    if (!valor) return null;

    try {
      return JSON.parse(valor) as DatosInformeComparacion;
    } catch {
      return null;
    }
  },
  limpiar: () => sessionStorage.removeItem(CLAVE),
};
