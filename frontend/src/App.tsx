import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { RutaProtegida } from '@/components/RutaProtegida';
import { Login } from '@/paginas/Login';
import { Inicio } from '@/paginas/Inicio';
import { Ingesta } from '@/paginas/Ingesta';
import { IngestaDetalle } from '@/paginas/IngestaDetalle';
import { Incidencias } from '@/paginas/Incidencias';
import { Comparador } from '@/paginas/Comparador';
import { Comparaciones } from '@/paginas/Comparaciones';
import { Reportes } from '@/paginas/Reportes';
import { ReporteDesdeComparador } from '@/paginas/ReporteDesdeComparador';
import { Administracion } from '@/paginas/Administracion';

const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
};

const App = () => (
  <>
    <ScrollToTop />
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<Login />} />
      <Route
        path="/yolo"
        element={
          <Navigate to="/comparador?modo=imagenes&metodo=yolo&paso=2" replace />
        }
      />

      <Route element={<RutaProtegida />}>
        <Route element={<Layout />}>
          <Route path="/inicio" element={<Inicio />} />
          <Route path="/ingesta" element={<Ingesta />} />
          <Route path="/ingesta/detalle/:idVuelo" element={<IngestaDetalle />} />
          <Route path="/incidencias" element={<Incidencias />} />
          <Route path="/comparador" element={<Comparador />} />
          <Route path="/comparaciones" element={<Comparaciones />} />
          <Route path="/reportes" element={<Reportes />} />
          <Route
            path="/reportes/nuevo"
            element={<ReporteDesdeComparador />}
          />
          <Route path="/administracion" element={<Administracion />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  </>
);

export default App;
