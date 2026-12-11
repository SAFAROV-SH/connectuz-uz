/**
 * Kuryer balansi — umumiy qismlar.
 *
 * Sahifaning o'zi (`client/src/pages/Courier.jsx`) faqat yig'adi; balans
 * kartasi, yozuv formalari va tarix qatori shu yerda turadi, chunki ular
 * ikkala ko'rinishda ham (kuryerning o'z sahifasi va buxgalterning kuryer
 * kartasi) bir xil ishlatiladi.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  Plus, X, Trash2, Pencil, Loader2, CheckCircle2, Search, Info, CalendarDays,
  Package, ChevronDown, Wallet, AlertTriangle, UserPlus, UserMinus, Building2,
  ArrowDownToLine, Clock,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useToast } from './Toast.jsx';
import { Modal, Field, MoneyInput, Avatar, UserPicker } from './UI.jsx';
import {
  fmtMoney, fmtNum, fmtShort, fmtHm, periodLabel, todayInput, nowTimeInput, deptLabel, EXPENSE_COLORS,
} from '../lib/utils.js';
import {
  COURIER_KINDS, kindOf, METHOD_ORDER, methodOf, partnerColor,
  EXPENSE_TARGETS, TARGET_ORDER, targetOf,
  itemsTotal, balanceTone, ORDER_RANGES, orderStat,
} from '../lib/courier.js';

/* ————————————————— Kichik belgilar ————————————————— */

export const KindTag = ({ kind, className = '' }) => {
  const k = kindOf(kind);
  const Icon = k.icon;
  return <span className={`chip ${k.chip} ${className}`}><Icon size={11} />{k.short}</span>;
};

export const MethodTag = ({ method, className = '' }) => {
  const m = methodOf(method);
  const Icon = m.icon;
  return <span className={`chip ${m.chip} ${className}`}><Icon size={11} />{m.short}</span>;
};

export const PartnerTag = ({ name, color, className = '' }) => (
  <span className={`chip ${partnerColor(color).chip} ${className}`}>
    <span className={`h-1.5 w-1.5 rounded-full ${partnerColor(color).dot}`} />
    {name}
  </span>
);

/** «+ 150 000» / «− 90 000» — ishorasi bilan, rangi turiga qarab */
/** Xarajat bo'lagi — «Boshqa xarajat» */
export const TargetTag = ({ target, className = '' }) => {
  const t = EXPENSE_TARGETS[target] || EXPENSE_TARGETS.boshqa;
  const Icon = t.icon;
  return <span className={`chip ${t.chip} ${className}`}><Icon size={11} />{t.row}</span>;
};

export const Signed = ({ kind, amount, className = '' }) => {
  const k = kindOf(kind);
  return (
    <span className={`tabular-nums font-extrabold ${k.text} ${className}`}>
      {k.sign > 0 ? '+' : '−'} {fmtNum(amount)}
    </span>
  );
};

/* ————————————————— Balans kartasi ————————————————— */

/**
 * Kuryer balansi — bosh karta.
 *
 * Umumiy raqam katta, ostida ikkita cho'ntak alohida. Nisbat chizig'i ham
 * shu yerda: buxgalter kuryerdan NIMANI olishi kerakligini (naqd pulni
 * qo'lma-qo'l, kartadagisini o'tkazma bilan) bir qarashda ko'radi.
 *
 * Manfiy balans XATO EMAS — kuryer o'z pulidan sarflagan bo'lsa kompaniya unga
 * qarzdor bo'ladi. Shuning uchun raqam ostida uning MA'NOSI yoziladi.
 */
export function BalanceCard({ title, subtitle, karta = 0, naqd = 0, balance = 0, children }) {
  const state = balanceTone(balance);
  const total = Math.abs(karta) + Math.abs(naqd);
  const pockets = [
    { key: 'karta', value: karta },
    { key: 'naqd', value: naqd },
  ];

  return (
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-ink-900 via-ink-900 to-brand-900 p-6 text-white shadow-lift">
      <div className="absolute -right-12 -top-16 h-56 w-56 rounded-full bg-brand-500/25 blur-3xl" />
      <div className="absolute -bottom-24 left-8 h-56 w-56 rounded-full bg-emerald-500/20 blur-3xl" />
      <div className="relative">
        <p className="text-[12.5px] font-medium text-white/50">{title}</p>
        <p className={`mt-1 text-[34px] font-extrabold leading-none tracking-tight sm:text-[42px]
          ${balance < 0 ? 'text-rose-300' : ''}`}>
          {fmtNum(balance)}
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[13px] text-white/60">
          <span>so‘m</span>
          <span className="h-1 w-1 rounded-full bg-white/30" />
          <span className={balance < 0 ? 'font-semibold text-rose-300' : ''}>{state.label}</span>
          {subtitle && <><span className="h-1 w-1 rounded-full bg-white/30" /><span>{subtitle}</span></>}
        </p>

        <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
          {pockets.map(({ key, value }) => {
            const m = methodOf(key);
            const Icon = m.icon;
            return (
              <div key={key} className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur">
                <p className="flex items-center gap-1.5 text-[12px] text-white/60">
                  <Icon size={13} /> {m.label}
                </p>
                <p className={`mt-0.5 text-[20px] font-extrabold tracking-tight ${value < 0 ? 'text-rose-300' : ''}`}>
                  {fmtNum(value)}
                </p>
              </div>
            );
          })}
        </div>

        {/* Cho'ntaklar nisbati — qaysi biri og'irroq ekani ko'rinib tursin */}
        {total > 0 && (
          <div className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-white/15">
            <span className="bg-brand-400 transition-all duration-500" style={{ width: `${(Math.abs(karta) / total) * 100}%` }} />
            <span className="bg-amber-400 transition-all duration-500" style={{ width: `${(Math.abs(naqd) / total) * 100}%` }} />
          </div>
        )}

        {children && <div className="mt-5 flex flex-wrap gap-2">{children}</div>}
      </div>
    </section>
  );
}

/* ————————————————— Hamkorlar kesimi ————————————————— */

/**
 * Qaysi hamkorga qancha ketgani — gorizontal ustunlar.
 *
 * Ustun uzunligi ENG KATTA qatorga nisbatan olinadi (umumiy summaga emas):
 * aks holda bitta yirik xarid qolganini ko'rinmas ingichka chiziqqa
 * aylantirib qo'yardi. Foiz esa umumiydan hisoblanadi va yonida yoziladi —
 * chiqimlar bo'limidagi kesim bilan bir xil.
 */
/**
 * Kesim oralig'i — kunlik / haftalik / oylik.
 *
 * Uchala oraliq ham serverdan BIRGA keladi (`breakdown.kun|hafta|oy`), shuning
 * uchun tugma bosilganda hech qanday so'rov ketmaydi — raqam shu zahoti
 * almashadi. Tanlov brauzer xotirasida saqlanadi (`cm-courier-range`), xuddi
 * ogohlantirishlar sahifasidagi bo'lim tanlovi kabi: kuniga o'n marta
 * ochiladigan sahifa har safar «oylik»ka qaytib turmasin.
 */
export const RANGES = [
  { key: 'kun', label: 'Kunlik' },
  { key: 'hafta', label: 'Haftalik' },
  { key: 'oy', label: 'Oylik' },
];

/**
 * Tanlangan oraliq brauzer xotirasida qoladi. Kalit ATAYLAB parametr: hamkorlar
 * kesimi va tezkor zakazlar sanog'i bitta sahifada yonma-yon turadi, lekin ular
 * boshqa-boshqa savolga javob beradi — biriga «kunlik», ikkinchisiga «umumiy»
 * qo'yilgan bo'lsa, tugma bosilganda ikkalasi birga sakrab ketmasligi kerak.
 */
export const useRange = (key = 'cm-courier-range', def = 'oy') => {
  const [range, setRange] = useState(() => {
    try { return localStorage.getItem(key) || def; } catch { return def; }
  });
  return [range, (k) => { setRange(k); try { localStorage.setItem(key, k); } catch { /* shaxsiy rejim */ } }];
};

export const RangeTabs = ({ value, onChange, items = RANGES }) => (
  <div className="flex shrink-0 rounded-xl bg-ink-100 p-0.5 dark:bg-white/5">
    {items.map((r) => (
      <button type="button" key={r.key} onClick={() => onChange(r.key)}
        className={`rounded-[10px] px-2.5 py-1.5 text-[12px] font-bold transition
          ${value === r.key
            ? 'bg-white text-ink-900 shadow-sm dark:bg-white/15 dark:text-white'
            : 'text-ink-500 hover:text-ink-700 dark:text-ink-400 dark:hover:text-ink-200'}`}>
        {r.label}
      </button>
    ))}
  </div>
);

/** Oraliqning matni: «Bugun, 11.09.2026» / «07.09.2026 – 13.09.2026» / «Sentabr 2026» */
export const rangeLabel = (key, part, period) => {
  // `umumiy` — davrsiz: oy tanlagich unga ta'sir qilmaydi, shuning uchun
  // sana emas, aynan shuni aytadigan matn turadi (balans kartasidagi kabi).
  if (key === 'umumiy') return 'Butun davr bo‘yicha';
  if (!part) return periodLabel(period);
  if (key === 'oy') return periodLabel(period);
  if (key === 'kun') {
    return `${part.from === todayInput() ? 'Bugun, ' : ''}${fmtShort(part.from)}`;
  }
  return `${fmtShort(part.from)} – ${fmtShort(part.till)}`;
};

/**
 * Xarajatlar kesimi — ikki bo'lak (hamkorlarga / boshqa xarajatlar), ostida
 * hamkorlar ro'yxati.
 *
 * `part` — serverdagi `breakdownFor` javobi: `hamkor`, `boshqa`, `total` va
 * `rows` (faqat hamkorlar). Hamkorlarning ulushi HAMKORLARGA ketgan summaga
 * nisbatan — «boshqa» ularning foizini kichraytirib yubormasin.
 */
export function ExpenseBreakdown({ part }) {
  const total = part?.total || 0;
  const share = (v) => (total > 0 ? Math.round((v / total) * 1000) / 10 : 0);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5">
        {TARGET_ORDER.map((key) => {
          const t = EXPENSE_TARGETS[key];
          const Icon = t.icon;
          const v = part?.[key] || { total: 0, uses: 0 };
          return (
            <div key={key} className="rounded-2xl border border-ink-100 p-3 dark:border-white/10">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-400">
                <span className={`grid h-5 w-5 place-items-center rounded-md ${t.chip}`}><Icon size={11} /></span>
                <span className="truncate">{t.label}</span>
              </p>
              <p className="mt-1 truncate text-[17px] font-extrabold tracking-tight tabular-nums">{fmtNum(v.total)}</p>
              <p className="truncate text-[11px] text-ink-400">
                {v.uses} {t.unit} • {share(v.total)}%
              </p>
            </div>
          );
        })}
      </div>

      {/* Ikki bo'lakning nisbati — bitta chiziqda */}
      {total > 0 && (
        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-ink-100 dark:bg-white/10">
          {TARGET_ORDER.map((key) => (
            <span key={key} className={`bg-gradient-to-r ${EXPENSE_TARGETS[key].bar} transition-all duration-500`}
              style={{ width: `${share(part[key]?.total || 0)}%` }} />
          ))}
        </div>
      )}

      {part?.rows?.length > 0 && (
        <div>
          <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wide text-ink-400">
            Hamkorlar bo‘yicha
          </p>
          <PartnerBreakdown rows={part.rows} />
        </div>
      )}

      <div className="flex items-center justify-between border-t border-ink-100 pt-3 dark:border-white/10">
        <span className="text-[13px] font-bold text-ink-500 dark:text-ink-400">Jami sarflandi</span>
        <span className="text-[16px] font-extrabold tracking-tight">{fmtMoney(total)}</span>
      </div>
    </div>
  );
}

export function PartnerBreakdown({ rows }) {
  const max = Math.max(...rows.map((r) => r.total), 1);
  return (
    <div className="space-y-3">
      {rows.map((r) => {
        const c = partnerColor(r.color);
        return (
          <div key={r.id ?? 'none'}>
            <div className="mb-1.5 flex items-end justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${c.dot}`} />
                <span className="truncate text-[13.5px] font-bold tracking-tight">{r.name}</span>
                <span className="shrink-0 text-[11px] text-ink-400">{r.uses} ta xarid</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-[13.5px] font-extrabold tabular-nums">{fmtNum(r.total)}</span>
                <span className="block text-[11px] font-semibold text-ink-400 tabular-nums">{r.share}%</span>
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-ink-100 dark:bg-white/10">
              <div className={`h-full rounded-full bg-gradient-to-r ${c.bar} transition-all duration-500`}
                style={{ width: `${Math.max(2, (r.total / max) * 100)}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ————————————————— Tezkor zakazlar soni ————————————————— */

/**
 * «Tezkor zakazlar soni: 7 ta» — kuryer nechta zakaz topshirgani.
 *
 * Raqam HAR BIR `tushum` yozuvidan chiqadi: kuryer mijozdan pul olganda bitta
 * yozuv qo'shadi, demak yozuvlar soni zakazlar soniga teng (server: `ORDER_COUNTS`).
 *
 * SONI va SUMMASI yonma-yon turadi, chunki ular ikki xil savol: «nechta zakaz
 * bo'ldi» va «qancha pul tushdi». Kuryer kuni qanday o'tganini birinchisi
 * ko'pincha tezroq aytadi, shuning uchun u kattaroq yozilgan.
 *
 * To'rtala oraliq serverdan BIRGA keladi (`orders.kun|hafta|oy|umumiy`), shuning
 * uchun tugma bosilganda so'rov ketmaydi — raqam shu zahoti almashadi.
 * `umumiy` davrsiz: oy tanlagich unga ta'sir qilmaydi.
 *
 * `breakdown` faqat SARLAVHA OSTIDAGI sanalar uchun kerak (hamkorlar kesimi
 * bilan aynan bir xil kunga tayanadi) — raqamlar undan olinmaydi.
 */
export function OrdersCard({ orders, breakdown, period, title = 'Tezkor zakazlar soni' }) {
  const [range, setRange] = useRange('cm-courier-orders', 'oy');
  const info = ORDER_RANGES.find((r) => r.key === range) || ORDER_RANGES[2];
  const stat = orderStat(orders, range);
  const k = kindOf('tushum');
  const Icon = k.icon;

  return (
    <section className="card p-5">
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <div className={`grid h-9 w-9 place-items-center rounded-xl ${k.chip}`}>
          <Icon size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-bold tracking-tight">{title}</h2>
          <p className="truncate text-[12px] text-ink-400">
            {rangeLabel(range, breakdown?.[range], period)} — mijozdan olingan pul
          </p>
        </div>
        <RangeTabs value={range} onChange={setRange} items={ORDER_RANGES} />
      </div>

      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        <p className="min-w-0">
          <span className="block text-[10.5px] font-semibold uppercase tracking-wide text-ink-400">
            Zakazlar soni
          </span>
          <span className={`text-[30px] font-extrabold leading-tight tracking-tight tabular-nums ${k.text}`}>
            {fmtNum(stat.count)} <span className="text-[17px] font-bold">ta</span>
          </span>
        </p>
        <p className="min-w-0 flex-1">
          <span className="block text-[10.5px] font-semibold uppercase tracking-wide text-ink-400">
            Tushgan pul
          </span>
          <span className="block truncate text-[20px] font-extrabold leading-tight tracking-tight tabular-nums">
            {fmtMoney(stat.total)}
          </span>
        </p>
      </div>

      {/* Nol bo'lsa ham karta CHIZILADI — «0 ta» degan javob «sanoq yo'q» dan
          butunlay boshqa gap. Faqat ostiga nima uchun bo'shligini yozamiz. */}
      <p className="mt-3 flex items-start gap-1.5 border-t border-ink-100 pt-3 text-[11.5px] leading-relaxed text-ink-400 dark:border-white/10">
        <Info size={13} className="mt-0.5 shrink-0" />
        {stat.count > 0
          ? <>Har bir «Zakaz tushumi» yozuvi bitta zakaz deb sanaladi. {range === 'umumiy'
            ? 'Bu raqam butun tarix bo‘yicha — oy tanlagich unga ta’sir qilmaydi.'
            : 'Yozuv sanasi bo‘yicha guruhlanadi.'}</>
          : <>{info.empty}. Zakaz tushumi yozilganda raqam shu yerda o‘zi o‘zgaradi.</>}
      </p>
    </section>
  );
}

/* ————————————————— Mahsulotlar ————————————————— */

/**
 * Xaridga biriktiriladigan mahsulotlar: «10 ta g'alofka × 15 000».
 *
 * Ro'yxat to'ldirilsa yozuvning summasi AYNAN shundan olinadi va yuqoridagi
 * summa maydoni yopiladi — bitta xarid uchun ikkita har xil raqam saqlanib
 * qolmasin (server ham shu qoidani qo'yadi: `finalAmount`).
 */
export function ItemsEditor({ items, onChange }) {
  const set = (i, patch) => onChange(items.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));
  const add = () => onChange([...items, { name: '', qty: 1, price: 0 }]);
  const drop = (i) => onChange(items.filter((_, idx) => idx !== i));

  return (
    <div className="rounded-xl border border-ink-200 p-2.5 dark:border-white/10">
      {items.length > 0 && (
        <div className="mb-2 space-y-2">
          {items.map((it, i) => (
            <div key={i} className="rounded-xl bg-ink-50 p-2.5 dark:bg-white/[.03]">
              <div className="flex items-center gap-2">
                <Package size={15} className="shrink-0 text-ink-400" />
                <input className="field !py-1.5 !text-[13px]" placeholder="Mahsulot nomi (masalan: g‘alofka)"
                  value={it.name} onChange={(e) => set(i, { name: e.target.value })} />
                <button type="button" onClick={() => drop(i)} title="O‘chirish"
                  className="shrink-0 rounded-lg p-1.5 text-ink-400 transition hover:bg-white hover:text-rose-600 dark:hover:bg-white/10">
                  <X size={15} />
                </button>
              </div>
              <div className="mt-2 flex items-center gap-2 pl-[23px]">
                <input inputMode="numeric" className="field w-[64px] !py-1.5 text-center !text-[13px] font-bold"
                  value={it.qty}
                  onChange={(e) => set(i, { qty: Math.max(1, Number(String(e.target.value).replace(/\D/g, '')) || 1) })} />
                <span className="shrink-0 text-[12px] font-semibold text-ink-400">ta ×</span>
                <div className="min-w-0 flex-1">
                  <MoneyInput value={it.price} onChange={(v) => set(i, { price: v })} placeholder="narxi" />
                </div>
                <span className="w-[86px] shrink-0 text-right text-[13px] font-extrabold tabular-nums">
                  {fmtNum((Number(it.qty) || 0) * (Number(it.price) || 0))}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <button type="button" onClick={add}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-ink-300 px-3 py-2 text-[13px] font-semibold text-ink-500 transition hover:border-brand-400 hover:text-brand-600 dark:border-white/20 dark:text-ink-400">
        <Plus size={14} /> Mahsulot qo‘shish
      </button>

      {items.length > 0 && (
        <div className="mt-2.5 flex items-center justify-between border-t border-ink-100 pt-2.5 dark:border-white/10">
          <span className="text-[12.5px] font-semibold text-ink-500 dark:text-ink-400">
            {items.length} ta mahsulot — jami
          </span>
          <span className="text-[15px] font-extrabold tracking-tight">{fmtMoney(itemsTotal(items))}</span>
        </div>
      )}
    </div>
  );
}

/* ————————————————— Hamkor tanlash ————————————————— */

/**
 * Hamkor tanlash — chiplar to'plami, oxirida «Boshqa».
 *
 * Kuryer yo'lda turib pul ishlatadi, shuning uchun «avval hamkor qo'shish»
 * degan ikkinchi qadam bo'lmasligi kerak: ro'yxatdan bosadi, hamkor ro'yxatda
 * bo'lmasa «Boshqa» ni tanlab, izohda pul nimaga ketganini yozadi.
 *
 * TANLOV MAJBURIY. Bo'sh qoldirish «hamkorsiz» degani emas — u shunchaki
 * tanlanmagan holat. Aks holda hamkorni bosishni unutgan kuryer buni sezmay
 * qolardi va yozuv jimgina hamkorsiz saqlanardi.
 *
 * «Yangi» — ro'yxatning O'ZINI to'ldiradi, shuning uchun u faqat buxgalterda
 * ko'rinadi (`canManage`): hamkorlar ro'yxatini buxgalteriya yuritadi va har
 * kuryer o'zicha yozgan do'kon nomlari ro'yxatni ikkilantirib yubormasin.
 */
function PartnerPicker({ value, fresh, partners, onPick, onFresh, canManage = false }) {
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? partners.filter((p) => p.name.toLowerCase().includes(n)) : partners;
  }, [partners, q]);

  if (fresh.on) {
    return (
      <div className="space-y-2.5 rounded-xl border border-brand-300 bg-brand-50/50 p-3 dark:border-brand-500/40 dark:bg-brand-500/10">
        <div className="flex items-center gap-2">
          <input className="field !py-2 font-semibold" autoFocus value={fresh.name}
            onChange={(e) => onFresh({ ...fresh, name: e.target.value })}
            placeholder="Masalan: Bravo Mobile" />
          <button type="button" title="Bekor qilish" onClick={() => onFresh({ on: false, name: '', color: 'brand' })}
            className="shrink-0 rounded-lg p-2 text-ink-400 transition hover:bg-white hover:text-rose-600 dark:hover:bg-white/10">
            <X size={16} />
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(EXPENSE_COLORS).map(([k, v]) => (
            <button type="button" key={k} title={v.label} onClick={() => onFresh({ ...fresh, color: k })}
              className={`h-7 w-7 rounded-lg bg-gradient-to-br ${v.bar} transition
                ${fresh.color === k ? 'ring-2 ring-ink-900 ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-ink-900' : 'opacity-60 hover:opacity-100'}`} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-ink-200 p-2.5 dark:border-white/10">
      {partners.length > 8 && (
        <div className="relative mb-2">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
          <input className="field !py-2 pl-9 !text-[13px]" placeholder="Hamkor qidirish…"
            value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      )}
      <div className="flex max-h-[190px] flex-wrap gap-1.5 overflow-y-auto">
        {list.map((p) => {
          const on = String(p.id) === String(value);
          const col = partnerColor(p.color);
          return (
            <button type="button" key={p.id} onClick={() => onPick(on ? '' : String(p.id))}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[13px] font-semibold transition
                ${on ? `border-transparent bg-gradient-to-r text-white shadow-lg ${col.bar}`
                  : 'border-ink-200 text-ink-600 hover:bg-ink-50 dark:border-white/10 dark:text-ink-300 dark:hover:bg-white/5'}`}>
              {on ? <CheckCircle2 size={13} /> : <span className={`h-1.5 w-1.5 rounded-full ${col.dot}`} />}
              {p.name}
            </button>
          );
        })}
        {canManage && (
          <button type="button" onClick={() => onFresh({ on: true, name: q.trim(), color: 'brand' })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-ink-300 px-3 py-2 text-[13px] font-semibold text-ink-500 transition hover:border-brand-400 hover:text-brand-600 dark:border-white/20 dark:text-ink-400">
            <Plus size={14} /> Yangi
          </button>
        )}
      </div>
      {!partners.length && (
        <p className="px-1 py-2 text-[12.5px] text-ink-400">
          {canManage
            ? 'Hali hamkor yo‘q — «Yangi» tugmasi bilan birinchisini yozing.'
            : 'Hamkorlar ro‘yxati hali to‘ldirilmagan — yuqorida «Boshqa xarajat» ni tanlab, izohda yozing.'}
        </p>
      )}
    </div>
  );
}

/* ————————————————— Cho'ntak tanlash ————————————————— */

const MethodPicker = ({ value, onChange }) => (
  <div className="grid grid-cols-2 gap-2">
    {METHOD_ORDER.map((k) => {
      const m = methodOf(k);
      const Icon = m.icon;
      const on = value === k;
      return (
        <button type="button" key={k} onClick={() => onChange(k)}
          className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-[13.5px] font-bold transition
            ${on ? `border-transparent bg-gradient-to-r text-white shadow-lg ${m.bar}`
              : 'border-ink-200 text-ink-600 hover:bg-ink-50 dark:border-white/10 dark:text-ink-300 dark:hover:bg-white/5'}`}>
          <Icon size={16} /> {m.label}
        </button>
      );
    })}
  </div>
);

/* ————————————————— Xarajat / tushum formasi ————————————————— */

/**
 * Kuryer o'zi yozadigan ikki xil yozuv:
 *   xarajat — «Pulni ishlatish»: hamkorga to'lov yoki boshqa xarajat;
 *   tushum  — tezkor zakazda mijozdan olingan pul (balansga qo'shiladi).
 *
 * Buxgalter ham xuddi shu forma bilan boshqa kuryer nomidan yoza oladi.
 *
 * MAYDONLAR TARTIBI xarajatda ataylab shunday: avval PUL KIMGA ketdi (hamkorga
 * yoki boshqa xarajatga, hamkor bo'lsa — qaysi biri), keyin QANCHA, keyin
 * NIMAGA (izoh). Kuryer telefonda, ko'pincha yo'lda turib to'ldiradi —
 * savollar shu ketma-ketlikda tug'iladi.
 *
 * Xarajatning IKKI bo'lagi (`EXPENSE_TARGETS`): «Hamkorga» — hamkor ro'yxatdan
 * tanlanishi SHART; «Boshqa xarajat» — hamkor yo'q, izoh MAJBURIY (server ham
 * tekshiradi: `noteRequired`). Bo'lak alohida saqlanmaydi — `partner_id` dan chiqadi.
 */
export function EntryModal({ courier, item, defaultKind, period, partners, canManage = false, onClose, onSaved }) {
  const toast = useToast();
  const editing = Boolean(item);
  const [kind, setKind] = useState(item?.kind || defaultKind || 'xarajat');
  const [form, setForm] = useState(() => ({
    amount: item?.amount || 0,
    method: item?.method || 'naqd',
    partner_id: item?.partner_id ? String(item.partner_id) : '',
    note: item?.note || '',
    entry_date: item?.entry_date ? String(item.entry_date).slice(0, 10) : todayInput(),
  }));
  // Tahrirlashda yozuvning o'z bo'lagi ochiladi. Yangi yozuvda — «Hamkorga»,
  // lekin hamkorlar ro'yxati bo'sh va kuryer uni to'ldira olmasa — «Boshqa».
  const [target, setTarget] = useState(() => (item
    ? targetOf(item)
    : (partners.length || canManage ? 'hamkor' : 'boshqa')));
  const [items, setItems] = useState(() => (item?.items || []).map((i) => ({ name: i.name, qty: i.qty, price: i.price })));
  const [fresh, setFresh] = useState({ on: false, name: '', color: 'brand' });
  const [busy, setBusy] = useState(false);

  // Yangi yozuvda sana — joriy oy bo'lsa bugun, o'tgan oy tanlangan bo'lsa o'sha oyning 1-kuni
  useEffect(() => {
    if (editing) return;
    const today = todayInput();
    setForm((f) => ({ ...f, entry_date: today.startsWith(period) ? today : `${period}-01` }));
  }, [editing, period]);

  const withItems = kind === 'xarajat' && items.length > 0;
  const amount = withItems ? itemsTotal(items) : form.amount;
  const k = kindOf(kind);

  const toPartner = kind === 'xarajat' && target === 'hamkor';
  const newPartner = toPartner && fresh.on;
  // «Boshqa xarajat» da pul qayerga ketgani faqat izohdan ma'lum bo'ladi
  const needNote = kind === 'xarajat' && target === 'boshqa';

  const save = async () => {
    if (toPartner && !newPartner && !form.partner_id) return toast.error('Hamkorni tanlang');
    if (amount <= 0) return toast.error(withItems ? 'Mahsulot narxlarini kiriting' : 'Summani kiriting');
    if (needNote && !form.note.trim())
      return toast.error('Boshqa xarajat — izohda pul nimaga ishlatilganini yozing');
    if (newPartner && !fresh.name.trim()) return toast.error('Yangi hamkor nomini yozing');
    if (withItems && items.some((i) => !i.name.trim())) return toast.error('Mahsulot nomini yozing');

    setBusy(true);
    try {
      const body = {
        kind,
        amount: form.amount,
        method: form.method,
        note: form.note,
        entry_date: form.entry_date,
        ...(kind === 'xarajat' ? {
          items,
          ...(newPartner
            ? { partner_name: fresh.name.trim(), partner_color: fresh.color }
            : { partner_id: toPartner ? Number(form.partner_id) : null, partner_name: '' }),
        } : {}),
      };
      if (editing) await api.put(`/courier/entries/${item.id}`, body);
      else await api.post(`/courier/${courier.id}/entries`, body);
      toast.success(editing ? 'Yozuv yangilandi' : `${k.short} yozildi`);
      onSaved(); onClose();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  const picked = partners.find((p) => String(p.id) === String(form.partner_id));
  const whom = !toPartner
    ? (form.note.trim() || 'Boshqa xarajat')
    : newPartner ? (fresh.name.trim() || 'Yangi hamkor') : (picked?.name || 'Hamkor');
  const after = (Number(courier?.balance) || 0) + k.sign * amount;

  return (
    <Modal open onClose={onClose}
      title={editing ? `${k.label}ni tahrirlash` : k.action}
      subtitle={courier ? `${courier.full_name} • ${periodLabel(period)}` : periodLabel(period)}
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Bekor qilish</button>
        <button className="btn-primary" onClick={save} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Saqlash
        </button>
      </>}>
      <div className="space-y-4">
        {/* Tur — faqat yangi yozuvda almashadi. Mavjud yozuvning turini
            o'zgartirish butunlay boshqa amal bo'lardi (server ham ruxsat bermaydi). */}
        {!editing && (
          <div className="grid grid-cols-2 gap-2">
            {['xarajat', 'tushum'].map((key) => {
              const t = COURIER_KINDS[key];
              const Icon = t.icon;
              const on = kind === key;
              return (
                <button type="button" key={key} onClick={() => setKind(key)}
                  className={`rounded-xl border px-3 py-3 text-left transition
                    ${on ? `border-transparent bg-gradient-to-r text-white shadow-lg ${t.bar}`
                      : 'border-ink-200 hover:bg-ink-50 dark:border-white/10 dark:hover:bg-white/5'}`}>
                  <span className="flex items-center gap-1.5 text-[13.5px] font-bold">
                    <Icon size={15} /> {t.short}
                  </span>
                  <span className={`mt-0.5 block text-[11.5px] leading-snug ${on ? 'text-white/75' : 'text-ink-400'}`}>
                    {t.hint}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Xarajatda birinchi savol — pul KIMGA ketdi: hamkorgami yoki boshqa xarajatgami */}
        {kind === 'xarajat' && (
          <Field label="Xarajat turi">
            <div className="grid grid-cols-2 gap-2">
              {TARGET_ORDER.map((key) => {
                const t = EXPENSE_TARGETS[key];
                const Icon = t.icon;
                const on = target === key;
                return (
                  <button type="button" key={key} onClick={() => setTarget(key)}
                    className={`rounded-xl border px-3 py-2.5 text-left transition
                      ${on ? `border-transparent bg-gradient-to-r text-white shadow-lg ${t.bar}`
                        : 'border-ink-200 hover:bg-ink-50 dark:border-white/10 dark:hover:bg-white/5'}`}>
                    <span className="flex items-center gap-1.5 text-[13.5px] font-bold">
                      <Icon size={15} /> {t.short}
                    </span>
                    <span className={`mt-0.5 block text-[11.5px] leading-snug ${on ? 'text-white/75' : 'text-ink-400'}`}>
                      {t.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </Field>
        )}

        {toPartner && (
          <Field label="Hamkor"
            hint={fresh.on
              ? 'Yangi hamkor saqlanadi va keyingi safar ro‘yxatdan tanlanadi.'
              : 'Ro‘yxatdan tanlang. Hamkor ro‘yxatda bo‘lmasa — «Boshqa xarajat» ni tanlang va izohda yozing.'}>
            <PartnerPicker value={form.partner_id} fresh={fresh} partners={partners} canManage={canManage}
              onPick={(v) => setForm((f) => ({ ...f, partner_id: v }))} onFresh={setFresh} />
          </Field>
        )}

        <Field label="Summa"
          hint={withItems ? 'Mahsulotlar ro‘yxatidan hisoblanmoqda — qo‘lda kiritish shart emas' : undefined}>
          {withItems ? (
            <div className="flex items-center justify-between rounded-xl border border-ink-200 bg-ink-50 px-3.5 py-2.5 dark:border-white/10 dark:bg-white/[.03]">
              <span className="text-[12.5px] font-semibold text-ink-500 dark:text-ink-400">
                {items.length} ta mahsulot bo‘yicha
              </span>
              <span className="text-[17px] font-extrabold tracking-tight">{fmtMoney(amount)}</span>
            </div>
          ) : (
            <MoneyInput value={form.amount} autoFocus className="text-[17px]"
              onChange={(v) => setForm((f) => ({ ...f, amount: v }))} />
          )}
        </Field>

        {/* Izoh — odatda ixtiyoriy, «Boshqa xarajat» da MAJBURIY: pul qayerga
            ketgani boshqa hech qayerda yozilmay qoladi (server ham tekshiradi). */}
        <Field label={needNote ? 'Izoh — majburiy' : 'Izoh'}
          hint={needNote
            ? 'Pul nimaga ishlatilganini yozing — bu yozuvdagi yagona izoh bo‘lib qoladi.'
            : 'Ixtiyoriy — nima olingani yoki qanday xarajat ekani'}>
          <input className={`field ${needNote && !form.note.trim() ? 'border-amber-400 dark:border-amber-500/60' : ''}`}
            value={form.note}
            placeholder={needNote ? 'Masalan: yo‘l kirasi' : 'Masalan: 10 ta g‘alofka'}
            onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
        </Field>

        {kind === 'xarajat' && (
          <Field label="Olingan mahsulotlar"
            hint="Ixtiyoriy. To‘ldirilsa summa aynan shu ro‘yxatdan hisoblanadi.">
            <ItemsEditor items={items} onChange={setItems} />
          </Field>
        )}

        <Field label="Qaysi puldan"
          hint={kind === 'tushum' ? 'Mijozdan olingan pul qaysi ko‘rinishda' : 'Xarid qaysi puldan to‘landi'}>
          <MethodPicker value={form.method} onChange={(v) => setForm((f) => ({ ...f, method: v }))} />
        </Field>

        <Field label="Sana" hint="Yozuv qaysi kunga tushishini shu sana belgilaydi">
          <input type="date" className="field" value={form.entry_date}
            onChange={(e) => setForm((f) => ({ ...f, entry_date: e.target.value }))} />
        </Field>

        {/* Balans qanday o'zgarishini OLDINDAN ko'rsatamiz — saqlagandan keyin
            «nega bunday bo'ldi?» degan savol tug'ilmasin */}
        {amount > 0 && courier && !editing && (
          <div className="flex items-start gap-2.5 rounded-xl bg-ink-50 px-3.5 py-3 dark:bg-white/[.03]">
            <Info size={15} className="mt-0.5 shrink-0 text-ink-400" />
            <p className="text-[12.5px] leading-relaxed text-ink-600 dark:text-ink-300">
              {kind === 'xarajat' ? (
                <>
                  <b>{whom}</b> uchun <b>{fmtMoney(amount)}</b>{' '}
                  ({methodOf(form.method).label.toLowerCase()}) ishlatildi.
                </>
              ) : (
                <>Tezkor zakazdan <b>{fmtMoney(amount)}</b> kuryer qo‘lida qoldi.</>
              )}{' '}
              Balans: <b className="tabular-nums">{fmtNum(courier.balance)}</b> →{' '}
              <b className={`tabular-nums ${after < 0 ? 'text-rose-600 dark:text-rose-400' : ''}`}>{fmtNum(after)}</b>
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}

/* ————————————————— Balans berish / pul olish ————————————————— */

/**
 * Pulni qo'lma-qo'l topshirish.
 *
 * `berildi` balansni oshiradi — buni FAQAT buxgalter yozadi (kuryer o'ziga
 * o'zi pul yozib qo'ymasin). `qaytardi` esa kamaytiradi va uni ikkala tomon
 * ham yoza oladi: buxgalter pulni qabul qilganda, KURYER o'zi topshirganda
 * (`selfMode`). Ikkalasida ham ikkinchi tomonga bildirishnoma ketadi (server).
 */
export function HandoverModal({ kind, courier, couriers = [], period, selfMode = false, onClose, onSaved }) {
  const toast = useToast();
  const k = kindOf(kind);
  const Icon = k.icon;
  const [userId, setUserId] = useState(courier ? String(courier.id) : '');
  const [form, setForm] = useState({ amount: 0, method: 'naqd', note: '', entry_date: todayInput(), entry_time: nowTimeInput() });
  const [busy, setBusy] = useState(false);

  const target = couriers.find((c) => String(c.id) === String(userId)) || courier || null;
  const pocket = Number(target?.[form.method]) || 0;
  const after = (Number(target?.balance) || 0) + k.sign * form.amount;
  const pocketAfter = pocket + k.sign * form.amount;

  const save = async () => {
    if (!userId) return toast.error('Kuryerni tanlang');
    if (form.amount <= 0) return toast.error('Summani kiriting');
    setBusy(true);
    try {
      await api.post(`/courier/${userId}/entries`, { kind, ...form });
      toast.success(kind === 'berildi'
        ? 'Balans to‘ldirildi'
        : (selfMode ? 'Pul topshirildi — buxgalteriyaga xabar ketdi' : 'Pul qabul qilindi'));
      onSaved(); onClose();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} title={k.action}
      subtitle={selfMode ? 'Buxgalteriyaga topshirilgan pul balansingizdan yechiladi' : k.hint}
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Bekor qilish</button>
        <button className="btn-primary" onClick={save} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Icon size={16} />} Saqlash
        </button>
      </>}>
      <div className="space-y-4">
        {couriers.length > 0 && (
          <Field label="Kuryer">
            <UserPicker value={userId} onChange={(v) => setUserId(String(v || ''))}
              users={couriers} allowEmpty={false} placeholder="Kuryerni tanlang" />
          </Field>
        )}

        {target && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-ink-200 p-3 dark:border-white/10">
            <Avatar name={target.full_name} src={target.avatar} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-bold">{target.full_name}</p>
              <p className="text-[11.5px] text-ink-400">Hozirgi balans</p>
            </div>
            <div className="text-right">
              <p className={`text-[16px] font-extrabold tabular-nums ${target.balance < 0 ? 'text-rose-600 dark:text-rose-400' : ''}`}>
                {fmtNum(target.balance)}
              </p>
              <p className="text-[11px] text-ink-400 tabular-nums">
                karta {fmtNum(target.karta)} • naqd {fmtNum(target.naqd)}
              </p>
            </div>
          </div>
        )}

        <Field label="Qaysi puldan"
          hint={kind === 'berildi'
            ? 'Kartaga o‘tkazildimi yoki naqd berildimi'
            : (selfMode ? 'Nimani topshirdingiz' : 'Kuryerdan nima olindi')}>
          <MethodPicker value={form.method} onChange={(v) => setForm((f) => ({ ...f, method: v }))} />
        </Field>

        <Field label="Summa">
          <MoneyInput value={form.amount} autoFocus className="text-[17px]"
            onChange={(v) => setForm((f) => ({ ...f, amount: v }))} />
          {/* Pulni qaytarib olishda odatda cho'ntakdagi hamma pul olinadi —
              buxgalter uni qo'lda terib o'tirmasin */}
          {kind === 'qaytardi' && pocket > 0 && form.amount !== pocket && (
            <button type="button" onClick={() => setForm((f) => ({ ...f, amount: pocket }))}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-ink-100 px-2.5 py-1.5 text-[12px] font-semibold text-ink-600 transition hover:bg-ink-200 dark:bg-white/5 dark:text-ink-300 dark:hover:bg-white/10">
              <Wallet size={13} /> Hammasi: {fmtNum(pocket)}
            </button>
          )}
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Sana">
            <input type="date" className="field" value={form.entry_date}
              onChange={(e) => setForm((f) => ({ ...f, entry_date: e.target.value }))} />
          </Field>
          <Field label="Soat">
            <input type="time" className="field" value={form.entry_time}
              onChange={(e) => setForm((f) => ({ ...f, entry_time: e.target.value }))} />
          </Field>
        </div>

        <Field label="Izoh" hint="Ixtiyoriy">
          <input className="field" value={form.note}
            placeholder={kind === 'berildi' ? 'Kunlik balans' : 'Kechki hisob'}
            onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
        </Field>

        {form.amount > 0 && target && (
          <div className={`flex items-start gap-2.5 rounded-xl px-3.5 py-3
            ${pocketAfter < 0 ? 'bg-amber-50 dark:bg-amber-500/10' : 'bg-ink-50 dark:bg-white/[.03]'}`}>
            {pocketAfter < 0
              ? <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-600" />
              : <Info size={15} className="mt-0.5 shrink-0 text-ink-400" />}
            <p className="text-[12.5px] leading-relaxed text-ink-600 dark:text-ink-300">
              {methodOf(form.method).label}: <b className="tabular-nums">{fmtNum(pocket)}</b> →{' '}
              <b className="tabular-nums">{fmtNum(pocketAfter)}</b>. Umumiy balans{' '}
              <b className="tabular-nums">{fmtNum(target.balance)}</b> →{' '}
              <b className={`tabular-nums ${after < 0 ? 'text-rose-600 dark:text-rose-400' : ''}`}>{fmtNum(after)}</b>.
              {pocketAfter < 0 && (
                <> <br /><b>Diqqat:</b> bu cho‘ntakda {selfMode ? 'sizda' : 'kuryerda'} shuncha pul
                  yo‘q — hisob manfiyga tushadi.</>
              )}
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}

/* ————————————————— Tarix qatori ————————————————— */

/**
 * To'lov tarixidagi bitta qator.
 *
 * Mahsulotlar biriktirilgan bo'lsa ular yig'ilgan holda turadi va bosilganda
 * ochiladi — ro'yxat uzun xaridlar tufayli o'qib bo'lmas holga kelmasin.
 */
export function EntryRow({ e, showCourier = false, canEdit = false, onEdit, onDelete }) {
  const [open, setOpen] = useState(false);
  const k = kindOf(e.kind);
  const Icon = k.icon;

  return (
    <li className="px-4 py-3 transition hover:bg-ink-50/70 dark:hover:bg-white/[.03] sm:px-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${k.chip}`}>
          <Icon size={16} />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {showCourier && e.courier_name && (
              <span className="flex items-center gap-1 text-[12.5px] font-bold">
                <Avatar name={e.courier_name} src={e.courier_avatar} size="xs" />
                {e.courier_name}
              </span>
            )}
            {e.kind !== 'xarajat' ? <KindTag kind={e.kind} />
              : e.partner_id ? <PartnerTag name={e.partner_name} color={e.partner_color} />
                : <TargetTag target="boshqa" />}
            <MethodTag method={e.method} />
            <span className="flex items-center gap-1 text-[11.5px] font-semibold text-ink-400">
              <CalendarDays size={11} />{fmtShort(e.entry_date)}
            </span>
            {/* Soat — yozuvda tanlangani (`entry_time`). Eski yozuvlarda u yo'q,
                ular uchun soat KIRITILGAN vaqtdan olinadi (`created_at`). */}
            <span className="flex items-center gap-1 text-[11.5px] font-semibold text-ink-400"
              title={e.entry_time ? 'Tanlangan soat' : 'Yozuv kiritilgan vaqt'}>
              <Clock size={11} />{e.entry_time || fmtHm(e.created_at)}
            </span>
          </div>

          {e.note && <p className="mt-1 truncate text-[13px] text-ink-600 dark:text-ink-300">{e.note}</p>}

          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-ink-400">
            {e.kind === 'xarajat' && e.partner_id && <span>{EXPENSE_TARGETS.hamkor.row}</span>}
            {e.author_name && <span>Kiritdi: {e.author_name}</span>}
          </p>

          {e.items?.length > 0 && (
            <button type="button" onClick={() => setOpen((o) => !o)}
              className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-ink-100 px-2 py-1 text-[11.5px] font-semibold text-ink-600 transition hover:bg-ink-200 dark:bg-white/5 dark:text-ink-300 dark:hover:bg-white/10">
              <Package size={12} /> {e.items.length} ta mahsulot
              <ChevronDown size={12} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>

        <Signed kind={e.kind} amount={e.amount} className="shrink-0 text-[15px]" />

        {canEdit && (
          <div className="flex shrink-0 gap-1">
            <button onClick={onEdit} title="Tahrirlash"
              className="rounded-lg p-1.5 text-ink-400 transition hover:bg-ink-100 hover:text-brand-600 dark:hover:bg-white/10">
              <Pencil size={15} />
            </button>
            <button onClick={onDelete} title="O‘chirish"
              className="rounded-lg p-1.5 text-ink-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
              <Trash2 size={15} />
            </button>
          </div>
        )}
      </div>

      {open && e.items?.length > 0 && (
        <ul className="mt-2.5 animate-fade-up space-y-1 rounded-xl bg-ink-50 p-3 dark:bg-white/[.03]">
          {e.items.map((it) => (
            <li key={it.id} className="flex items-center gap-2 text-[12.5px]">
              <span className="min-w-0 flex-1 truncate font-semibold">{it.name}</span>
              <span className="shrink-0 text-ink-400 tabular-nums">{it.qty} × {fmtNum(it.price)}</span>
              <span className="w-[84px] shrink-0 text-right font-extrabold tabular-nums">{fmtNum(it.qty * it.price)}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

/** Tarixdagi kun ajratgichi */
export const DayLine = ({ date }) => (
  <li className="sticky top-16 z-[1] flex items-center gap-3 bg-white/90 px-4 py-1.5 backdrop-blur dark:bg-ink-900/90 sm:px-5">
    <span className="h-px flex-1 bg-ink-100 dark:bg-white/10" />
    <span className="chip bg-ink-100 text-ink-500 dark:bg-white/5 dark:text-ink-400">{fmtShort(date)}</span>
    <span className="h-px flex-1 bg-ink-100 dark:bg-white/10" />
  </li>
);

/** Kuryer kartasi — buxgalterning ro'yxatida */
export function CourierCard({ c, onGive, onTake, onOpen }) {
  const state = balanceTone(c.balance);
  const tones = {
    emerald: 'text-emerald-600 dark:text-emerald-400',
    rose: 'text-rose-600 dark:text-rose-400',
    ink: 'text-ink-400',
  };
  return (
    <article className="card group p-4 transition hover:shadow-lift">
      <button type="button" onClick={onOpen} className="flex w-full items-center gap-3 text-left">
        <Avatar name={c.full_name} src={c.avatar} size="md" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold tracking-tight">{c.full_name}</p>
          <p className="truncate text-[12px] text-ink-400">{c.position || 'Kuryer'}</p>
        </div>
        {!c.in_dept && (
          <span className="chip shrink-0 bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
            title="Kuryerlar bo‘limidan chiqarilgan, lekin hisobi ochiq">
            <AlertTriangle size={11} /> Bo‘limda emas
          </span>
        )}
      </button>

      <button type="button" onClick={onOpen}
        className="mt-3 block w-full rounded-2xl border border-ink-100 p-3 text-left transition hover:border-brand-300 dark:border-white/10">
        <p className="text-[10.5px] font-semibold uppercase tracking-wide text-ink-400">{state.label}</p>
        <p className={`text-[24px] font-extrabold leading-tight tracking-tight tabular-nums ${tones[state.tone]}`}>
          {fmtNum(c.balance)}
        </p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {METHOD_ORDER.map((m) => (
            <span key={m} className={`chip ${methodOf(m).chip} tabular-nums`}>
              {methodOf(m).short}: {fmtNum(c[m])}
            </span>
          ))}
        </div>
      </button>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button onClick={onGive} className="btn bg-emerald-600 text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-700 !py-2 !text-[12.5px]">
          <Plus size={14} /> Balans berish
        </button>
        <button onClick={onTake} className="btn-outline !py-2 !text-[12.5px]">
          <Wallet size={14} /> Pul olish
        </button>
      </div>

      {/* Nechta tezkor zakaz topshirgani — summaning yonidagi ikkinchi savol.
          Qator NOL bo'lganda ham chiziladi: «0 ta» degan javob «bu kuryerda
          sanoq yuritilmaydi» dan butunlay boshqa gap. Yonida jami turadi —
          oylik raqam kuryerning shu oyini, jami esa umumiy hissasini aytadi. */}
      <p className="mt-2.5 flex items-center gap-1.5 text-[11.5px] font-semibold text-brand-600 dark:text-brand-400">
        <ArrowDownToLine size={12} className="shrink-0" />
        Tezkor zakaz: {fmtNum(c.month?.counts?.tushum || 0)} ta
        <span className="font-medium text-ink-400">
          / jami {fmtNum(orderStat(c.orders, 'umumiy').count)} ta
        </span>
        <span className="ml-auto tabular-nums">{fmtNum(c.month?.tushum || 0)}</span>
      </p>

      {c.last_date && (
        <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-ink-400">
          <CalendarDays size={11} /> Oxirgi harakat: {fmtShort(c.last_date)}
          <span className="ml-auto">{c.entries_count} ta yozuv</span>
        </p>
      )}
    </article>
  );
}

/* ————————————————— Kuryerlar ro'yxati ————————————————— */

/**
 * Kuryerlarni boshqarish — qo'shish va ro'yxatdan chiqarish.
 *
 * Kuryer alohida ROL EMAS: u «Kuryer hisobi» belgisi qo'yilgan bo'limning
 * a'zosi. Shuning uchun bu oyna yangi ma'lumot yaratmaydi — o'sha bo'lim
 * a'zoligini o'zgartiradi (`POST`/`DELETE /api/courier/staff`), xuddi
 * `/bolimlar` dagi «A'zolar» ro'yxati kabi. Farqi shundaki, bu yerga
 * BUXGALTER ham kira oladi va hisobni yuritayotgan sahifasidan chiqmaydi:
 * kim pul berayotgan bo'lsa, kimga berilishini ham o'sha belgilaydi.
 *
 * Bo'limdan chiqarish YOZUVLARNI o'chirmaydi — qo'lida pul qolgan odam
 * ro'yxatda «Bo'limda emas» belgisi bilan turaveradi. Shu sababli chiqarishdan
 * oldin uning balansi ko'rsatiladi va «avval pulni olish» taklif qilinadi.
 */
export function CouriersModal({ isAdmin, onClose, onChanged, onTake }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [deptId, setDeptId] = useState('');
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const res = await api.get('/courier/staff');
      setData(res);
      setDeptId((cur) => cur || String(res.departments[0]?.id || ''));
    } catch (e) { toast.error(e.message); onClose(); }
  };
  useEffect(() => { load(); }, []);

  const depts = data?.departments || [];
  // Yangi kuryer aynan shu bo'limga tushadi (bittasi bo'lsa — o'zi)
  const target = depts.find((d) => String(d.id) === String(deptId)) || depts[0] || null;
  // Kuryerlar uchun toza (moliya bo'lmagan) bo'lim bormi
  const clean = depts.find((d) => !d.finance) || null;

  // Qidiruv ism va lavozim bo'yicha — ro'yxat uzun bo'lsa ham kerakli odam tez topilsin
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    const all = data?.candidates || [];
    return n
      ? all.filter((u) => `${u.full_name} ${u.position || ''} ${deptLabel(u)}`.toLowerCase().includes(n))
      : all;
  }, [data, q]);

  const add = async (u) => {
    setBusy(true);
    try {
      await api.post('/courier/staff', { user_id: u.id, department_id: deptId ? Number(deptId) : null });
      toast.success(`${u.full_name} kuryerlar ro‘yxatiga qo‘shildi`);
      setQ(''); setAdding(false);
      await load(); onChanged();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  const remove = async () => {
    setBusy(true);
    try {
      const res = await api.del(`/courier/staff/${del.id}`);
      toast.success(res.balance
        ? `${del.full_name} ro‘yxatdan chiqarildi — qo‘lida ${fmtMoney(res.balance)} qoldi`
        : `${del.full_name} ro‘yxatdan chiqarildi`);
      setDel(null);
      await load(); onChanged();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  /**
   * Kuryerlar uchun alohida bo'lim — birinchi qadam shu yerning o'zida qilinadi.
   * `/bolimlar` faqat adminda ochiladi, shuning uchun tugma ham unga ko'rinadi.
   */
  const createDept = async () => {
    setBusy(true);
    try {
      const d = await api.post('/departments', {
        name: 'Kuryerlar', description: 'Kuryerlar va ularning balansi', courier: true,
      });
      toast.success('«Kuryerlar» bo‘limi ochildi — endi kuryerlar shu yerga qo‘shiladi');
      setDeptId(String(d.id));
      await load(); onChanged();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  /**
   * Moliya bo'limidan «Kuryer hisobi» belgisini olib tashlash.
   *
   * Ikkala belgi bitta bo'limda turganda buxgalter ham kuryer bo'lib qoladi va
   * unga qo'shilgan kuryer Chiqimlarni ko'radi. Alohida kuryerlar bo'limi
   * ochilgandan keyin bu belgi shu yerdan yechiladi — `/bolimlar` ga borish
   * shart emas. Boshqa maydonlar tegilmaydi (server qolganini o'zida qoldiradi).
   */
  const unmarkDept = async (d) => {
    setBusy(true);
    try {
      await api.put(`/departments/${d.id}`, { courier: false });
      toast.success(`«${d.name}» endi kuryerlar bo‘limi emas`);
      setDeptId('');
      await load(); onChanged();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} title="Kuryerlar"
      subtitle={data
        ? `${data.couriers.length} ta kuryer${depts.length ? ` • ${depts.map((d) => d.name).join(', ')}` : ''}`
        : 'Yuklanmoqda…'}
      footer={<button className="btn-ghost" onClick={onClose}>Yopish</button>}>
      {!data ? (
        <div className="py-12 text-center"><Loader2 size={24} className="mx-auto animate-spin text-brand-500" /></div>
      ) : (
        <div className="space-y-3">
          {depts.length === 0 && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 dark:border-amber-500/30 dark:bg-amber-500/10">
              <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-bold text-amber-800 dark:text-amber-200">Kuryerlar bo‘limi belgilanmagan</p>
                <p className="mt-1 text-[12px] leading-relaxed text-amber-700/90 dark:text-amber-200/80">
                  Kuryer alohida rol emas — hamyon «Kuryer hisobi» belgisi qo‘yilgan
                  bo‘lim a’zolarida ochiladi.
                  {isAdmin
                    ? ' Hozircha bunday bo‘lim yo‘q, uni shu yerning o‘zida ochish mumkin.'
                    : ' Buni admin «Bo‘limlar» bo‘limida belgilaydi.'}
                </p>
                {isAdmin && (
                  <button className="btn-primary mt-2.5 !py-1.5 !text-[12.5px]" onClick={createDept} disabled={busy}>
                    {busy ? <Loader2 size={14} className="animate-spin" /> : <Building2 size={14} />}
                    «Kuryerlar» bo‘limini ochish
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Moliya va kuryer belgisi BITTA bo'limda — kuryer buxgalter huquqini
              olib qo'yadi. Chalkashlikni shu yerdayoq to'g'irlash mumkin. */}
          {target?.finance && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 dark:border-amber-500/30 dark:bg-amber-500/10">
              <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-bold text-amber-800 dark:text-amber-200">
                  «{target.name}» — ayni paytda moliya bo‘limi
                </p>
                <p className="mt-1 text-[12px] leading-relaxed text-amber-700/90 dark:text-amber-200/80">
                  Unga qo‘shilgan kuryer <b>Chiqimlarni</b> ham ko‘radi va <b>barcha
                  kuryerlarning</b> balansini boshqaradi — chunki bu bo‘lim a’zosi
                  buxgalter hisoblanadi. Kuryerlar uchun alohida bo‘lim ochilgani ma’qul.
                  {clean && ` Toza bo‘lim bor: «${clean.name}» — yangi kuryerlarni o‘shanga qo‘shing.`}
                </p>
                {isAdmin && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {!clean && (
                      <button className="btn-primary !py-1.5 !text-[12.5px]" onClick={createDept} disabled={busy}>
                        {busy ? <Loader2 size={14} className="animate-spin" /> : <Building2 size={14} />}
                        «Kuryerlar» bo‘limini ochish
                      </button>
                    )}
                    {clean && (
                      <button className="btn-outline !py-1.5 !text-[12.5px]" onClick={() => unmarkDept(target)} disabled={busy}>
                        {busy ? <Loader2 size={14} className="animate-spin" /> : <X size={14} />}
                        «{target.name}»dan kuryer belgisini olish
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Bo'lim bir nechta bo'lsa — yangi kuryer qaysi biriga tushishi so'raladi */}
          {depts.length > 1 && (
            <Field label="Yangi kuryer qaysi bo‘limga qo‘shilsin">
              <select className="field" value={deptId} onChange={(e) => setDeptId(e.target.value)}>
                {depts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} — {d.members} a’zo{d.finance ? ' (moliya bo‘limi)' : ''}
                  </option>
                ))}
              </select>
            </Field>
          )}

          {depts.length > 0 && (adding ? (
            <div className="space-y-2.5 rounded-xl border border-brand-300 bg-brand-50/50 p-3 dark:border-brand-500/40 dark:bg-brand-500/10">
              <div className="flex items-center gap-2">
                <div className="relative min-w-0 flex-1">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
                  <input autoFocus className="field !py-2 pl-9 !text-[13px]" placeholder="Ism yoki lavozim…"
                    value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
                <button type="button" title="Bekor qilish" onClick={() => { setAdding(false); setQ(''); }}
                  className="shrink-0 rounded-lg p-2 text-ink-400 transition hover:bg-white hover:text-rose-600 dark:hover:bg-white/10">
                  <X size={16} />
                </button>
              </div>

              <div className="max-h-[280px] space-y-1 overflow-y-auto">
                {list.map((u) => (
                  <button type="button" key={u.id} disabled={busy} onClick={() => add(u)}
                    className="flex w-full items-center gap-3 rounded-xl bg-white px-2.5 py-2 text-left transition
                      hover:bg-brand-50 disabled:opacity-50 dark:bg-white/5 dark:hover:bg-white/10">
                    <Avatar name={u.full_name} src={u.avatar} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-bold">{u.full_name}</span>
                      <span className="block truncate text-[11.5px] text-ink-400">
                        {[u.position, deptLabel(u)].filter(Boolean).join(' • ') || 'Bo‘limsiz'}
                      </span>
                    </span>
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-600 text-white">
                      <UserPlus size={15} />
                    </span>
                  </button>
                ))}
                {list.length === 0 && (
                  <p className="px-2 py-6 text-center text-[12.5px] text-ink-400">
                    {data.candidates.length
                      ? 'Bunday xodim topilmadi'
                      : 'Barcha faol xodimlar allaqachon kuryerlar ro‘yxatida'}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <button className="btn-outline w-full" onClick={() => setAdding(true)}>
              <UserPlus size={16} /> Yangi kuryer qo‘shish
            </button>
          ))}

          <ul className="divide-y divide-ink-100 dark:divide-white/10">
            {data.couriers.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-2.5">
                <Avatar name={c.full_name} src={c.avatar} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-[13.5px] font-bold">
                    <span className="truncate">{c.full_name}</span>
                    {!c.in_dept && (
                      <span className="chip shrink-0 bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300"
                        title="Bo‘limdan chiqarilgan, lekin hisobi ochiq">
                        <AlertTriangle size={10} /> Bo‘limda emas
                      </span>
                    )}
                  </p>
                  <p className="truncate text-[11.5px] text-ink-400">
                    {c.position || 'Kuryer'} • balans{' '}
                    <b className={`tabular-nums ${c.balance < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-ink-600 dark:text-ink-300'}`}>
                      {fmtNum(c.balance)}
                    </b>
                  </p>
                </div>
                {c.in_dept ? (
                  <button onClick={() => setDel(c)} title="Ro‘yxatdan chiqarish"
                    className="shrink-0 rounded-lg p-1.5 text-ink-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
                    <UserMinus size={16} />
                  </button>
                ) : (
                  <span className="shrink-0 text-[11px] text-ink-400">chiqarilgan</span>
                )}
              </li>
            ))}
          </ul>

          {data.couriers.length === 0 && depts.length > 0 && !adding && (
            <p className="py-6 text-center text-[13px] text-ink-400">
              Ro‘yxat bo‘sh — yuqoridagi tugma bilan birinchi kuryerni qo‘shing.
            </p>
          )}

          {del && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 dark:border-rose-500/30 dark:bg-rose-500/10">
              <p className="text-[13px] font-semibold text-rose-700 dark:text-rose-300">
                «{del.full_name}» kuryerlar ro‘yxatidan chiqarilsinmi?
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-rose-600/80 dark:text-rose-300/80">
                {del.balance !== 0 ? (
                  <>
                    Qo‘lida <b>{fmtMoney(del.balance)}</b> bor. Yozuvlari o‘chmaydi va hisobi
                    yopilmaydi — u ro‘yxatda «Bo‘limda emas» belgisi bilan turaveradi.
                    Avval pulni qabul qilib olganingiz ma’qul.
                  </>
                ) : (
                  <>
                    Hamyoni yopiladi va menyusidan «Balansim» yo‘qoladi. Yozuvlar tarixi qoladi,
                    xodimning o‘zi va boshqa bo‘limlardagi a’zoligi tegilmaydi.
                  </>
                )}
              </p>
              <div className="mt-2.5 flex flex-wrap justify-end gap-2">
                <button className="btn-ghost !py-1.5 !text-[12.5px]" onClick={() => setDel(null)}>Bekor</button>
                {del.balance !== 0 && onTake && (
                  <button className="btn-outline !py-1.5 !text-[12.5px]"
                    onClick={() => { const c = del; setDel(null); onClose(); onTake(c); }}>
                    <Wallet size={14} /> Avval pulni olish
                  </button>
                )}
                <button className="btn bg-rose-600 !py-1.5 text-white !text-[12.5px] hover:bg-rose-700"
                  onClick={remove} disabled={busy}>
                  {busy ? <Loader2 size={14} className="animate-spin" /> : <UserMinus size={14} />} Chiqarish
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

/**
 * Hamkor formasi — qo'shish va tahrirlash uchun bir xil.
 *
 * ATAYLAB modul darajasida turadi: komponent ichida e'lon qilinsa, har bir
 * harf yozilganda React uni YANGI tur deb hisoblab qayta yaratardi va
 * maydondan fokus uchib ketardi.
 */
function PartnerForm({ data, onData, onSubmit, onCancel, busy }) {
  return (
    <div className="space-y-2.5 rounded-xl border border-brand-300 bg-brand-50/50 p-3 dark:border-brand-500/40 dark:bg-brand-500/10">
      <input className="field !py-2 font-semibold" autoFocus value={data.name}
        onChange={(e) => onData({ ...data, name: e.target.value })} placeholder="Bravo Mobile" />
      <input className="field !py-2 !text-[13px]" value={data.phone || ''}
        onChange={(e) => onData({ ...data, phone: e.target.value })} placeholder="Telefon — ixtiyoriy" />
      <div className="flex flex-wrap gap-1.5">
        {Object.entries(EXPENSE_COLORS).map(([k, v]) => (
          <button type="button" key={k} title={v.label} onClick={() => onData({ ...data, color: k })}
            className={`h-7 w-7 rounded-lg bg-gradient-to-br ${v.bar} transition
              ${data.color === k ? 'ring-2 ring-ink-900 ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-ink-900' : 'opacity-60 hover:opacity-100'}`} />
        ))}
      </div>
      <div className="flex justify-end gap-2">
        <button className="btn-ghost !py-1.5 !text-[12.5px]" onClick={onCancel}>Bekor</button>
        <button className="btn-primary !py-1.5 !text-[12.5px]" onClick={onSubmit} disabled={busy}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Saqlash
        </button>
      </div>
    </div>
  );
}

/** Hamkorlar boshqaruvi — nomlash, rang va o'chirish */
export function PartnersModal({ partners, onClose, onChanged }) {
  const toast = useToast();
  const [rows, setRows] = useState(partners);
  const [edit, setEdit] = useState(null);      // {id, name, color, phone}
  const [fresh, setFresh] = useState(null);    // {name, color, phone}
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);

  const reload = async () => {
    const list = await api.get('/courier/partners').catch(() => null);
    if (list) setRows(list);
    onChanged();
  };

  const submit = async (mode) => {
    const data = mode === 'edit' ? edit : fresh;
    if (!data.name.trim()) return toast.error('Hamkor nomini kiriting');
    setBusy(true);
    try {
      const body = { name: data.name.trim(), color: data.color, phone: data.phone || '' };
      if (mode === 'edit') await api.put(`/courier/partners/${edit.id}`, body);
      else await api.post('/courier/partners', body);
      toast.success(mode === 'edit' ? 'Hamkor yangilandi' : 'Hamkor qo‘shildi');
      setEdit(null); setFresh(null);
      await reload();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  const remove = async () => {
    setBusy(true);
    try {
      const res = await api.del(`/courier/partners/${del.id}`);
      toast.success(res.orphaned
        ? `Hamkor o‘chirildi — ${res.orphaned} ta xarid «Boshqa xarajatlar»ga o‘tdi`
        : 'Hamkor o‘chirildi');
      setDel(null);
      await reload();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} title="Hamkorlar" subtitle={`${rows.length} ta hamkor`}
      footer={<button className="btn-ghost" onClick={onClose}>Yopish</button>}>
      <div className="space-y-3">
        {fresh
          ? <PartnerForm data={fresh} onData={setFresh} onSubmit={() => submit('new')} onCancel={() => setFresh(null)} busy={busy} />
          : (
            <button className="btn-outline w-full" onClick={() => setFresh({ name: '', color: 'brand', phone: '' })}>
              <Plus size={16} /> Yangi hamkor
            </button>
          )}

        {rows.length === 0 && !fresh && (
          <p className="py-6 text-center text-[13px] text-ink-400">
            Hali hamkor yo‘q. Kuryer xarajat yozayotganda ham yangi hamkor qo‘sha oladi.
          </p>
        )}

        <ul className="divide-y divide-ink-100 dark:divide-white/10">
          {rows.map((p) => (
            <li key={p.id} className="py-2.5">
              {edit?.id === p.id ? (
                <PartnerForm data={edit} onData={setEdit} onSubmit={() => submit('edit')} onCancel={() => setEdit(null)} busy={busy} />
              ) : (
                <div className="flex items-center gap-3">
                  <span className={`h-9 w-1.5 shrink-0 rounded-full bg-gradient-to-b ${partnerColor(p.color).bar}`} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-bold">{p.name}</p>
                    <p className="text-[11.5px] text-ink-400">
                      {p.uses} ta xarid • jami {fmtNum(p.total_all)}
                      {p.phone ? ` • ${p.phone}` : ''}
                    </p>
                  </div>
                  <button onClick={() => setEdit({ id: p.id, name: p.name, color: p.color, phone: p.phone })}
                    title="Tahrirlash"
                    className="rounded-lg p-1.5 text-ink-400 transition hover:bg-ink-100 hover:text-brand-600 dark:hover:bg-white/10">
                    <Pencil size={15} />
                  </button>
                  <button onClick={() => setDel(p)} title="O‘chirish"
                    className="rounded-lg p-1.5 text-ink-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
                    <Trash2 size={15} />
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>

        {del && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 dark:border-rose-500/30 dark:bg-rose-500/10">
            <p className="text-[13px] font-semibold text-rose-700 dark:text-rose-300">
              «{del.name}» o‘chirilsinmi?
            </p>
            <p className="mt-1 text-[12px] leading-relaxed text-rose-600/80 dark:text-rose-300/80">
              {del.uses
                ? `${del.uses} ta xarid «Boshqa xarajatlar»ga o‘tadi — summalar va balans o‘zgarmaydi.`
                : 'Bu hamkorga hali xarid yozilmagan.'}
            </p>
            <div className="mt-2.5 flex justify-end gap-2">
              <button className="btn-ghost !py-1.5 !text-[12.5px]" onClick={() => setDel(null)}>Bekor</button>
              <button className="btn bg-rose-600 !py-1.5 text-white !text-[12.5px] hover:bg-rose-700"
                onClick={remove} disabled={busy}>
                {busy && <Loader2 size={14} className="animate-spin" />} O‘chirish
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
