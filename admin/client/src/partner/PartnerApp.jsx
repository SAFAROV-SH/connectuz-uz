import { useEffect, useState } from 'react';
import { NavLink, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Package, PackagePlus, Wallet, Settings, Menu, X, Moon, Sun,
  LogOut, Handshake,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useTheme, useNotifications, useLiveEvents } from '../lib/hooks';
import { cn, initials, colorFromString } from '../lib/utils';
import { NotifyBell, announce, NOTIFIED } from '../components/NotifyBell';
import Dashboard from './Dashboard';
import Products from './Products';
import Submissions from './Submissions';
import Payments from './Payments';
import PartnerSettings from './Settings';

/**
 * HAMKOR KABINETI
 *
 * Xodimlar panelidan butunlay ajratilgan: o'z marshrutlari, o'z menyusi va
 * faqat `/api/portal/*` endpointlari. Bu yerda kompaniya statistikasi,
 * boshqa hamkorlar, mijozlar yoki foyda ko'rsatkichlari yo'q — server ham
 * ularni bu sessiyaga umuman qaytarmaydi.
 */
const NAV = [
  { to: '/', label: 'Bosh sahifa', icon: LayoutDashboard, end: true },
  { to: '/products', label: 'Mahsulotlarim', icon: Package },
  { to: '/submissions', label: "Mahsulot qo'shish", icon: PackagePlus },
  { to: '/payments', label: 'Hisob-kitob', icon: Wallet },
  { to: '/settings', label: 'Sozlamalar', icon: Settings },
];

function PartnerBadge({ collapsed }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const color = user?.color || colorFromString(user?.name ?? '');

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-white/5"
      >
        {user?.logo_path ? (
          <img src={user.logo_path} alt="" className="h-9 w-9 shrink-0 rounded-xl object-cover" />
        ) : (
          <span
            style={{ background: `${color}22`, color }}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-sm font-bold"
          >
            {initials(user?.name)}
          </span>
        )}
        {!collapsed && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-white">{user?.name}</span>
            <span className="block truncate text-xs text-slate-400">@{user?.username}</span>
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute bottom-full left-0 z-20 mb-2 w-full min-w-[180px] animate-scale-in overflow-hidden rounded-xl border border-slate-700 bg-slate-800 shadow-lift">
            <button
              onClick={logout}
              className="flex w-full items-center gap-2 px-3 py-2.5 text-sm font-medium text-rose-400 transition hover:bg-rose-500/10"
            >
              <LogOut className="h-4 w-4" /> Chiqish
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function PartnerLayout() {
  const [dark, setDark] = useTheme();
  const notifications = useNotifications();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  // Mahsuloti sotilganda yoki band qilinganda hamkorga xabar beramiz.
  // O'zi belgilagan sotuvni qaytarib bildirmaymiz — u tugmani o'zi bosgan.
  useLiveEvents('/portal/events', {
    enabled: notifications.on,
    onEvent: (e) => {
      if (!NOTIFIED.has(e.status) || e.source === 'partner') return;
      announce(e);
    },
  });

  const sidebar = (
    <aside className="flex h-full w-64 flex-col bg-slate-900">
      <div className="flex h-16 items-center gap-3 px-4">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-500 text-white shadow-lg shadow-brand-500/30">
          <Handshake className="h-5 w-5" />
        </span>
        <span className="min-w-0">
          <span className="block truncate font-bold text-white">Connect</span>
          <span className="block truncate text-[11px] text-slate-400">Hamkor kabineti</span>
        </span>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3">
        {NAV.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to} to={to} end={end}
            className={({ isActive }) => cn(
              'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
              isActive ? 'bg-brand-500/15 text-white' : 'text-slate-400 hover:bg-white/5 hover:text-white',
            )}
          >
            {({ isActive }) => (
              <>
                <Icon className={cn('h-[18px] w-[18px] shrink-0', isActive && 'text-brand-400')} />
                <span className="truncate">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-slate-800 p-3">
        <PartnerBadge />
      </div>
    </aside>
  );

  return (
    <div className="flex h-dvh overflow-hidden">
      <div className="hidden lg:block">{sidebar}</div>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <div className="relative h-full w-64 animate-fade-in">{sidebar}</div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center gap-3 border-b px-4 surface">
          <button className="btn-icon lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Menyu">
            <Menu className="h-4 w-4" />
          </button>
          <div className="flex-1" />
          <NotifyBell on={notifications.on} onToggle={notifications.toggle} />
          <button
            className="btn-icon" onClick={() => setDark((v) => !v)}
            aria-label={dark ? 'Yorug‘ rejim' : 'Qorong‘i rejim'}
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto max-w-[1400px] animate-fade-in">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

export default function PartnerApp() {
  return (
    <Routes>
      <Route element={<PartnerLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="products" element={<Products />} />
        <Route path="submissions" element={<Submissions />} />
        <Route path="payments" element={<Payments />} />
        <Route path="settings" element={<PartnerSettings />} />
        {/* Xodimlar panelining manzillari hamkorda mavjud emas */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
