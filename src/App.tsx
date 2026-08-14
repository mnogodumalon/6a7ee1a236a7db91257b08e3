import '@/lib/sentry';
import '@/lib/stale-bundle';
import { lazy, Suspense } from 'react';
import { HashRouter, Routes, Route } from 'react-router-dom';
import { ActionsProvider } from '@/context/ActionsContext';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ErrorBusProvider } from '@/components/ErrorBus';
import { Layout } from '@/components/Layout';
import DashboardOverview from '@/pages/DashboardOverview';
import AdminPage from '@/pages/AdminPage';
import PublicPagesAdmin from '@/pages/PublicPagesAdmin';
import UebungskatalogPage from '@/pages/UebungskatalogPage';
import UebungskatalogDetailPage from '@/pages/UebungskatalogDetailPage';
import TrainingstagbuchPage from '@/pages/TrainingstagbuchPage';
import TrainingstagbuchDetailPage from '@/pages/TrainingstagbuchDetailPage';
// <custom:imports>
const IntentSatzErfassenPage = lazy(() => import('@/pages/intents/SatzErfassenPage'));
// </custom:imports>

// Lazy: public pages live outside <Layout> and only load on /#/public/:slug —
// dashboard users never pay for them, anonymous visitors skip the dashboard.
const PublicPage = lazy(() => import('@/pages/public/PublicPage'));

export default function App() {
  return (
    <ErrorBoundary>
      <ErrorBusProvider>
        <HashRouter>
          <ActionsProvider>
            <Routes>
              <Route path="public/:slug" element={<Suspense fallback={null}><PublicPage /></Suspense>} />
              <Route element={<Layout />}>
                <Route index element={<DashboardOverview />} />
                <Route path="uebungskatalog" element={<UebungskatalogPage />} />
                <Route path="uebungskatalog/:id" element={<UebungskatalogDetailPage />} />
                <Route path="trainingstagbuch" element={<TrainingstagbuchPage />} />
                <Route path="trainingstagbuch/:id" element={<TrainingstagbuchDetailPage />} />
                <Route path="admin" element={<AdminPage />} />
                <Route path="verwaltung/oeffentliche-seiten" element={<PublicPagesAdmin />} />
                {/* <custom:routes> */}
                <Route path="intents/satz-erfassen" element={<Suspense fallback={null}><IntentSatzErfassenPage /></Suspense>} />
                {/* </custom:routes> */}
              </Route>
            </Routes>
          </ActionsProvider>
        </HashRouter>
      </ErrorBusProvider>
    </ErrorBoundary>
  );
}
