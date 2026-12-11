import { Fragment, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Sun, Moon, LogOut, RefreshCw, ArrowLeft } from 'lucide-react';
import { useAuth, useTheme } from '../lib/auth.jsx';
import { useMeta, useToast } from './UI.jsx';
import { api } from '../lib/api.js';
import { ROLE, dtLabel } from '../lib/fmt.js';
import { NAV, currentNav } from '../lib/nav.js';
import Assistant from './Assistant.jsx';

function SyncChip() {
  const { meta, reload } = useMeta() || {};
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const main = meta?.sync?.find((s) => s.name === 'main');
  const mongo = meta?.sync?.find((s) => s.name === 'mongo');
  const run = async () => {
    setBusy(true);
    try {
      const s = await api.post('/sync');
      const n = ['order', 'payment', 'courier', 'expense', 'salary'].reduce((a, k) => a + (s.post?.[k] ? s.post[k].new + s.post[k].changed + s.post[k].removed : 0), 0);
      toast(s.mongo_error ? `Do‘kon bazasi: ${s.mongo_error}` : `Yangilandi: ${n} ta o‘zgarish`, s.mongo_error ? 'err' : 'ok');
      reload?.();
      window.dispatchEvent(new Event('bg-synced'));
    } catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return (
    <button type="button" onClick={run} disabled={busy} className={`demo ${mongo?.last_error ? 'warn' : ''}`}
      title={mongo?.last_error ? `Do‘kon bazasi xatosi: ${mongo.last_error}` : 'Hozir sinxronlash'}>
      <RefreshCw size={13} className={busy ? 'animate-spin' : ''} />
      {busy ? 'Yangilanmoqda…' : `Sinxron: ${dtLabel(main?.last_ok)}`}
    </button>
  );
}

export default function Layout() {
  const { user, logout, can } = useAuth();
  const { meta } = useMeta() || {};
  const [theme, toggle] = useTheme();
  const loc = useLocation();
  const items = NAV.filter((n) => can.full || n.rahbar);
  const current = currentNav(loc.pathname);
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><span>Connect</span> Mobile</div>
        <div className="brand-sub">Moliya boshqaruvi</div>
        <nav className="navigation" aria-label="Buxgalteriya bo‘limlari">
          {items.map(({ to, label, icon: Icon, end, group, badge }) => (
            <Fragment key={to}>
              {group && can.full && <div className="nav-label">{group}</div>}
              <NavLink to={to} end={end} className={({ isActive }) => `nav-button ${isActive ? 'active' : ''}`}>
                <Icon aria-hidden="true" />{label}
                {badge && meta?.issues > 0 && <span className="nav-count">{meta.issues}</span>}
              </NavLink>
            </Fragment>
          ))}
        </nav>
        <div className="sidebar-foot">
          <a href="/vazifa/" className="nav-button"><ArrowLeft aria-hidden="true" />Vazifa’ga qaytish</a>
        </div>
      </aside>
      <main className="main">
        <div className="topbar">
          <span>Connect Mobile / Buxgalteriya{current && current.to !== '/' ? ` / ${current.label}` : ''}</span>
          {can.full ? <SyncChip /> : <span className="demo">Bo‘lim kesimi</span>}
          <span className="flex items-center gap-1">
            <span className="mr-1">{user?.full_name} · {ROLE[user?.role]}</span>
            <button type="button" className="icon-btn" title="Mavzu" onClick={toggle}>{theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}</button>
            <button type="button" className="icon-btn" title="Chiqish" onClick={logout}><LogOut size={15} /></button>
          </span>
        </div>
        <Outlet />
      </main>
      {can.full && <Assistant />}
    </div>
  );
}
