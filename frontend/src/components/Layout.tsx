import { useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, type Variants } from 'framer-motion';
import { ModuloShell } from './ModuloShell';
import { Navbar } from './Navbar';

const MODULE_ORDER = ['/inicio', '/ingesta', '/incidencias', '/administracion', '/comparador', '/comparaciones', '/reportes'];

const getDirection = (from: string, to: string) => {
  const fromIndex = MODULE_ORDER.indexOf(from);
  const toIndex = MODULE_ORDER.indexOf(to);

  if (fromIndex === -1 || toIndex === -1) return 1;
  return toIndex >= fromIndex ? 1 : -1;
};

const slideVariants: Variants = {
  enter: (direction: number) => ({
    x: direction > 0 ? '100%' : '-100%',
  }),
  center: { x: 0 },
  exit: (direction: number) => ({
    x: direction > 0 ? '-100%' : '100%',
  }),
};

export const Layout = () => {
  const location = useLocation();
  const previousPath = useRef(location.pathname);
  const direction = useRef(1);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    const onLogoutStart = () => setClosing(true);
    window.addEventListener('epa:logout-start', onLogoutStart);
    return () => window.removeEventListener('epa:logout-start', onLogoutStart);
  }, []);

  if (previousPath.current !== location.pathname) {
    direction.current = getDirection(previousPath.current, location.pathname);
    previousPath.current = location.pathname;
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <Navbar />
      <main className="min-h-screen">
        <ModuloShell
          closing={closing}
          cardClassName="layout-card max-w-6xl"
        >
          <div className="relative grid overflow-hidden">
            <AnimatePresence initial={false} custom={direction.current} mode="sync">
              <motion.div
                key={location.pathname}
                custom={direction.current}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.6, ease: [0.32, 0.72, 0, 1] }}
                className="relative col-start-1 row-start-1 min-h-full w-full will-change-transform"
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </div>
        </ModuloShell>
      </main>

    </div>
  );
};
