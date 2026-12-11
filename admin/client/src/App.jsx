import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './lib/auth';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import { Spinner } from './components/ui';

// Kamdan-kam ochiladigan sahifalar alohida bo'lakka ajratiladi
const Products = lazy(() => import('./pages/Products'));
const Orders = lazy(() => import('./pages/Orders'));
const Reserved = lazy(() => import('./pages/Reserved'));
const Zalog = lazy(() => import('./pages/Zalog'));
const ZalogHistory = lazy(() => import('./pages/ZalogHistory'));
const Submissions = lazy(() => import('./pages/Submissions'));
const Clients = lazy(() => import('./pages/Clients'));
const Partners = lazy(() => import('./pages/Partners'));
const Hisob = lazy(() => import('./pages/Hisob'));
const Statistics = lazy(() => import('./pages/Statistics'));
const Categories = lazy(() => import('./pages/Categories'));
const Admins = lazy(() => import('./pages/Admins'));
const Managers = lazy(() => import('./pages/Managers'));
const Telegram = lazy(() => import('./pages/Telegram'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const Logs = lazy(() => import('./pages/Logs'));

// Hamkor kabineti butunlay alohida bo'lak — xodimlar uni yuklab olmaydi ham
const PartnerApp = lazy(() => import('./partner/PartnerApp'));

const FullScreenLoader = () => (
  <div className="grid h-dvh place-items-center">
    <div className="flex flex-col items-center gap-3">
      <Spinner className="h-7 w-7 text-brand-500" />
      <p className="text-sm muted">Yuklanmoqda...</p>
    </div>
  </div>
);

/** Kompaniyaning umumiy ma'lumotlari — faqat SuperAdmin */
function SuperOnly({ children }) {
  const { isSuper } = useAuth();
  return isSuper ? children : <Navigate to="/" replace />;
}

/** Kundalik boshqaruv — SuperAdmin va Admin */
function ManageOnly({ children }) {
  const { canManage } = useAuth();
  return canManage ? children : <Navigate to="/" replace />;
}

export default function App() {
  const { kind, loading } = useAuth();

  // Sessiya tekshirilguncha login ekranini ko'rsatmaymiz — aks holda
  // sahifa yangilanganda bir zumga login oynasi "chaqnab" ketadi
  if (loading) return <FullScreenLoader />;
  if (!kind) return <Login />;

  // Hamkorda xodimlar panelining birorta marshruti ham mavjud emas
  if (kind === 'partner') {
    return (
      <Suspense fallback={<FullScreenLoader />}>
        <PartnerApp />
      </Suspense>
    );
  }

  return (
    <Suspense fallback={<FullScreenLoader />}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="products" element={<Products />} />
          <Route path="orders" element={<Orders />} />
          <Route path="reserved" element={<Reserved />} />
          <Route path="zalog" element={<Zalog />} />
          <Route path="zalog-history" element={<ZalogHistory />} />
          <Route path="clients" element={<Clients />} />
          {/* Katalog, hamkorlar va moliya — faqat SuperAdmin */}
          <Route path="partners" element={<ManageOnly><Partners /></ManageOnly>} />
          <Route path="hisob" element={<SuperOnly><Hisob /></SuperOnly>} />
          <Route path="statistics" element={<SuperOnly><Statistics /></SuperOnly>} />
          <Route path="categories" element={<ManageOnly><Categories /></ManageOnly>} />
          <Route path="managers" element={<ManageOnly><Managers /></ManageOnly>} />
          <Route path="telegram" element={<ManageOnly><Telegram /></ManageOnly>} />
          {/* Sozlamalar ikkalasiga ham ochiq — o'z parolini shu yerdan almashtiradi */}
          <Route path="settings" element={<SettingsPage />} />
          <Route path="submissions" element={<ManageOnly><Submissions /></ManageOnly>} />
          <Route path="admins" element={<ManageOnly><Admins /></ManageOnly>} />
          <Route path="logs" element={<SuperOnly><Logs /></SuperOnly>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
