import { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { RutaProtegida } from '@/components/RutaProtegida';
import { Login } from '@/paginas/Login';
import { Inicio } from '@/paginas/Inicio';
import { Ingesta } from '@/paginas/Ingesta';
import { Lotes } from '@/paginas/Lotes';
import { Comparador } from '@/paginas/Comparador';
import { Reportes } from '@/paginas/Reportes';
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

      <Route element={<RutaProtegida />}>
        <Route element={<Layout />}>
          <Route path="/inicio" element={<Inicio />} />
          <Route path="/ingesta" element={<Ingesta />} />
          <Route path="/lotes" element={<Lotes />} />
          <Route path="/comparador" element={<Comparador />} />
          <Route path="/reportes" element={<Reportes />} />
          <Route path="/administracion" element={<Administracion />} />
        </Route>
      </Route>

      {/* Compatibilidad con enlaces antiguos. */}
      <Route path="/misiones" element={<Navigate to="/lotes" replace />} />
      <Route
        path="/misiones/comparar"
        element={<Navigate to="/comparador" replace />}
      />
      <Route
        path="/ingesta/detalle/:idVuelo"
        element={<Navigate to="/lotes" replace />}
      />
      <Route path="/comparaciones" element={<Navigate to="/comparador" replace />} />
      <Route path="/yolo" element={<Navigate to="/comparador" replace />} />
      <Route path="/incidencias" element={<Navigate to="/inicio" replace />} />
      <Route path="/reportes/nuevo" element={<Navigate to="/comparador" replace />} />

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  </>
);

export default App;
