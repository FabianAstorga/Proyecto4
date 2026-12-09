import { Plane } from 'lucide-react';
import { ModuloHeader } from '@/components/ModuloHeader';
import { MapaUltimaMision } from '@/components/MapaUltimaMision';

export const Inicio = () => (
  <div className="page-fill flex flex-col bg-white/95">
    <ModuloHeader icon={Plane} title="Ruta de vuelo" />
    <div className="flex flex-1">
      <MapaUltimaMision />
    </div>
  </div>
);
