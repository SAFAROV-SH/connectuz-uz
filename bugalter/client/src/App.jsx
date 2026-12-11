import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './lib/auth.jsx';
import { PeriodProvider } from './lib/period.jsx';
import { Loading, MetaProvider } from './components/UI.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Sso from './pages/Sso.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Orders from './pages/Orders.jsx';
import Couriers from './pages/Couriers.jsx';
import Delivery from './pages/Delivery.jsx';
import Partners from './pages/Partners.jsx';
import Staff from './pages/Staff.jsx';
import Expenses from './pages/Expenses.jsx';
import Stock from './pages/Stock.jsx';
import Accounts from './pages/Accounts.jsx';
import Departments from './pages/Departments.jsx';
import Reports from './pages/Reports.jsx';
import Issues from './pages/Issues.jsx';
import Settings from './pages/Settings.jsx';

function Protected({ children }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="grid min-h-screen place-items-center"><Loading /></div>;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  return <MetaProvider><PeriodProvider>{children}</PeriodProvider></MetaProvider>;
}

/** Bo'lim rahbari faqat Bo'limlar kesimini ko'radi */
function Full({ children }) {
  const { can } = useAuth();
  return can.full ? children : <Navigate to="/bolimlar" replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/sso" element={<Sso />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<Full><Dashboard /></Full>} />
        <Route path="buyurtmalar" element={<Full><Orders /></Full>} />
        <Route path="kuryerlar" element={<Full><Couriers /></Full>} />
        <Route path="pochta" element={<Full><Delivery /></Full>} />
        <Route path="hamkorlar" element={<Full><Partners /></Full>} />
        <Route path="xodimlar" element={<Full><Staff /></Full>} />
        <Route path="xarajatlar" element={<Full><Expenses /></Full>} />
        <Route path="ombor" element={<Full><Stock /></Full>} />
        <Route path="pul" element={<Full><Accounts /></Full>} />
        <Route path="bolimlar" element={<Departments />} />
        <Route path="hisobot" element={<Full><Reports /></Full>} />
        <Route path="tekshirish" element={<Full><Issues /></Full>} />
        <Route path="sozlamalar" element={<Full><Settings /></Full>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
