/**
 * Kuryer balansi — sahifa.
 *
 * BITTA sahifa, IKKI ko'rinish:
 *   buxgalter (admin va moliya bo'limi) — barcha kuryerlar, ularning balansi,
 *       balans berish/pul olish, hamkorlar va umumiy tarix;
 *   kuryer — faqat o'zining balansi va tarixi, xarajat hamda tezkor zakaz
 *       tushumini o'zi yozadi.
 *
 * Qaysi ko'rinish ekanini SERVER hal qiladi (`scope`, `can_manage`) — bu yerdagi
 * shartlar faqat tugmalarni yashirish uchun; haqiqiy chegara
 * `server/src/routes/courier.js` da.
 *
 * OY TANLAGICH faqat TARIXNI va hamkorlar kesimini filtrlaydi. Balansning o'zi
 * har doim butun tarix bo'yicha hisoblanadi — kuryer qo'lidagi pul oy almashgani
 * bilan yo'qolmaydi. Shu farq sahifada ham yozib qo'yilgan.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Truck, Plus, Wallet, Users, Search, X, Info, Building2, History,
  PieChart, HandCoins, ShoppingCart, ArrowDownToLine, Undo2, ArrowRight, UserCog, UserPlus,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useLiveRefresh } from '../lib/live.jsx';
import { useToast } from '../components/Toast.jsx';
import {
  PageHeader, Empty, Skeleton, Modal, Confirm, MonthPicker, Stat, Loading,
} from '../components/UI.jsx';
import {
  BalanceCard, CourierCard, ExpenseBreakdown, EntryRow, DayLine, OrdersCard,
  EntryModal, HandoverModal, PartnersModal, CouriersModal,
  RangeTabs, useRange, rangeLabel,
} from '../components/Courier.jsx';
import { fmtMoney, fmtNum, periodLabel, thisPeriod } from '../lib/utils.js';
import {
  kindOf, KIND_ORDER, COURIER_KINDS, countLabel, isSelfKind, EXPENSE_TARGETS, TARGET_ORDER, targetOf,
} from '../lib/courier.js';

/* ————————————————— Oylik ko'rsatkichlar ————————————————— */

/**
 * Ikki qator: yuqorida pulning kirib-chiqishi, pastda XARAJAT — jami va uning
 * ikki bo'lagi (hamkorlarga / boshqa xarajatlar). `hamkor + boshqa = xarajat`.
 */
const MONTH_STATS = [
  { key: 'berildi', icon: HandCoins, tone: 'emerald', label: 'Berilgan balans' },
  { key: 'tushum', icon: ArrowDownToLine, tone: 'brand', label: 'Zakaz tushumi' },
  { key: 'qaytardi', icon: Undo2, tone: 'amber', label: 'Topshirildi' },
  { key: 'xarajat', icon: ShoppingCart, tone: 'ink', label: 'Jami ishlatildi' },
  { key: 'hamkor', icon: EXPENSE_TARGETS.hamkor.icon, tone: 'rose', label: EXPENSE_TARGETS.hamkor.label },
  { key: 'boshqa', icon: EXPENSE_TARGETS.boshqa.icon, tone: 'violet', label: EXPENSE_TARGETS.boshqa.label },
];

/**
 * Oylik ko'rsatkichlar — summa katta, ostida SONI.
 *
 * Soni summadan kam ahamiyatli emas: «7 ta tezkor zakaz» degan raqam kuryer
 * kuni qanday o'tganini summadan ko'ra tezroq aytadi. Soni NOL bo'lsa ham
 * yoziladi (`countLabel`) — «0 ta» ham javob.
 *
 * Bu yerdagi raqamlar TANLANGAN OYNIKI. Kun/hafta/umumiy kesimi tezkor
 * zakazlar uchun alohida kartada (`OrdersCard`).
 */
const MonthStats = ({ month }) => (
  <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
    {MONTH_STATS.map(({ key, icon, tone, label }) => (
      <Stat key={key} icon={icon} tone={tone} label={label} value={fmtMoney(month[key] || 0)}
        hint={countLabel(key, month.counts?.[key] || 0)} />
    ))}
  </section>
);

/* ————————————————— Tarix ————————————————— */

/** Yozuvlarni kun bo'yicha guruhlaydi — uzun ro'yxat o'qilishi oson bo'lsin */
const byDay = (entries) => {
  const out = [];
  let last = null;
  for (const e of entries) {
    const d = String(e.entry_date).slice(0, 10);
    if (d !== last) { out.push({ day: d }); last = d; }
    out.push({ entry: e });
  }
  return out;
};

function HistoryCard({ entries, all, period, showCourier, canEditEntry, onEdit, onDelete, filters }) {
  const rows = useMemo(() => byDay(entries), [entries]);

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 p-4 dark:border-white/10 sm:p-5">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ink-100 text-ink-500 dark:bg-white/5 dark:text-ink-300">
          <History size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-bold tracking-tight">To‘lov tarixi</h2>
          <p className="text-[12px] text-ink-400">{periodLabel(period)} • {entries.length} ta yozuv</p>
        </div>
        {filters}
      </div>

      {entries.length === 0 ? (
        <Empty icon={History}
          title={all ? 'Yozuv topilmadi' : 'Bu oyda yozuv yo‘q'}
          text={all
            ? 'Filtrlarni o‘zgartirib ko‘ring.'
            : 'Balans berilgan, sarflangan va topshirilgan pul shu yerda ketma-ket ko‘rinadi.'} />
      ) : (
        <ul className="divide-y divide-ink-100 dark:divide-white/10">
          {rows.map((row) => (row.day
            ? <DayLine key={`d-${row.day}`} date={row.day} />
            : (
              <EntryRow key={row.entry.id} e={row.entry} showCourier={showCourier}
                canEdit={canEditEntry(row.entry)}
                onEdit={() => onEdit(row.entry)} onDelete={() => onDelete(row.entry)} />
            )))}
        </ul>
      )}
    </section>
  );
}

/* ————————————————— Xarajatlar kesimi ————————————————— */

/**
 * Xarajatlar kesimi — kunlik / haftalik / oylik. Ikki bo'lak (hamkorlarga va
 * boshqa xarajatlar), ostida hamkorlar ro'yxati (`ExpenseBreakdown`).
 *
 * Uchala oraliq serverdan birga keladi (`breakdown.kun|hafta|oy`), shuning
 * uchun tugma bosilganda so'rov ketmaydi. Sarlavha ostida AYNAN qaysi sanalar
 * olingani yozib turadi — «haftalik» degan so'zning o'zi qaysi hafta ekanini
 * aytmaydi va oy chegarasidan chiqib ketishi ham mumkin.
 */
const BreakdownCard = ({ breakdown, period }) => {
  const [range, setRange] = useRange();
  const part = breakdown?.[range] || breakdown?.oy || { rows: [], total: 0 };

  return (
    <section className="card p-5">
      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
          <PieChart size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-bold tracking-tight">Xarajatlar kesimi</h2>
          <p className="truncate text-[12px] text-ink-400">
            {rangeLabel(range, part, period)} — hamkorlarga va boshqa xarajatlarga
          </p>
        </div>
        <RangeTabs value={range} onChange={setRange} />
      </div>
      {!part.total
        ? (
          <Empty icon={PieChart}
            title={range === 'kun' ? 'Bu kuni xarajat yo‘q' : range === 'hafta' ? 'Bu haftada xarajat yo‘q' : 'Bu oyda xarajat yo‘q'}
            text="Pul ishlatilganda kesim shu yerda chiziladi." />
        )
        : <ExpenseBreakdown part={part} />}
    </section>
  );
};

/* ————————————————— Bitta kuryerning kartasi ————————————————— */

/**
 * Buxgalter kuryerni bosganda ochiladi: balansi, shu oydagi harakatlari,
 * hamkorlar kesimi va to'liq tarixi — hammasi bitta oynada.
 */
function CourierDetail({ userId, period, tick, onClose, onGive, onTake, onEdit, onDelete, canEditEntry }) {
  const toast = useToast();
  const [data, setData] = useState(null);

  const load = () => api.get(`/courier/${userId}?period=${period}`).then(setData)
    .catch((e) => { toast.error(e.message); onClose(); });
  useEffect(() => { setData(null); load(); }, [userId, period, tick]);
  // Boshqa qurilmadan yozuv kiritilsa oyna ham yangilanadi
  useLiveRefresh(['courier'], load);

  const c = data?.courier;

  return (
    <Modal open onClose={onClose} size="lg"
      title={c?.full_name || 'Kuryer hisobi'}
      subtitle={c ? `${c.position || 'Kuryer'} • ${periodLabel(period)}` : 'Yuklanmoqda…'}
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Yopish</button>
        <button className="btn-outline" onClick={() => onTake(c)}><Wallet size={16} /> Pul olish</button>
        <button className="btn bg-emerald-600 text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-700"
          onClick={() => onGive(c)}><Plus size={16} /> Balans berish</button>
      </>}>
      {!data ? <Loading /> : (
        <div className="space-y-4">
          <BalanceCard title={`${c.full_name} — hozirgi balansi`}
            subtitle={`${c.entries_count} ta yozuv`}
            karta={c.karta} naqd={c.naqd} balance={c.balance} />

          <MonthStats month={c.month} />

          {/* Zakazlar sanog'i NOL bo'lganda ham chiziladi (kesimdan farqli):
              buxgalter «bu kuryer nechta zakaz qildi» degan savolga javob
              izlaydi va «0 ta» ham javob — kartaning yo'qligi esa emas. */}
          <OrdersCard orders={c.orders} breakdown={data.breakdown} period={period}
            title={`${c.full_name} — tezkor zakazlar soni`} />

          {/* Kesim shu oyda xarajat bo'lgandagina chiziladi — oynada bo'sh
              karta ortiqcha. Ichidagi tanlagich esa uni kun/haftaga toraytiradi. */}
          {data.breakdown.oy.total > 0 && (
            <BreakdownCard breakdown={data.breakdown} period={period} />
          )}

          <HistoryCard entries={data.entries} all={false} period={period} showCourier={false}
            canEditEntry={canEditEntry}
            onEdit={(e) => onEdit(e, c)} onDelete={onDelete} />
        </div>
      )}
    </Modal>
  );
}

/* ————————————————— Sahifa ————————————————— */

export default function Courier() {
  const { user, isAdmin, canCourier } = useAuth();
  const toast = useToast();

  const [period, setPeriod] = useState(thisPeriod);
  const [data, setData] = useState(null);

  const [entry, setEntry] = useState(null);         // { item?, courier, defaultKind? }
  const [handover, setHandover] = useState(null);   // { kind, courier? }
  const [partnersOpen, setPartnersOpen] = useState(false);
  const [staffOpen, setStaffOpen] = useState(false);
  const [detailId, setDetailId] = useState(null);
  const [del, setDel] = useState(null);

  const [q, setQ] = useState('');
  const [kindFilter, setKindFilter] = useState('all');
  const [courierFilter, setCourierFilter] = useState('all');

  const [tick, setTick] = useState(0);

  const load = () => api.get(`/courier?period=${period}`).then(setData).catch((e) => toast.error(e.message));
  // Yozuv saqlangandan keyin ro'yxat ham, ochiq kuryer kartasi ham birga yangilanadi
  const reload = () => { load(); setTick((n) => n + 1); };
  useEffect(() => { setData(null); load(); }, [period]);
  // Forma ochiq bo'lsa yangilanish to'xtaydi — yozayotgan ma'lumot ostidan ketmasin
  useLiveRefresh(['courier', 'departments', 'users'], load,
    !entry && !handover && !partnersOpen && !staffOpen);

  /**
   * Yozuvni tahrirlash/o'chirish huquqi — serverdagi `canEditEntry` ning
   * mijozdagi takrori (`server/src/routes/courier.js`). Bu yerdagisi faqat
   * tugmalarni ko'rsatish uchun.
   */
  const canEditEntry = (e) => {
    if (!data) return false;
    if (data.can_manage) return true;
    // «Balans berildi» kuryerga yopiq — pulni unga buxgalter bergan.
    // Qolganini o'zi yozgan bo'lsa tuzata oladi (`isSelfKind`, server bilan bir xil).
    if (!isSelfKind(e.kind)) return false;
    return Number(e.courier_id) === Number(user?.id) && Number(e.created_by) === Number(user?.id);
  };

  const entries = useMemo(() => {
    if (!data) return [];
    const n = q.trim().toLowerCase();
    return data.entries.filter((e) => {
      // `xarajat:hamkor` / `xarajat:boshqa` — xarajatning bitta bo'lagi
      const [kind, target] = kindFilter.split(':');
      if (kindFilter !== 'all' && e.kind !== kind) return false;
      if (target && targetOf(e) !== target) return false;
      if (courierFilter !== 'all' && String(e.courier_id) !== String(courierFilter)) return false;
      if (!n) return true;
      const hay = `${e.partner_name || ''} ${e.note || ''} ${e.courier_name || ''} ${(e.items || []).map((i) => i.name).join(' ')}`;
      return hay.toLowerCase().includes(n);
    });
  }, [data, q, kindFilter, courierFilter]);

  const remove = async () => {
    try {
      await api.del(`/courier/entries/${del.id}`);
      setDel(null);
      toast.success('Yozuv o‘chirildi');
      reload();
    } catch (e) { toast.error(e.message); }
  };

  // Sahifa buxgalteriya va kuryerlar uchun — server ham shu chegarani qo'yadi (403)
  if (!canCourier) return null;
  if (!data) return <div className="space-y-5"><Skeleton n={3} h="h-40" /></div>;

  const manage = data.can_manage;
  const me = data.couriers.find((c) => Number(c.id) === Number(user?.id)) || null;
  const t = data.totals;

  /* ——— Kuryerning o'z sahifasi ——— */
  if (!manage) {
    // Balans hali ochilmagan bo'lsa ham sahifa ishlaydi (nol balans)
    const mine = me || {
      id: user.id, full_name: user.full_name, karta: 0, naqd: 0, balance: 0,
      month: t.month, orders: t.orders, entries_count: 0,
    };
    return (
      <div className="space-y-5">
        <PageHeader title="Balansim" subtitle="Qo‘lingizdagi pul va uning harakati">
          <MonthPicker period={period} onChange={setPeriod} />
        </PageHeader>

        {/* Kuryerning uchta amali: pulni ishlatish, zakaz tushumini yozish va
            pulni buxgalteriyaga topshirish. Balans berish bu yerda YO'Q —
            uni faqat buxgalteriya kiritadi (`server/src/lib/courier.js`). */}
        <BalanceCard title="Hozirgi balansingiz" subtitle="butun davr bo‘yicha"
          karta={mine.karta} naqd={mine.naqd} balance={mine.balance}>
          <button className="btn bg-white text-ink-900 shadow-lg hover:bg-white/90"
            onClick={() => setEntry({ courier: mine, defaultKind: 'xarajat' })}>
            <ShoppingCart size={16} /> Pulni ishlatish
          </button>
          <button className="btn bg-white/15 text-white backdrop-blur hover:bg-white/25"
            onClick={() => setEntry({ courier: mine, defaultKind: 'tushum' })}>
            <ArrowDownToLine size={16} /> Zakaz tushumi
          </button>
          <button className="btn bg-white/15 text-white backdrop-blur hover:bg-white/25"
            onClick={() => setHandover({ kind: 'qaytardi', courier: mine, self: true })}>
            <Undo2 size={16} /> Pulni topshirish
          </button>
        </BalanceCard>

        <MonthStats month={mine.month} />

        <div className="grid gap-5 lg:grid-cols-2">
          {/* Tezkor zakazlar soni — kesimning yonida: ikkalasi ham «kun/hafta/oy»
              tugmalari bilan ishlaydi va bir xil kunga tayanadi. */}
          <OrdersCard orders={mine.orders} breakdown={data.breakdown} period={period} />

          <BreakdownCard breakdown={data.breakdown} period={period} />
          <section className="card p-5">
            <div className="mb-3 flex items-center gap-2.5">
              <div className="grid h-9 w-9 place-items-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
                <Info size={18} />
              </div>
              <h2 className="text-[15px] font-bold tracking-tight">Balans qanday ishlaydi</h2>
            </div>
            <ul className="space-y-2.5">
              {KIND_ORDER.map((k) => {
                const kind = COURIER_KINDS[k];
                const Icon = kind.icon;
                return (
                  <li key={k} className="flex items-start gap-2.5">
                    <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${kind.chip}`}>
                      <Icon size={14} />
                    </span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 text-[13px] font-bold">
                        {kind.label}
                        <span className={`text-[12px] ${kind.text}`}>{kind.sign > 0 ? '+ balans' : '− balans'}</span>
                      </span>
                      <span className="block text-[12px] leading-snug text-ink-500 dark:text-ink-400">{kind.hint}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 flex items-start gap-1.5 border-t border-ink-100 pt-3 text-[11.5px] leading-relaxed text-ink-400 dark:border-white/10">
              <Info size={13} className="mt-0.5 shrink-0" />
              Balans butun davr bo‘yicha hisoblanadi — yuqoridagi oy tanlagich faqat
              tarix va kesimni filtrlaydi. <b>Balans berishni</b> faqat buxgalteriya
              kiritadi; pulni ishlatish, zakaz tushumi va topshirishni o‘zingiz yozasiz.
            </p>
          </section>
        </div>

        <HistoryCard entries={entries} all={data.entries.length > 0} period={period} showCourier={false}
          canEditEntry={canEditEntry}
          onEdit={(e) => setEntry({ item: e, courier: mine })} onDelete={setDel}
          filters={data.entries.length > 4 && (
            <div className="relative min-w-[180px] flex-1 sm:max-w-[260px]">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
              <input className="field !py-2 pl-9 !text-[13px]" placeholder="Hamkor, mahsulot yoki izoh…"
                value={q} onChange={(e) => setQ(e.target.value)} />
              {q && <button onClick={() => setQ('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-400"><X size={14} /></button>}
            </div>
          )} />

        {entry && (
          <EntryModal courier={entry.courier} item={entry.item} defaultKind={entry.defaultKind}
            period={period} partners={data.partners} canManage={false}
            onClose={() => setEntry(null)} onSaved={reload} />
        )}

        {/* Pulni buxgalteriyaga topshirish — buxgalternikidek forma, lekin
            kuryerning o'zi yozadi va xabar buxgalteriyaga ketadi (server). */}
        {handover && (
          <HandoverModal kind={handover.kind} courier={handover.courier} couriers={[]}
            period={period} selfMode
            onClose={() => setHandover(null)} onSaved={reload} />
        )}

        <Confirm open={!!del} onClose={() => setDel(null)} onConfirm={remove} title="Yozuvni o‘chirish"
          text={del ? `${kindOf(del.kind).label} — ${fmtMoney(del.amount)} o‘chiriladi va balansingiz qayta hisoblanadi.` : ''} />
      </div>
    );
  }

  /* ——— Buxgalter ko'rinishi ——— */
  return (
    <div className="space-y-5">
      <PageHeader title="Kuryerlar balansi"
        subtitle={`${t.couriers} ta kuryer • ${periodLabel(period)}`}>
        <MonthPicker period={period} onChange={setPeriod} />
        <button className="btn-outline" onClick={() => setStaffOpen(true)}>
          <UserCog size={16} /> Kuryerlar
        </button>
        <button className="btn-outline" onClick={() => setPartnersOpen(true)}>
          <Building2 size={16} /> Hamkorlar
        </button>
        <button className="btn-primary" onClick={() => setHandover({ kind: 'berildi' })}>
          <Plus size={17} /> Balans berish
        </button>
      </PageHeader>

      <BalanceCard title="Kuryerlar qo‘lidagi pul" subtitle={`${t.couriers} ta kuryer`}
        karta={t.karta} naqd={t.naqd} balance={t.balance}>
        <button className="btn bg-white text-ink-900 shadow-lg hover:bg-white/90"
          onClick={() => setHandover({ kind: 'berildi' })}>
          <HandCoins size={16} /> Balans berish
        </button>
        <button className="btn bg-white/15 text-white backdrop-blur hover:bg-white/25"
          onClick={() => setHandover({ kind: 'qaytardi' })}>
          <Undo2 size={16} /> Pul olish
        </button>
      </BalanceCard>

      <MonthStats month={t.month} />

      {/* Barcha kuryerlarning tezkor zakazlari — kuryerlar ro'yxatidan OLDIN:
          avval «umuman nechta zakaz bo'ldi», keyin «kim nechtasini qildi». */}
      <OrdersCard orders={t.orders} breakdown={data.breakdown} period={period}
        title="Tezkor zakazlar soni — barcha kuryerlar" />

      {/* Kuryerlar */}
      <section>
        <div className="mb-3 flex items-center gap-2.5">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
            <Truck size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-bold tracking-tight">Kuryerlar</h2>
            <p className="text-[12px] text-ink-400">Kartani bosing — to‘liq hisobi ochiladi</p>
          </div>
          <button onClick={() => setStaffOpen(true)}
            className="shrink-0 rounded-xl px-2.5 py-1.5 text-[12.5px] font-semibold text-brand-600 transition hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-500/10">
            Ro‘yxatni boshqarish
          </button>
        </div>

        {data.couriers.length === 0 ? (
          <div className="card">
            <Empty icon={Truck} title="Hali kuryer yo‘q"
              text="Kuryer — «Kuryer hisobi» belgisi qo‘yilgan bo‘lim a’zosi. Ro‘yxatni shu yerdan to‘ldirasiz: xodimni tanlang — balansi darhol ochiladi."
              action={<button className="btn-primary" onClick={() => setStaffOpen(true)}><UserPlus size={16} /> Kuryer qo‘shish</button>} />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.couriers.map((c) => (
              <CourierCard key={c.id} c={c}
                onOpen={() => setDetailId(c.id)}
                onGive={() => setHandover({ kind: 'berildi', courier: c })}
                onTake={() => setHandover({ kind: 'qaytardi', courier: c })} />
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <BreakdownCard breakdown={data.breakdown} period={period} />

        <section className="card p-5">
          <div className="mb-4 flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
              <Users size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-[15px] font-bold tracking-tight">Kim qancha ushlab turibdi</h2>
              <p className="text-[12px] text-ink-400">Balans bo‘yicha — eng kattasi tepada</p>
            </div>
          </div>
          {data.couriers.length === 0 ? (
            <Empty icon={Users} title="Kuryer yo‘q" />
          ) : (
            <div className="space-y-3">
              {data.couriers.map((c) => {
                const max = Math.max(...data.couriers.map((x) => Math.abs(x.balance)), 1);
                return (
                  <div key={c.id}>
                    <div className="mb-1.5 flex items-end justify-between gap-3">
                      <span className="truncate text-[13.5px] font-bold tracking-tight">{c.full_name}</span>
                      <span className={`shrink-0 text-[13.5px] font-extrabold tabular-nums
                        ${c.balance < 0 ? 'text-rose-600 dark:text-rose-400' : ''}`}>
                        {fmtNum(c.balance)}
                      </span>
                    </div>
                    <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-ink-100 dark:bg-white/10">
                      <span className="bg-gradient-to-r from-brand-400 to-brand-600 transition-all duration-500"
                        style={{ width: `${(Math.abs(c.karta) / max) * 100}%` }} />
                      <span className="bg-gradient-to-r from-amber-400 to-amber-600 transition-all duration-500"
                        style={{ width: `${(Math.abs(c.naqd) / max) * 100}%` }} />
                    </div>
                  </div>
                );
              })}
              <div className="mt-3 flex flex-wrap items-center justify-center gap-4 border-t border-ink-100 pt-3 dark:border-white/10">
                <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-ink-500 dark:text-ink-400">
                  <span className="h-2.5 w-2.5 rounded-full bg-brand-500" /> Kartada
                </span>
                <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-ink-500 dark:text-ink-400">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" /> Naqt pul
                </span>
              </div>
            </div>
          )}
        </section>
      </div>

      <HistoryCard entries={entries} all={data.entries.length > 0} period={period} showCourier
        canEditEntry={canEditEntry}
        onEdit={(e) => setEntry({ item: e, courier: data.couriers.find((c) => c.id === e.courier_id) })}
        onDelete={setDel}
        filters={(
          <div className="flex flex-wrap items-center gap-2">
            {data.couriers.length > 1 && (
              <select className="field !w-auto !py-2 !text-[13px]" value={courierFilter}
                onChange={(e) => setCourierFilter(e.target.value)}>
                <option value="all">Barcha kuryerlar</option>
                {data.couriers.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
              </select>
            )}
            <select className="field !w-auto !py-2 !text-[13px]" value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value)}>
              <option value="all">Barcha turlar</option>
              {KIND_ORDER.flatMap((k) => [
                <option key={k} value={k}>{COURIER_KINDS[k].label}</option>,
                ...(k === 'xarajat'
                  ? TARGET_ORDER.map((t) => (
                    <option key={`${k}:${t}`} value={`${k}:${t}`}>— {EXPENSE_TARGETS[t].label}</option>
                  ))
                  : []),
              ])}
            </select>
            <div className="relative min-w-[170px] flex-1">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
              <input className="field !py-2 pl-9 !text-[13px]" placeholder="Hamkor, mahsulot, izoh…"
                value={q} onChange={(e) => setQ(e.target.value)} />
              {q && <button onClick={() => setQ('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-400"><X size={14} /></button>}
            </div>
          </div>
        )} />

      {/* Pul kuryerlar qo'lida — chiqim EMAS, shuni aytib qo'yamiz */}
      <div className="card flex flex-wrap items-center gap-2 px-4 py-3 sm:px-5">
        <Wallet size={15} className="shrink-0 text-brand-500" />
        <p className="flex-1 text-[12px] leading-snug text-ink-500 dark:text-ink-400">
          Kuryer qo‘lidagi pul kompaniyaning <b>chiqimi emas</b> — u faqat joyini
          o‘zgartirgan. Haqiqiy chiqim mahsulot olinganda paydo bo‘ladi va uni
          buxgalter <b>Chiqimlar</b> bo‘limiga o‘zi kiritadi.
        </p>
        <Link to="/buxgalteriya/chiqimlar"
          className="hidden text-[12px] font-semibold text-brand-600 hover:underline dark:text-brand-400 sm:inline-flex sm:items-center sm:gap-1">
          Chiqimlar <ArrowRight size={12} />
        </Link>
      </div>

      {detailId && (
        <CourierDetail userId={detailId} period={period} tick={tick} canEditEntry={canEditEntry}
          onClose={() => setDetailId(null)}
          onGive={(c) => setHandover({ kind: 'berildi', courier: c })}
          onTake={(c) => setHandover({ kind: 'qaytardi', courier: c })}
          onEdit={(e, c) => setEntry({ item: e, courier: c })}
          onDelete={setDel} />
      )}

      {entry && (
        <EntryModal courier={entry.courier} item={entry.item} defaultKind={entry.defaultKind}
          period={period} partners={data.partners} canManage
          onClose={() => setEntry(null)} onSaved={reload} />
      )}

      {handover && (
        <HandoverModal kind={handover.kind} courier={handover.courier}
          couriers={handover.courier ? [] : data.couriers} period={period}
          onClose={() => setHandover(null)} onSaved={reload} />
      )}

      {partnersOpen && (
        <PartnersModal partners={data.partners} onClose={() => setPartnersOpen(false)} onChanged={load} />
      )}

      {/* Kim kuryer ekani shu yerda hal qilinadi — a'zolik `user_departments` ga yoziladi */}
      {staffOpen && (
        <CouriersModal isAdmin={isAdmin} onClose={() => setStaffOpen(false)} onChanged={reload}
          onTake={(c) => setHandover({ kind: 'qaytardi', courier: c })} />
      )}

      <Confirm open={!!del} onClose={() => setDel(null)} onConfirm={remove} title="Yozuvni o‘chirish"
        text={del
          ? `${kindOf(del.kind).label} — ${fmtMoney(del.amount)}${del.courier_name ? ` (${del.courier_name})` : ''} o‘chiriladi va balans qayta hisoblanadi.`
          : ''} />
    </div>
  );
}
