/**
 * BUXGALTERIYA — alohida bo'lim (`/buxgalteriya`). Pul bilan bog'liq sahifalar
 * shu bo'limning ICHIGA ko'chirilgan:
 *
 *   /buxgalteriya            — bo'lim bosh sahifasi (ichki bo'limlar kartalari)
 *   /buxgalteriya/chiqimlar  — kompaniya chiqimlari
 *   /buxgalteriya/kuryer     — kuryer balansi
 *   /buxgalteriya/maosh      — maoshlar
 *   /buxgalteriya/ipad       — iPad do'koni
 *
 * Bo'lim buxgalterga — admin va moliya bo'limi (Buxgalteriya) a'zolariga ochiladi.
 *
 * ESKI MANZILLAR (`/chiqimlar`, `/kuryer`, `/maosh`, `/ipad`) o'chirilmagan, chunki
 * ularni buxgalter bo'lmaganlar ham ishlatadi: kuryer — «Balansim», oddiy xodim —
 * «Maoshim», iPad sotuvchisi — «iPad». Buxgalter esa eski manzilga kirsa (eski
 * bildirishnoma, xatcho'p) — bo'lim ichidagi o'sha sahifaga o'tkaziladi (`Legacy`).
 */
import { useEffect, useState } from 'react';
import { NavLink, Navigate, Outlet, Link, useLocation } from 'react-router-dom';
import { Receipt, Truck, Wallet, Tablet, Landmark, LayoutGrid, ArrowRight, ExternalLink, AlertTriangle } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { api } from '../lib/api.js';
import { Loading } from './UI.jsx';

export const FINANCE_BASE = '/buxgalteriya';

/** Bo'lim ichidagi sahifalar — huquq serverda, bu yerda faqat ko'rsatish */
export const financeItems = ({ canExpenses, canCourier, canSalary, canIpad }) => [
  ...(canExpenses ? [{
    key: 'chiqimlar', label: 'Chiqimlar', icon: Receipt, tone: 'from-amber-500 to-orange-600',
    text: 'Kompaniya sarf-xarajatlari, kategoriyalar kesimi va ish haqi bilan umumiy yuk',
  }] : []),
  ...(canCourier ? [{
    key: 'kuryer', label: 'Kuryer balansi', short: 'Kuryer', icon: Truck, tone: 'from-brand-500 to-indigo-600',
    text: 'Kuryerlarga berilgan pul, hamkorlarga xarajat va tezkor zakaz tushumi',
  }] : []),
  ...(canSalary ? [{
    key: 'maosh', label: 'Maoshlar', icon: Wallet, tone: 'from-violet-500 to-purple-600',
    text: 'Oyliklar, avans, to‘lov, bonus va jarima — o‘tgan oylar qoldig‘i bilan',
  }] : []),
  ...(canIpad ? [{
    key: 'ipad', label: 'iPad', icon: Tablet, tone: 'from-emerald-500 to-teal-600',
    text: 'iPad savdosi: marja va sof foyda, naqd / karta / o‘tkazma kassa, do‘kon xarajatlari',
  }] : []),
];

/** Buxgalteriya bo'limi kimga ochiladi — admin va moliya bo'limi a'zolari */
export const useFinance = () => {
  const auth = useAuth();
  return { hub: auth.canExpenses, items: financeItems(auth) };
};

/** Bo'lim qobig'i: sarlavha, ichki bo'limlar qatori va tanlangan sahifa */
export function FinanceLayout() {
  const { hub, items } = useFinance();
  const { pathname } = useLocation();
  if (!hub) return <Navigate to="/" replace />;
  const home = pathname === FINANCE_BASE || pathname === `${FINANCE_BASE}/`;

  const tab = (isActive) => `flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 py-2.5 text-[13.5px] font-bold transition
    ${isActive ? 'bg-brand-600 text-white shadow-lg shadow-brand-600/25'
      : 'text-ink-500 hover:bg-ink-100 hover:text-ink-900 dark:text-ink-400 dark:hover:bg-white/5 dark:hover:text-white'}`;

  return (
    <div>
      <div className="mb-5">
        <div className="mb-3 flex items-center gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-emerald-500 to-brand-600 text-white shadow-lg shadow-brand-600/20">
            <Landmark size={19} />
          </div>
          <div className="min-w-0">
            <p className="text-[17px] font-extrabold tracking-tight">Buxgalteriya</p>
            <p className="text-[12px] text-ink-400">Pul hisobi bitta joyda</p>
          </div>
        </div>
        <div className="flex gap-1 overflow-x-auto rounded-2xl border border-ink-200/70 bg-white p-1 dark:border-white/10 dark:bg-ink-900">
          <NavLink to={FINANCE_BASE} end className={() => tab(home)}>
            <LayoutGrid size={16} /><span className="hidden sm:inline">Umumiy</span>
          </NavLink>
          {items.map(({ key, label, short, icon: Icon }) => (
            <NavLink key={key} to={`${FINANCE_BASE}/${key}`} className={({ isActive }) => tab(isActive)}>
              <Icon size={16} />
              <span className="hidden sm:inline">{label}</span>
              <span className="sm:hidden">{short || label}</span>
            </NavLink>
          ))}
        </div>
      </div>
      <Outlet />
    </div>
  );
}

/**
 * BUXGALTERIYA PANELIGA AVTOMATIK KIRISH.
 *
 * To'liq buxgalteriya tizimi alohida panelda — `connectuz.uz/bugalter`
 * (yagona moliyaviy jurnal, buyurtmalar foydasi, pochta, hamkorlar, hisobotlar).
 * Menyudagi «Buxgalteriya» bosilganda shu yerdan bir martalik chipta olinadi
 * (`POST /api/portal/bugalter-ticket`) va panel login so'ramasdan ochiladi.
 *
 * Panel ochilmasa (sozlanmagan yoki tarmoq xatosi) eski ichki bo'limlar
 * kartalari ko'rsatiladi — ish to'xtab qolmaydi.
 */
export function openBugalter() {
  return api.post('/portal/bugalter-ticket').then(({ url }) => { window.location.assign(url); });
}

export function FinanceHome() {
  const [err, setErr] = useState(null);
  useEffect(() => { openBugalter().catch((e) => setErr(e.message || 'Panel ochilmadi')); }, []);
  if (!err) return <Loading label="Buxgalteriya paneli ochilmoqda…" />;
  return (
    <div>
      <div className="card mb-4 flex items-start gap-3 p-4 text-[13px]">
        <AlertTriangle size={18} className="mt-0.5 shrink-0 text-amber-500" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">Buxgalteriya paneli ochilmadi</p>
          <p className="text-ink-500">{err}</p>
        </div>
        <button type="button" className="btn-primary shrink-0" onClick={() => { setErr(null); openBugalter().catch((e) => setErr(e.message)); }}>
          <ExternalLink size={15} /> Qayta urinish
        </button>
      </div>
      <FinanceCards />
    </div>
  );
}

/** Ichki bo'limlar kartalari (zaxira ko'rinish) */
function FinanceCards() {
  const { items } = useFinance();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {items.map(({ key, label, icon: Icon, tone, text }) => (
        <Link key={key} to={`${FINANCE_BASE}/${key}`}
          className="card group flex items-start gap-4 p-5 transition hover:-translate-y-0.5 hover:shadow-lift">
          <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-lg ${tone}`}>
            <Icon size={22} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 text-[16px] font-bold tracking-tight">
              {label}
              <ArrowRight size={15} className="text-ink-300 transition group-hover:translate-x-0.5 group-hover:text-brand-500" />
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-ink-500 dark:text-ink-400">{text}</p>
          </div>
        </Link>
      ))}
    </div>
  );
}

/**
 * Eski manzil. Buxgalter — bo'lim ichidagi sahifaga o'tkaziladi; qolganlar
 * (kuryer, oddiy xodim, iPad sotuvchisi) sahifani shu yerning o'zida ko'radi.
 */
export function Legacy({ to, children }) {
  const { hub, items } = useFinance();
  if (hub && items.some((i) => i.key === to)) return <Navigate to={`${FINANCE_BASE}/${to}`} replace />;
  return children;
}
