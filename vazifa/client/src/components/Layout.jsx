import { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, ClipboardList, Users, ShieldAlert, Megaphone, UserCog,
  Wallet, Sun, Moon, LogOut, Menu, X, ChevronRight, Building2, Crown, MessagesSquare, Truck, Landmark, Tablet,
} from 'lucide-react';
import { useAuth, useTheme } from '../lib/auth.jsx';
import { useLive } from '../lib/live.jsx';
import { Avatar } from './UI.jsx';
import { WarningWatcher } from './Discipline.jsx';
import { NotificationBell, PushPrompt, InstallPrompt } from './Notifications.jsx';
import { FINANCE_BASE } from './Finance.jsx';
import { todayLabel, roleLabel } from '../lib/utils.js';

// Xodimlar ro'yxati adminda «Xodimlar», bo'lim boshlig'ida «Bo'limim» (faqat o'z a'zolari),
// oddiy xodimda esa umuman alohida bo'lim emas — u Profil ichidagi «Jamoa».
//
// PASTKI MENYU (telefon) — `mobile: true` bo'lganlar. U yerda BESHTA tugma bor:
// bundan ortig'i barmoq uchun juda ingichka bo'lib qoladi. Shu sababli Chat
// qo'shilganda Maosh pastdan olindi — chat kunlik ishlatiladi, maosh esa oyda
// bir marta ochiladi. Maosh yon menyuda (☰) o'z joyida qolgan.
const navFor = ({ isAdmin, isDirector, canExpenses, canCourier, canSalary, canIpad }) => [
  { to: '/', label: 'Bosh sahifa', icon: LayoutDashboard, end: true, mobile: true },
  { to: '/vazifalar', label: 'Vazifalar', icon: ClipboardList, badge: 'tasks', mobile: true },
  // Chat hamma uchun: umumiy xona va xodim a'zo bo'lgan bo'lim xonalari
  { to: '/chat', label: 'Chat', icon: MessagesSquare, badge: 'chat', mobile: true },
  ...(isAdmin ? [{ to: '/bolimlar', label: 'Bo‘limlar', icon: Building2 }] : []),
  ...(isAdmin || isDirector
    ? [{ to: '/xodimlar', label: isDirector ? 'Bo‘limim' : 'Xodimlar', icon: isDirector ? Crown : Users }]
    : []),
  /**
   * PUL BO'LIMLARI. Buxgalterda (admin va moliya bo'limi) ular alohida
   * «Buxgalteriya» bo'limining ICHIDA — `/buxgalteriya/...`: Chiqimlar, Kuryer
   * balansi, Maoshlar va iPad (`components/Finance.jsx`). Qolganlar faqat o'zinikini ko'radi:
   * «Maoshim», kuryerda «Balansim», iPad sotuvchisida «iPad».
   */
  ...(canExpenses
    ? [{ to: FINANCE_BASE, label: 'Buxgalteriya', icon: Landmark }]
    : [
      { to: '/maosh', label: canSalary ? 'Maoshlar' : 'Maoshim', icon: Wallet },
      ...(canCourier ? [{ to: '/kuryer', label: 'Kuryer balansi', short: 'Balans', icon: Truck }] : []),
      ...(canIpad ? [{ to: '/ipad', label: 'iPad do‘koni', short: 'iPad', icon: Tablet }] : []),
    ]),
  { to: '/ogohlantirishlar', label: 'Ogohlantirishlar', icon: ShieldAlert, badge: 'warnings' },
  { to: '/elonlar', label: 'E’lonlar', icon: Megaphone, badge: 'announcements', mobile: true },
  { to: '/profil', label: 'Profil', icon: UserCog, mobile: true },
];

/** Menyu tugmasi faolmi — ichki sahifalarda ham yonadi (`/buxgalteriya/...`) */
const isOn = (item, pathname) => (item.match
  ? item.match.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  : item.end ? pathname === item.to : pathname.startsWith(item.to));

function Brand({ compact }) {
  return (
    <div className="flex items-center gap-3">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 shadow-lg shadow-brand-600/25">
        <svg viewBox="0 0 64 64" className="h-6 w-6"><path d="M18 33.5l9 9 19-19" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </div>
      {!compact && (
        <div className="leading-tight">
          <p className="text-[15px] font-extrabold tracking-tight">Connect Mobile</p>
          <p className="text-[11px] font-medium text-ink-400">Ichki boshqaruv tizimi</p>
        </div>
      )}
    </div>
  );
}

function NavItems({ nav: NAV, badges, onClick }) {
  const { pathname } = useLocation();
  return (
    <nav className="space-y-1">
      {NAV.map((item) => {
        const { to, label, icon: Icon, end, badge } = item;
        const isActive = isOn(item, pathname);
        return (
        <NavLink key={to} to={to} end={end} onClick={onClick}
          className={() => `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-semibold transition
            ${isActive
              ? 'bg-brand-600 text-white shadow-lg shadow-brand-600/25'
              : 'text-ink-500 hover:bg-ink-100 hover:text-ink-900 dark:text-ink-400 dark:hover:bg-white/5 dark:hover:text-white'}`}>
          {() => (<>
            <Icon size={19} className="shrink-0" />
            <span className="flex-1 truncate">{label}</span>
            {badge && badges?.[badge] > 0 && (
              <span className={`grid h-5 min-w-[20px] place-items-center rounded-full px-1.5 text-[11px] font-bold
                ${isActive ? 'bg-white/25 text-white' : badge === 'warnings'
                  ? 'bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300'
                  : 'bg-ink-100 text-ink-600 dark:bg-white/10 dark:text-ink-300'}`}>
                {badges[badge] > 99 ? '99+' : badges[badge]}
              </span>
            )}
          </>)}
        </NavLink>
        );
      })}
    </nav>
  );
}

export default function Layout() {
  const { user, logout, isAdmin, isDirector, canExpenses, canCourier, canSalary, canIpad } = useAuth();
  const [theme, toggleTheme] = useTheme();
  const { badges, rev } = useLive();
  const [drawer, setDrawer] = useState(false);
  const nav = useNavigate();
  const loc = useLocation();

  const NAV = useMemo(() => navFor({ isAdmin, isDirector, canExpenses, canCourier, canSalary, canIpad }),
    [isAdmin, isDirector, canExpenses, canCourier, canSalary, canIpad]);
  useEffect(() => { setDrawer(false); }, [loc.pathname]);

  const doLogout = () => { logout(); nav('/login'); };
  const current = NAV.find((n) => isOn(n, loc.pathname));

  /**
   * Chat — to'liq ekran rejimi. Sahifa oddiy kontent kabi siqilib qolmasin:
   * konteyner kengligi, chekka bo'shliqlar va hujjat scroll'i olib tashlanadi,
   * chat esa sarlavhadan pastdagi butun maydonni egallaydi.
   * Telefonda xona OCHIQ bo'lsa ilova sarlavhasi va pastki menyu ham yashiriladi
   * (xona o'z sarlavhasi va «orqaga» tugmasiga ega) — Telegram'dagiday.
   */
  const isChat = loc.pathname === '/chat' || loc.pathname.startsWith('/chat/');
  const inRoom = /^\/chat\/\d+/.test(loc.pathname);

  return (
    <div className="min-h-full lg:flex">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[264px] flex-col border-r border-ink-200/70 bg-white px-4 py-5 dark:border-white/10 dark:bg-ink-900 lg:flex">
        <Brand />
        <div className="mt-7 flex-1 overflow-y-auto"><NavItems nav={NAV} badges={badges} /></div>
        <div className="mt-4 space-y-2 border-t border-ink-100 pt-4 dark:border-white/10">
          <button onClick={() => nav('/profil')}
            className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-ink-100 dark:hover:bg-white/5">
            <Avatar name={user?.full_name} src={user?.avatar} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-bold">{user?.full_name}</p>
              <p className="flex items-center gap-1 truncate text-[11px] text-ink-400">
                {isDirector && <Crown size={11} className="shrink-0 text-violet-500" />}
                {roleLabel(user)}
              </p>
            </div>
            <ChevronRight size={15} className="text-ink-300" />
          </button>
          <div className="flex gap-2">
            <button onClick={toggleTheme} className="btn-ghost flex-1 !px-2 !py-2" title="Mavzu">
              {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <button onClick={doLogout} className="btn-danger flex-1 !px-2 !py-2" title="Chiqish"><LogOut size={17} /></button>
          </div>
        </div>
      </aside>

      {/* Mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink-950/50 backdrop-blur-sm animate-pop" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[270px] animate-fade-up flex-col border-r border-ink-200/70 bg-white px-4 py-5 dark:border-white/10 dark:bg-ink-900">
            <div className="flex items-center justify-between">
              <Brand />
              <button onClick={() => setDrawer(false)} className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 dark:hover:bg-white/10"><X size={18} /></button>
            </div>
            <div className="mt-6 flex-1 overflow-y-auto"><NavItems nav={NAV} badges={badges} onClick={() => setDrawer(false)} /></div>
            <button onClick={doLogout} className="btn-danger mt-3 w-full"><LogOut size={17} /> Chiqish</button>
          </aside>
        </div>
      )}

      {/* Content */}
      <div className={`flex w-full flex-col lg:pl-[264px] ${isChat ? 'h-dvh overflow-hidden' : 'min-h-full'}`}>
        <header className={`sticky top-0 z-30 shrink-0 border-b ${inRoom ? 'hidden lg:block' : ''} border-ink-200/70 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-ink-950/80`}>
          <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-3 px-4 sm:px-6">
            <button onClick={() => setDrawer(true)} className="rounded-xl p-2 text-ink-500 hover:bg-ink-100 dark:hover:bg-white/5 lg:hidden"><Menu size={20} /></button>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-bold tracking-tight sm:text-base">{current?.label || 'Connect Mobile'}</p>
              <p className="truncate text-[11.5px] capitalize text-ink-400">{todayLabel()}</p>
            </div>
            {/* Ogohlantirish — alohida, chunki u rasmiy hujjat va o'z sahifasi bor */}
            {badges.warnings > 0 && (
              <button onClick={() => nav('/ogohlantirishlar')} title="Ogohlantirishlar"
                className="relative rounded-xl p-2 text-rose-500 transition hover:bg-rose-50 dark:hover:bg-rose-500/10">
                <ShieldAlert size={19} />
                <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-ink-950" />
              </button>
            )}
            <NotificationBell />
            <button onClick={toggleTheme} className="rounded-xl p-2 text-ink-500 transition hover:bg-ink-100 dark:hover:bg-white/5 lg:hidden">
              {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
            </button>
            <button onClick={() => nav('/profil')} className="lg:hidden"><Avatar name={user?.full_name} src={user?.avatar} size="sm" /></button>
          </div>

          {/* O'qilmagan ogohlantirish bo'lsa — bosh menyuda bildirishnoma.
              Bosilsa Ogohlantirishlar sahifasi ochiladi va o'sha yerda oyna chiqadi. */}
          <WarningWatcher refreshKey={rev.warnings} />

          {/* Bildirishnomaga ruxsat va ilovani o'rnatish takliflari — sarlavha ostida.
              Ikkalasi ham «Keyinroq» bilan yopiladi va bir haftadan keyin qaytadi. */}
          <PushPrompt />
          <InstallPrompt />
        </header>

        <main className={isChat
          // Pastki menyu (telefon) faqat xonalar ro'yxatida ko'rinadi — joy faqat o'shanda qoldiriladi
          ? `flex min-h-0 w-full flex-1 flex-col ${inRoom ? '' : 'pb-[calc(3.75rem+env(safe-area-inset-bottom))] lg:pb-0'}`
          : 'mx-auto w-full max-w-[1400px] flex-1 px-4 pb-28 pt-5 sm:px-6 lg:pb-10'}>
          <Outlet />
        </main>

        {/* Mobile bottom nav */}
        <nav className={`fixed inset-x-0 bottom-0 z-40 border-t ${inRoom ? 'hidden' : ''} border-ink-200/70 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl dark:border-white/10 dark:bg-ink-950/95 lg:hidden`}>
          <div className="flex items-stretch justify-around">
            {NAV.filter((n) => n.mobile).map(({ to, label, short, icon: Icon, end, badge }) => (
              <NavLink key={to} to={to} end={end}
                className={({ isActive }) => `relative flex flex-1 flex-col items-center gap-1 py-2.5 text-[10.5px] font-semibold transition
                  ${isActive ? 'text-brand-600 dark:text-brand-400' : 'text-ink-400'}`}>
                {({ isActive }) => (<>
                  <span className="relative">
                    <Icon size={21} strokeWidth={isActive ? 2.4 : 1.9} />
                    {badge && badges?.[badge] > 0 && <span className="absolute -right-1.5 -top-1 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-ink-950" />}
                  </span>
                  <span className="truncate px-0.5">{short || label.split(' ')[0]}</span>
                </>)}
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}
