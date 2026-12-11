import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Package, ShoppingCart, Clock, Wallet, History, Users, Handshake,
  Tags, Calculator, BarChart3, UserCog, Shield, Send, Settings, ScrollText,
  Inbox, Menu, X, Moon, Sun, LogOut, ChevronDown, Zap,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useTheme, useNotifications, useLiveEvents, useList } from '../lib/hooks';
import { cn, initials, colorFromString, roleLabel } from '../lib/utils';
import { NotifyBell, announce, NOTIFIED } from './NotifyBell';

/** Yon menyu tuzilmasi. `roles` — faqat shu rollar ko'radi. */
const NAV = [
  {
    section: 'Asosiy',
    items: [
      { to: '/', label: 'Bosh sahifa', icon: LayoutDashboard, end: true },
      { to: '/products', label: 'Mahsulotlar', icon: Package },
      // Tasdiq kutayotgan arizalar soni yonida turadi — navbat ko'zdan qochmasin
      { to: '/submissions', label: 'Hamkor mahsulotlari', icon: Inbox, roles: ['SuperAdmin', 'Admin'], badge: 'pending' },
      { to: '/orders', label: 'Buyurtmalar', icon: ShoppingCart },
      { to: '/reserved', label: 'Band qilinganlar', icon: Clock },
      { to: '/clients', label: 'Mijozlar', icon: Users },
    ],
  },
  {
    section: 'Moliya',
    items: [
      { to: '/zalog', label: 'Zalog nazorati', icon: Wallet },
      { to: '/zalog-history', label: 'Zalog tarixi', icon: History },
      { to: '/partners', label: 'Hamkorlar', icon: Handshake, roles: ['SuperAdmin', 'Admin'] },
      { to: '/hisob', label: 'Hisob-kitob', icon: Calculator, roles: ['SuperAdmin'] },
      { to: '/statistics', label: 'Statistika', icon: BarChart3, roles: ['SuperAdmin'] },
    ],
  },
  {
    section: 'Boshqaruv',
    items: [
      { to: '/categories', label: 'Kategoriyalar', icon: Tags, roles: ['SuperAdmin', 'Admin'] },
      { to: '/managers', label: 'Sotuv menejerlari', icon: UserCog, roles: ['SuperAdmin', 'Admin'] },
      { to: '/admins', label: 'Xodimlar', icon: Shield, roles: ['SuperAdmin', 'Admin'] },
      { to: '/telegram', label: 'Telegram', icon: Send, roles: ['SuperAdmin', 'Admin'] },
      { to: '/settings', label: 'Sozlamalar', icon: Settings },
      { to: '/logs', label: 'Jurnal', icon: ScrollText, roles: ['SuperAdmin'] },
    ],
  },
];

function UserMenu({ collapsed }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const color = colorFromString(user?.name ?? '');

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-white/5"
      >
        <span
          style={{ background: `${color}22`, color }}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-sm font-bold"
        >
          {initials(user?.name)}
        </span>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-white">{user?.name}</span>
              <span className="block truncate text-xs text-slate-400">{roleLabel(user?.role)}</span>
            </span>
            <ChevronDown className={cn('h-4 w-4 shrink-0 text-slate-400 transition', open && 'rotate-180')} />
          </>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute bottom-full left-0 z-20 mb-2 w-full min-w-[180px] animate-scale-in overflow-hidden rounded-xl border border-slate-700 bg-slate-800 shadow-lift">
            <div className="border-b border-slate-700 px-3 py-2">
              <p className="truncate text-xs text-slate-400">@{user?.username}</p>
            </div>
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

export default function Layout() {
  const { user, canManage } = useAuth();
  const [dark, setDark] = useTheme();
  const notifications = useNotifications();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Moderatsiya navbati — uni faqat SuperAdmin va Admin ko'radi, shuning
  // uchun so'rov ham faqat o'shanda ketadi
  const { data: subCounts } = useList('submission-counts', '/submissions/counts', null, {
    enabled: canManage,
    refetchInterval: 60_000,
  });
  const badges = { pending: subCounts?.counts?.pending ?? 0 };

  // Mahsulot sotilganda/band qilinganda xabar beramiz. O'z amalini o'ziga
  // qaytarib bildirmaymiz — sotuvchi tugmani o'zi bosgan bo'ladi.
  useLiveEvents('/events', {
    enabled: notifications.on,
    onEvent: (e) => {
      if (!NOTIFIED.has(e.status)) return;
      if (e.source === 'admin' && e.admin_id === user?.id) return;
      announce(e, e.source === 'partner'
        ? `${e.partner_name ?? 'Hamkor'} o'zi sotdi`
        : e.partner_name ?? '');
    },
  });

  const [collapsed, setCollapsed] = useState(
    () => localStorage.getItem('connect_sidebar') === 'collapsed',
  );
  const location = useLocation();

  useEffect(() => { setMobileOpen(false); }, [location.pathname]);
  useEffect(() => {
    localStorage.setItem('connect_sidebar', collapsed ? 'collapsed' : 'expanded');
  }, [collapsed]);

  const sidebar = (
    <aside
      className={cn(
        'flex h-full flex-col bg-slate-900 transition-[width] duration-200',
        collapsed ? 'w-[76px]' : 'w-64',
      )}
    >
      <div className="flex h-16 items-center gap-3 px-4">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-500 text-white shadow-lg shadow-brand-500/30">
          <Zap className="h-5 w-5" />
        </span>
        {!collapsed && (
          <span className="min-w-0">
            <span className="block truncate font-bold text-white">Connect</span>
            <span className="block truncate text-[11px] text-slate-400">Boshqaruv paneli</span>
          </span>
        )}
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-3">
        {NAV.map((group) => {
          const items = group.items.filter((i) => !i.roles || i.roles.includes(user?.role));
          if (!items.length) return null;
          return (
            <div key={group.section}>
              {!collapsed && (
                <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  {group.section}
                </p>
              )}
              <div className="space-y-0.5">
                {items.map(({ to, label, icon: Icon, end, badge }) => {
                  const count = badge ? badges[badge] : 0;
                  return (
                    <NavLink
                      key={to}
                      to={to}
                      end={end}
                      title={collapsed ? label : undefined}
                      className={({ isActive }) =>
                        cn(
                          'relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                          collapsed && 'justify-center px-0',
                          isActive
                            ? 'bg-brand-500/15 text-white'
                            : 'text-slate-400 hover:bg-white/5 hover:text-white',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon className={cn('h-[18px] w-[18px] shrink-0', isActive && 'text-brand-400')} />
                          {!collapsed && <span className="flex-1 truncate">{label}</span>}
                          {count > 0 && (
                            <span
                              className={cn(
                                'grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white',
                                // Yig'ilgan menyuda raqam belgichaga aylanadi
                                collapsed && 'absolute right-2 top-1.5 h-4 min-w-4 px-1 text-[9px]',
                              )}
                            >
                              {count > 99 ? '99+' : count}
                            </span>
                          )}
                        </>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 p-3">
        <UserMenu collapsed={collapsed} />
      </div>
    </aside>
  );

  return (
    <div className="flex h-dvh overflow-hidden">
      {/* Desktop yon menyu */}
      <div className="hidden lg:block">{sidebar}</div>

      {/* Mobil yon menyu */}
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
          <button
            className="btn-icon hidden lg:inline-flex"
            onClick={() => setCollapsed((v) => !v)}
            aria-label="Menyuni yig'ish"
          >
            {collapsed ? <Menu className="h-4 w-4" /> : <X className="h-4 w-4" />}
          </button>

          <div className="flex-1" />

          <NotifyBell on={notifications.on} onToggle={notifications.toggle} />
          <button
            className="btn-icon"
            onClick={() => setDark((v) => !v)}
            aria-label={dark ? 'Yorug‘ rejim' : 'Qorong‘i rejim'}
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto max-w-[1600px] animate-fade-in">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
