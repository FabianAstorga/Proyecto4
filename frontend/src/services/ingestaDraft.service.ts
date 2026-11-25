export interface FotoBorrador {
  id: string;
  file: File;
  url: string;
}

export interface BorradorIngesta {
  id: string;
  idSector: number;
  sectorCodigo: string;
  fotos: FotoBorrador[];
  creadoEn: number;
}

let borrador: BorradorIngesta | null = null;

const revocarUrls = (actual: BorradorIngesta | null) => {
  actual?.fotos.forEach((foto) => URL.revokeObjectURL(foto.url));
};

export const ingestaDraftService = {
  obtener: () => borrador,
  guardar: (siguiente: BorradorIngesta) => {
    borrador = siguiente;
  },
  limpiar: () => {
    revocarUrls(borrador);
    borrador = null;
  },
};
