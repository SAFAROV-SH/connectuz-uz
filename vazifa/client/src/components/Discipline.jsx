/**
 * Mehnat intizomi — xodimga ko'rinadigan tomoni.
 *
 * Qoida serverda (`server/src/lib/discipline.js`): bir oyda `WARN_LIMIT` tadan
 * ORTIQ ogohlantirish olgan xodim ishdan bo'shatiladi va tizimga kira olmaydi.
 * Bu yerda o'sha qoidaning uch ko'rinishi turadi:
 *
 *   WarnMeter      — «3 tadan nechtasi ishlatildi» shkalasi;
 *   WarningNotice  — bosh menyuda chiqadigan bildirishnoma (bosilsa sahifaga kiradi);
 *   WarningAlert   — Ogohlantirishlar sahifasida ochiladigan, yopib bo'lmaydigan oyna;
 *   DismissedScreen— ishdan bo'shatilgan xodim kirishga urinsa chiqadigan ekran.
 *
 * OQIM: admin ogohlantirish bergani zahoti xodimning bosh menyusida bildirishnoma
 * chiqadi (`WarningWatcher`). Xodim uni bosadi → `/ogohlantirishlar` sahifasiga
 * kiradi → o'sha yerda oyna ochiladi va u ATAYLAB yopilmaydi (X ham, tashqarisiga
 * bosish ham ishlamaydi): ogohlantirishni o'qib, tugma bilan tasdiqlashi kerak.
 * Tasdiqlangunicha bildirishnoma ham, oyna ham qaytaveradi.
 */

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ShieldAlert, ShieldX, TriangleAlert, Ban, Siren, Gavel, UserX,
  CalendarDays, Loader2, Check, Flame, Skull, BellRing, ChevronRight,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { fmtDate, periodLabel, relative } from '../lib/utils.js';

/** Serverdagi chegara bilan bir xil bo'lishi shart */
export const WARN_LIMIT = 3;

/**
 * Daraja — rang, sarlavha va gap ohangi. Nomlar serverdan keladi (`level`),
 * shuning uchun matnni o'zgartirish uchun faqat shu jadval tahrirlanadi.
 */
const LEVELS = {
  birinchi: {
    icon: ShieldAlert,
    title: 'Sizga ogohlantirish berildi',
    lead: 'Bu — rasmiy ogohlantirish. Hisobingizga yozib qo‘yildi.',
    ring: 'from-amber-500 to-orange-600',
    text: 'text-amber-600 dark:text-amber-400',
    edge: 'border-amber-500/60',
    glow: 'bg-amber-500/25',
    btn: 'bg-amber-600 hover:bg-amber-700',
  },
  jiddiy: {
    icon: TriangleAlert,
    title: 'Ikkinchi ogohlantirish',
    lead: 'Vaziyat jiddiylashdi. Chegaraga bir qadam qoldi.',
    ring: 'from-orange-500 to-rose-600',
    text: 'text-orange-600 dark:text-orange-400',
    edge: 'border-orange-500/60',
    glow: 'bg-orange-500/25',
    btn: 'bg-orange-600 hover:bg-orange-700',
  },
  oxirgi: {
    icon: Siren,
    title: 'Oxirgi ogohlantirish',
    lead: 'Bu — so‘nggi imkoniyat. Yana bittasi jamoa bilan xayirlashishga olib keladi.',
    ring: 'from-rose-600 to-red-700',
    text: 'text-rose-600 dark:text-rose-400',
    edge: 'border-rose-600/70',
    glow: 'bg-rose-600/30',
    btn: 'bg-rose-600 hover:bg-rose-700',
  },
  boshatildi: {
    icon: Ban,
    title: 'Ishdan bo‘shatildingiz',
    lead: 'Ogohlantirishlar chegarasi oshib ketdi — jamoa bilan xayirlashamiz.',
    ring: 'from-rose-700 to-red-900',
    text: 'text-rose-600 dark:text-rose-400',
    edge: 'border-rose-700',
    glow: 'bg-rose-700/30',
    btn: 'bg-rose-700 hover:bg-rose-800',
  },
};

const levelOf = (l) => LEVELS[l] || LEVELS.birinchi;

/**
 * Chegaragacha qolgan ogohlantirishlar haqidagi YAGONA matn.
 * «Ishdan bo'shatish» o'rniga yumshoqroq ohang ishlatiladi — ma'nosi bir xil:
 * shuncha ogohlantirishdan keyin xodim jamoadan chiqadi.
 */
export const farewell = (left) =>
  `Jamoa bilan xayirlashish uchun ${left} ta sababsiz ogohlantirish qoldi`;

/* ————————————————— Shkala ————————————————— */

/**
 * «3 tadan nechtasi ishlatildi» — bir qarashda tushunarli bo'lishi kerak.
 * Oxirgi katak — ishdan bo'shatish: u to'lsa xodim tizimdan chiqariladi.
 */
export function WarnMeter({ count = 0, limit = WARN_LIMIT, size = 'md' }) {
  const cells = Array.from({ length: limit }, (_, i) => i < count);
  const fired = count > limit;
  const box = size === 'sm' ? 'h-9' : 'h-14 sm:h-16';
  const icon = size === 'sm' ? 15 : 22;

  return (
    <div className="flex items-stretch gap-1.5">
      {cells.map((on, i) => (
        <div key={i}
          className={`flex ${box} flex-1 flex-col items-center justify-center gap-0.5 rounded-xl border-2 transition
            ${on
              ? 'border-rose-600 bg-rose-600 text-white shadow-lg shadow-rose-600/25'
              : 'border-dashed border-ink-200 bg-ink-50 text-ink-300 dark:border-white/10 dark:bg-white/5 dark:text-ink-600'}`}>
          {on ? <ShieldX size={icon} /> : <ShieldAlert size={icon} />}
          {size !== 'sm' && <span className="text-[10px] font-bold uppercase tracking-wider">{i + 1}</span>}
        </div>
      ))}
      <div className={`flex ${box} flex-1 flex-col items-center justify-center gap-0.5 rounded-xl border-2 transition
        ${fired
          ? 'animate-alarm border-red-900 bg-red-900 text-white'
          : 'border-dashed border-rose-300 bg-rose-50 text-rose-400 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-500/70'}`}>
        <Skull size={icon} />
        {size !== 'sm' && <span className="text-[10px] font-bold uppercase tracking-wider">Xayr</span>}
      </div>
    </div>
  );
}

/* ————————————————— Ogohlantirish oynasi ————————————————— */

/**
 * O'qilmagan ogohlantirish bo'lsa — butun ilova ustidan chiqadigan oyna.
 * Har 10 soniyalik «jonli yangilanish» belgisi o'zgarganda qayta so'raladi,
 * shuning uchun admin ogohlantirish berishi bilan xodim ekranida paydo bo'ladi.
 */
export function WarningAlert({ data, onDone }) {
  const [busy, setBusy] = useState(false);
  const list = data?.unseen || [];

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);

  if (!list.length) return null;

  const L = levelOf(data.level);
  const Icon = L.icon;
  const left = data.remaining ?? Math.max(0, WARN_LIMIT + 1 - data.count);

  const confirm = async () => {
    setBusy(true);
    try { await api.post('/warnings/seen'); onDone?.(); }
    catch { setBusy(false); }
  };

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-end justify-center overflow-y-auto bg-ink-950/85 backdrop-blur-md sm:items-center sm:p-4">
      <div className={`relative my-0 w-full max-w-[560px] animate-slide-up overflow-hidden rounded-t-3xl border-2 ${L.edge}
        bg-white shadow-2xl dark:bg-ink-900 sm:my-6 sm:animate-pop sm:rounded-3xl`}>

        {/* Signal chizig'i */}
        <div className={`h-1.5 w-full animate-alarm bg-gradient-to-r ${L.ring}`} />

        <div className="px-5 pt-7 text-center sm:px-8">
          {/* Belgi — atrofida tarqaladigan halqa bilan */}
          <div className="relative mx-auto mb-5 h-20 w-20">
            <span className={`absolute inset-0 animate-ping rounded-full ${L.glow}`} />
            <span className={`absolute -inset-2 rounded-full ${L.glow} blur-xl`} />
            <div className={`relative grid h-20 w-20 animate-shake place-items-center rounded-full bg-gradient-to-br ${L.ring} text-white shadow-2xl`}>
              <Icon size={40} strokeWidth={2.2} />
            </div>
          </div>

          <p className={`text-[11px] font-black uppercase tracking-[.2em] ${L.text}`}>
            Rasmiy ogohlantirish
          </p>
          <h2 className="mt-2 text-[26px] font-black uppercase leading-[1.1] tracking-tight sm:text-[32px]">
            {L.title}
          </h2>
          <p className="mx-auto mt-3 max-w-[420px] text-[14px] font-medium leading-relaxed text-ink-600 dark:text-ink-300">
            {L.lead}
          </p>
        </div>

        <div className="space-y-4 p-5 sm:p-6">
          {/* Shkala */}
          <div>
            <div className="mb-2 flex items-end justify-between">
              <span className="text-[12px] font-bold uppercase tracking-wider text-ink-400">
                {periodLabel(data.period)} — ogohlantirishlar
              </span>
              <span className="text-[13px] font-black tabular-nums">
                <span className={L.text}>{data.count}</span>
                <span className="text-ink-400"> / {data.limit}</span>
              </span>
            </div>
            <WarnMeter count={data.count} limit={data.limit} />
          </div>

          {/* Asosiy tahdid — eng katta shrift shu yerda */}
          <div className={`rounded-2xl border-2 ${L.edge} bg-rose-50 p-4 text-center dark:bg-rose-950/40`}>
            <div className="flex items-center justify-center gap-2 text-rose-600 dark:text-rose-400">
              <Flame size={16} className="animate-alarm" />
              <span className="text-[11px] font-black uppercase tracking-[.18em]">Diqqat</span>
              <Flame size={16} className="animate-alarm" />
            </div>
            <p className="mt-2 text-[19px] font-black leading-snug tracking-tight text-rose-700 dark:text-rose-300 sm:text-[22px]">
              {farewell(left)}
            </p>
            <p className="mt-2 text-[13px] font-semibold leading-relaxed text-rose-600/90 dark:text-rose-300/80">
              Bir oyda {data.limit} tadan ortiq sababsiz ogohlantirish olgan xodim jamoani tark etadi.
              Hisobingiz bloklanadi va siz tizimga boshqa kira olmaysiz.
            </p>
          </div>

          {/* Ogohlantirishlarning o'zi */}
          <div className="space-y-2">
            <p className="text-[12px] font-bold uppercase tracking-wider text-ink-400">
              {list.length > 1 ? `${list.length} ta yangi ogohlantirish` : 'Ogohlantirish sababi'}
            </p>
            {list.map((w) => (
              <article key={w.id} className="rounded-2xl border-l-4 border-l-rose-600 bg-ink-50 p-3.5 dark:bg-white/5">
                <div className="flex items-start gap-2.5">
                  <Gavel size={17} className="mt-0.5 shrink-0 text-rose-600 dark:text-rose-400" />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[15px] font-extrabold leading-snug tracking-tight text-rose-700 dark:text-rose-300">
                      {w.reason}
                    </h3>
                    {w.note && (
                      <p className="mt-1 whitespace-pre-wrap text-[13.5px] leading-relaxed text-ink-600 dark:text-ink-300">{w.note}</p>
                    )}
                    <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] font-semibold text-ink-400">
                      <span className="flex items-center gap-1"><CalendarDays size={12} />{fmtDate(w.warn_date)}</span>
                      <span>Bergan: {w.admin_name || 'Administrator'}</span>
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>

          <p className="text-center text-[12.5px] font-medium leading-relaxed text-ink-500 dark:text-ink-400">
            Ogohlantirish hisobingizda qoladi va o‘chmaydi. Vazifalarni muddatida bajaring,
            ish tartibiga rioya qiling — bu sizning mas’uliyatingiz.
          </p>
        </div>

        <div className="border-t border-ink-100 bg-ink-50/70 p-4 dark:border-white/10 dark:bg-white/[.03] sm:p-5">
          <button onClick={confirm} disabled={busy}
            className={`btn w-full !py-3.5 !text-[14px] font-extrabold uppercase tracking-wide text-white shadow-lg ${L.btn}`}>
            {busy ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
            Tanishdim, mas’uliyatni qabul qilaman
          </button>
          <p className="mt-2.5 text-center text-[11.5px] text-ink-400">
            Tasdiqlamaguningizcha bu oyna yopilmaydi.
          </p>
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ————————————————— Bosh menyudagi bildirishnoma ————————————————— */

/** Ogohlantirishlar sahifasining manzili — bitta joyda */
const WARN_PATH = '/ogohlantirishlar';

/**
 * Bosh menyuda chiqadigan bildirishnoma: yangi ogohlantirish borligini aytadi va
 * bosilganda Ogohlantirishlar sahifasiga olib kiradi. Oyna esa o'sha yerda ochiladi —
 * shu sababli xodim avval nima bo'lganini ko'radi, keyin o'qib tasdiqlaydi.
 */
export function WarningNotice({ data, onOpen }) {
  const count = data?.unseen?.length || 0;
  if (!count) return null;
  const L = levelOf(data.level);

  return (
    <button type="button" onClick={onOpen}
      className={`flex w-full items-center gap-3 border-t-2 ${L.edge} bg-gradient-to-r ${L.ring}
        px-4 py-2.5 text-left text-white transition hover:brightness-110 active:scale-[.995] sm:px-6`}>
      <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/20">
        <span className="absolute inset-0 animate-ping rounded-xl bg-white/25" />
        <BellRing size={18} className="relative animate-shake" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-extrabold leading-tight tracking-tight">
          {count > 1 ? `Sizga ${count} ta yangi ogohlantirish berildi` : 'Sizga yangi ogohlantirish berildi'}
        </span>
        <span className="block truncate text-[11.5px] font-semibold text-white/85">
          Ochib o‘qish uchun bosing · {farewell(data.remaining ?? Math.max(0, WARN_LIMIT + 1 - data.count))}
        </span>
      </span>
      <span className="chip shrink-0 bg-white/20 text-white">
        Ko‘rish <ChevronRight size={13} />
      </span>
    </button>
  );
}

/**
 * Ilovaning istalgan sahifasida turadigan kuzatuvchi.
 * O'zi so'raydi, o'zi ko'rsatadi — sahifalarga hech narsa qo'shish shart emas.
 *
 * Ogohlantirishlar sahifasidan TASHQARIDA — bosh menyudagi bildirishnoma;
 * o'sha sahifaning O'ZIDA — yopib bo'lmaydigan oyna. Shu sababli xodim
 * ogohlantirishni o'zi ochib o'qiydi, lekin o'tkazib yubora olmaydi.
 */
export function WarningWatcher({ refreshKey }) {
  const [data, setData] = useState(null);
  const nav = useNavigate();
  const { pathname } = useLocation();

  const load = () => api.get('/warnings/alert').then(setData).catch(() => {});
  useEffect(() => { load(); }, [refreshKey]);

  if (!data?.unseen?.length) return null;
  const onPage = pathname === WARN_PATH || pathname.startsWith(`${WARN_PATH}/`);

  return onPage
    ? <WarningAlert data={data} onDone={() => setData({ ...data, unseen: [] })} />
    : <WarningNotice data={data} onOpen={() => nav(WARN_PATH)} />;
}

/**
 * Xodim o'z holatini doim ko'rib turadi: shu oyda nechta ogohlantirish olgan
 * va ishdan bo'shatilishigacha nechta qolgan. Ogohlantirishlar sahifasining boshida turadi.
 */
export function DisciplineCard({ data }) {
  if (!data) return null;
  const clean = !data.count;
  const left = data.remaining ?? Math.max(0, WARN_LIMIT + 1 - data.count);
  const L = levelOf(data.level);

  return (
    <section className={`card mb-4 overflow-hidden border-2 ${clean ? 'border-emerald-500/40' : L.edge}`}>
      <div className="flex items-center gap-3 p-4 sm:p-5">
        <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white shadow-lg
          ${clean ? 'bg-gradient-to-br from-emerald-500 to-teal-600' : `bg-gradient-to-br ${L.ring}`}`}>
          {clean ? <ShieldAlert size={24} /> : <Siren size={24} className="animate-alarm" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-black uppercase tracking-[.16em] text-ink-400">
            {periodLabel(data.period)} — intizom holati
          </p>
          <p className={`text-[17px] font-black tracking-tight ${clean ? 'text-emerald-600 dark:text-emerald-400' : L.text}`}>
            {clean
              ? 'Ogohlantirish yo‘q — shu ruhda davom eting'
              : farewell(left)}
          </p>
        </div>
      </div>
      <div className="border-t border-ink-100 p-4 dark:border-white/10 sm:px-5">
        <WarnMeter count={data.count} limit={data.limit} size="sm" />
        <p className="mt-2.5 text-[12px] font-semibold leading-relaxed text-ink-500 dark:text-ink-400">
          {clean
            ? `Bir oyda ${data.limit} tadan ortiq sababsiz ogohlantirish olgan xodim jamoani tark etadi.`
            : `${periodLabel(data.period)} oyida ${data.count} ta ogohlantirish olgansiz.`}
        </p>
      </div>
    </section>
  );
}

/* ————————————————— Ishdan bo'shatilgan ekrani ————————————————— */

/**
 * Kirishga urinayotgan (yoki sessiyasi uzilgan) ishdan bo'shatilgan xodim shuni ko'radi.
 * Bu yerda hech qanday forma yo'q — faqat qaror, sababi va nima qilish kerakligi.
 */
export function DismissedScreen({ data, onBack }) {
  const count = data?.count ?? 0;
  const limit = data?.limit ?? WARN_LIMIT;

  return (
    <div className="relative min-h-screen overflow-hidden bg-ink-950 px-5 py-10 text-white">
      {/* Fon — qizil yorug'lik */}
      <div className="pointer-events-none absolute -left-32 -top-32 h-[460px] w-[460px] rounded-full bg-rose-700/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -right-24 h-[420px] w-[420px] rounded-full bg-red-900/30 blur-3xl" />

      <div className="relative mx-auto flex min-h-[calc(100vh-5rem)] max-w-[620px] flex-col justify-center">
        <div className="animate-fade-up text-center">
          <div className="relative mx-auto mb-7 h-28 w-28">
            <span className="absolute inset-0 animate-ping rounded-full bg-rose-600/25" />
            <span className="absolute -inset-3 rounded-full bg-rose-700/30 blur-2xl" />
            <div className="relative grid h-28 w-28 animate-shake place-items-center rounded-full bg-gradient-to-br from-rose-600 to-red-900 shadow-2xl shadow-rose-900/50">
              <UserX size={56} strokeWidth={2.2} />
            </div>
          </div>

          <p className="text-[11px] font-black uppercase tracking-[.28em] text-rose-400">
            Kirish to‘xtatildi
          </p>
          <h1 className="mt-3 text-[32px] font-black uppercase leading-[1.05] tracking-tight sm:text-[44px]">
            Siz ishdan<br />bo‘shatildingiz
          </h1>
          {data?.full_name && (
            <p className="mt-3 text-[15px] font-bold text-white/80">{data.full_name}</p>
          )}
        </div>

        <div className="mt-7 animate-fade-up space-y-4 rounded-3xl border-2 border-rose-700/60 bg-white/[.04] p-5 backdrop-blur sm:p-7">
          <p className="text-[15px] font-semibold leading-relaxed text-white/85">
            <span className="font-black text-rose-300">{periodLabel(data?.period)}</span> oyida sizga
            <span className="font-black text-rose-300"> {count} ta</span> rasmiy ogohlantirish berildi.
            Ichki tartib qoidalariga ko‘ra bir oyda <span className="font-black">{limit} tadan ortiq</span> ogohlantirish
            olgan xodim bilan mehnat munosabatlari to‘xtatiladi.
          </p>

          <WarnMeter count={count} limit={limit} />

          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { icon: ShieldX, label: 'Ogohlantirish', value: `${count} ta` },
              { icon: Gavel, label: 'Ruxsat etilgan', value: `${limit} ta` },
              { icon: CalendarDays, label: 'Qaror sanasi', value: data?.at ? fmtDate(data.at) : '—' },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="rounded-2xl border border-white/10 bg-white/[.04] p-3.5 text-center">
                <Icon size={18} className="mx-auto text-rose-400" />
                <p className="mt-1.5 text-[11px] font-bold uppercase tracking-wider text-white/40">{label}</p>
                <p className="text-[15px] font-black tracking-tight">{value}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-rose-700/50 bg-rose-950/50 p-4">
            <p className="flex items-start gap-2.5 text-[14px] font-bold leading-relaxed text-rose-200">
              <Ban size={18} className="mt-0.5 shrink-0 animate-alarm" />
              Hisobingiz bloklandi. Vazifalar, maosh va ish ma’lumotlaringizga kirish yopildi.
            </p>
          </div>

          <p className="text-[13.5px] leading-relaxed text-white/55">
            Qaror ogohlantirishlar tarixiga asoslanadi va tizim tomonidan avtomatik
            qo‘llanildi. Agar buni xato deb hisoblasangiz — kompaniya administratori
            yoki bevosita rahbaringizga murojaat qiling. Hisobni faqat administrator qayta ochadi.
          </p>
        </div>

        <button onClick={onBack}
          className="btn mx-auto mt-6 !px-6 !py-3 border border-white/15 bg-white/5 text-[13.5px] font-bold text-white/80 hover:bg-white/10">
          Kirish sahifasiga qaytish
        </button>

        {data?.at && (
          <p className="mt-4 text-center text-[11.5px] text-white/30">
            Qaror {relative(data.at)} qabul qilindi
          </p>
        )}
      </div>
    </div>
  );
}

/* ————————————————— Admin uchun ————————————————— */

/**
 * Admin ogohlantirish berayotganda ko'radigan ogohlantirish: bu nechanchi bo'ladi
 * va shu bilan xodim ishdan bo'shatiladimi.
 */
export function WarnImpact({ stats }) {
  if (!stats) return null;
  const next = (stats.count || 0) + 1;
  const fires = next > (stats.limit || WARN_LIMIT);

  return (
    <div className={`rounded-2xl border-2 p-3.5 ${fires
      ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/40'
      : 'border-ink-200 bg-ink-50 dark:border-white/10 dark:bg-white/5'}`}>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="text-[11.5px] font-bold uppercase tracking-wider text-ink-500 dark:text-ink-400">
          {periodLabel(stats.period)}
        </span>
        <span className="text-[12.5px] font-black tabular-nums">
          {stats.count} / {stats.limit} ta
        </span>
      </div>
      <WarnMeter count={stats.count} limit={stats.limit} size="sm" />
      <p className={`mt-2.5 text-[13px] font-bold leading-snug ${fires
        ? 'text-rose-700 dark:text-rose-300'
        : 'text-ink-600 dark:text-ink-300'}`}>
        {fires ? (
          <span className="flex items-start gap-2">
            <Skull size={16} className="mt-0.5 shrink-0 animate-alarm" />
            Bu {next}-ogohlantirish — saqlansa xodim DARHOL jamoani tark etadi va tizimga kira olmaydi.
          </span>
        ) : (
          <span className="flex items-start gap-2">
            <ShieldAlert size={16} className="mt-0.5 shrink-0 text-amber-500" />
            Bu {next}-ogohlantirish bo‘ladi. {farewell((stats.limit || WARN_LIMIT) + 1 - next)}.
          </span>
        )}
      </p>
    </div>
  );
}
