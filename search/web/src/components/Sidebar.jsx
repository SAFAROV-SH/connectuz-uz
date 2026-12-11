import { useEffect, useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import { Search, Calculator, Settings, TrendingUp, DollarSign, ChevronRight, BarChart3, MessageSquare, Tag, LogOut, Users, User, Link2, ListChecks, Truck, MessageSquareText } from 'lucide-react';
import { num } from '../lib/format.js';
import { useSettings } from '../hooks/useSettings.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { getModerationCount, MODERATION_EVENT } from '../lib/api.js';

const NAV = [
  { group: 'Asosiy', items: [
    { to: '/',            icon: Search,     label: 'Qidiruv', end: true },
    { to: '/analitika',   icon: BarChart3,  label: 'Analitika' },
    { to: '/izohlar',     icon: MessageSquareText, label: 'Izohlar', badge: 'moderation' },
    { to: '/sharhlar',    icon: MessageSquare, label: 'Sharhlar' },
    { to: '/kalit-sozlar', icon: Tag,      label: "Kalit so'zlar" },
    { to: '/afzalliklar', icon: ListChecks, label: 'Afzalliklar' },
    { to: '/yetkazib-beruvchilar', icon: Truck, label: 'Yetkazib beruvchilarimiz' },
    { to: '/linklar',     icon: Link2,      label: 'Linklar' },
    { to: '/kalkulyator', icon: Calculator, label: 'Kalkulyator' },
  ] },
  { group: 'Tizim', items: [
    { to: '/sozlamalar',  icon: Settings,   label: 'Sozlamalar' },
  ] },
];

export default function Sidebar({ health, onNavigate }) {
  const { settings } = useSettings();
  const { user, signOut } = useAuth();
  const { pathname } = useLocation();

  // Tasdiq kutayotgan izohlar soni — sahifa almashganda, amaldan keyin
  // (MODERATION_EVENT) va har 2 daqiqada yangilanadi. Baza yo'q bo'lsa
  // belgi shunchaki ko'rinmaydi.
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    let alive = true;
    const pull = () => getModerationCount().then((n) => alive && setWaiting(n || 0)).catch(() => {});
    pull();
    const t = setInterval(pull, 120_000);
    window.addEventListener(MODERATION_EVENT, pull);
    return () => { alive = false; clearInterval(t); window.removeEventListener(MODERATION_EVENT, pull); };
  }, [pathname]);

  // Yon paneldagi holat chizig'i: rangi va matni xizmat javobiga qarab
  const state = !health ? ['wait', 'holat tekshirilmoqda…']
    : health.error ? ['bad', 'xizmatga ulanib bo‘lmadi']
    : ['ok', `ishlayapti · ${health.memoryMb} MB · kesh ${health.cache?.size ?? 0}`];

  return (
    <aside className="side">
      <div className="brand">
        <span className="brand-mark"><TrendingUp size={19} strokeWidth={2.4} /></span>
        <div>
          <div className="brand-name">Narx Radar</div>
          <div className="brand-sub">Boshqaruv paneli</div>
        </div>
      </div>

      <nav className="side-nav">
        {NAV.map(({ group, items }) => (
          <div key={group}>
            <div className="nav-group">{group}</div>
            {items.map(({ to, icon: Icon, label, end, badge }) => (
              <NavLink key={to} to={to} end={end} className="nav-link" onClick={onNavigate}>
                <Icon size={17} strokeWidth={2} />
                <span className="nav-label">{label}</span>
                {badge === 'moderation' && waiting > 0 && (
                  <span className="nav-badge" title={`${waiting} ta izoh tasdiq kutmoqda`}>{waiting}</span>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="side-foot">
        <Link to="/sozlamalar" className="rate-card" onClick={onNavigate}>
          <span className="rate-card-ico"><DollarSign size={15} strokeWidth={2.4} /></span>
          <span className="grow">
            <span className="rate-card-k">USD kursi</span>
            <span className="rate-card-v">{num(settings.usdRate)}</span>
          </span>
          <span className="rate-card-go"><ChevronRight size={15} /></span>
        </Link>
        <div className={`side-health ${state[0]}`}>
          <i className="led" />
          <span>{state[1]}</span>
        </div>

        {/* Kim kirgan va chiqish. Umumiy (bo'lim) hisobi bilan shaxsiy
            hisob ATAYLAB ajratib ko'rsatiladi: umumiy hisobda ekranda
            aniq odam yo'q, shuni bilib turish kerak. */}
        {user && (
          <div className="side-user">
            <span className="side-user-ico" title={user.kind === 'department' ? 'Umumiy hisob' : 'Shaxsiy hisob'}>
              {user.kind === 'department' ? <Users size={15} /> : <User size={15} />}
            </span>
            <span className="grow">
              <span className="side-user-n">{user.name}</span>
              <span className="side-user-s">
                {user.kind === 'department' ? 'umumiy hisob' : (user.department?.name || user.login)}
              </span>
            </span>
            <button type="button" className="side-user-out" onClick={signOut}
                    title="Chiqish" aria-label="Chiqish">
              <LogOut size={15} />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
