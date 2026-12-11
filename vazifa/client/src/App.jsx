import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './lib/auth.jsx';
import Layout from './components/Layout.jsx';
import { Loading } from './components/UI.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Tasks from './pages/Tasks.jsx';
import Employees from './pages/Employees.jsx';
import EmployeeDetail from './pages/EmployeeDetail.jsx';
import Warnings from './pages/Warnings.jsx';
import Announcements from './pages/Announcements.jsx';
import Profile from './pages/Profile.jsx';
import Salary from './pages/Salary.jsx';
import Departments from './pages/Departments.jsx';
import Expenses from './pages/Expenses.jsx';
import Courier from './pages/Courier.jsx';
import Chat from './pages/Chat.jsx';
import Ipad from './pages/Ipad.jsx';
import { FinanceLayout, FinanceHome, Legacy } from './components/Finance.jsx';

function Protected({ children }) {
  const { user, loading } = useAuth();
  const loc = useLocation();
  if (loading) return <div className="grid min-h-screen place-items-center"><Loading /></div>;
  if (!user) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="vazifalar" element={<Tasks />} />
        <Route path="vazifalar/:id" element={<Tasks />} />
        <Route path="chat" element={<Chat />} />
        <Route path="chat/:roomId" element={<Chat />} />
        <Route path="xodimlar" element={<Employees />} />
        <Route path="xodimlar/:id" element={<EmployeeDetail />} />
        <Route path="bolimlar" element={<Departments />} />
        {/* Buxgalteriya — alohida bo'lim, pul sahifalari uning ichida */}
        <Route path="buxgalteriya" element={<FinanceLayout />}>
          <Route index element={<FinanceHome />} />
          <Route path="chiqimlar" element={<Expenses />} />
          <Route path="kuryer" element={<Courier />} />
          <Route path="maosh" element={<Salary />} />
          <Route path="ipad" element={<Ipad />} />
        </Route>
        {/* Eski manzillar: buxgalterni bo'lim ichiga o'tkazadi, qolganlarga
            (Maoshim, Balansim, iPad sotuvchisi) sahifani shu yerda ko'rsatadi */}
        <Route path="maosh" element={<Legacy to="maosh"><Salary /></Legacy>} />
        <Route path="chiqimlar" element={<Legacy to="chiqimlar"><Expenses /></Legacy>} />
        <Route path="kuryer" element={<Legacy to="kuryer"><Courier /></Legacy>} />
        <Route path="ipad" element={<Legacy to="ipad"><Ipad /></Legacy>} />
        <Route path="ogohlantirishlar" element={<Warnings />} />
        <Route path="elonlar" element={<Announcements />} />
        <Route path="profil" element={<Profile />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
