/**
 * Muddat (deadline) — tanlash va tarix.
 *
 *   DeadlinePicker  — kalendar, tez tanlash va vaqt; `<input type="datetime-local">` o'rniga.
 *   DeadlineHistory — muddat qachon, kim tomonidan va qaysi sanaga ko'chirilgani.
 *
 * VAQT ZONASI: butun tizimdagidek, bu yerda ham sana «devor vaqti» matni sifatida
 * ishlanadi — "YYYY-MM-DDTHH:mm". Kalendar hisob-kitobi `Date.UTC` bilan qilinadi,
 * chunki u brauzer zonasidan qat'i nazar bir xil ishlaydi; `new Date(y, m, d)` esa
 * foydalanuvchi zonasiga qarab bir kun surilib ketishi mumkin edi.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  Calendar, ChevronLeft, ChevronRight, Clock, X, Check, History,
  CalendarClock, CalendarX2, ArrowRight, ChevronDown, CalendarPlus,
} from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { Avatar } from './UI.jsx';
import { MONTHS, todayInput, deadlineInfo, fmtDateTime, relative } from '../lib/utils.js';

/* ————————————————— Sana yordamchilari (zonasiz, sof kalendar) ————————————————— */

const pad = (n) => String(n).padStart(2, '0');
const ymd = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;

/** "2026-08-28T18:00" → { date: "2026-08-28", time: "18:00" } */
const parseValue = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(String(v || ''));
  return m ? { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}` } : null;
};

const partsOf = (dateStr) => {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  return { y, m: m - 1, d };
};

/** Sanani n kunga suradi — oy va yil chegarasini o'zi hal qiladi */
const shiftDays = (dateStr, n) => {
  const { y, m, d } = partsOf(dateStr);
  const t = new Date(Date.UTC(y, m, d + n));
  return ymd(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate());
};

const daysInMonth = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

/** Oyning 1-kuni haftaning nechanchi kuni — 0 = dushanba (bizda hafta dushanbadan) */
const firstWeekday = (y, m) => (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7;

/** Ikki sanani solishtirish uchun tartib raqami */
const rank = (dateStr) => { const { y, m, d } = partsOf(dateStr); return Date.UTC(y, m, d); };

const WEEK = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];

/* ————————————————— Tanlagich ————————————————— */

/**
 * Muddat tanlash. Qiymat — forma kutadigan "YYYY-MM-DDTHH:mm" matni yoki bo'sh satr.
 *
 * Ro'yxat ATAYLAB joyida ochiladi (pastga tushmaydi): komponent modal ichida
 * turadi, modal esa o'zi aylanadi va tushadigan oynani qirqib tashlagan bo'lardi.
 */
export function DeadlinePicker({ value, onChange }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);

  // Ish kuni tugash vaqti — muddat uchun eng tabiiy soat
  const defaultTime = String(user?.work_to || '18:00').slice(0, 5) || '18:00';

  const parsed = parseValue(value);
  const today = todayInput();
  const time = parsed?.time || defaultTime;

  // Ko'rsatilayotgan oy: tanlangan sana bor bo'lsa o'sha, yo'q bo'lsa joriy oy
  const [view, setView] = useState(() => partsOf(parsed?.date || today));
  useEffect(() => {
    if (open) setView(partsOf(parseValue(value)?.date || todayInput()));
  }, [open, value]);

  const set = (date, t = time) => onChange(`${date}T${t}`);
  const clear = () => { onChange(''); setOpen(false); };

  /** Tez tanlash — kunlik ishda eng ko'p kerak bo'ladiganlari */
  const presets = [
    { label: 'Bugun', date: today },
    { label: 'Ertaga', date: shiftDays(today, 1) },
    { label: '3 kundan', date: shiftDays(today, 3) },
    { label: 'Bir hafta', date: shiftDays(today, 7) },
  ];

  const info = deadlineInfo(parsed ? `${parsed.date} ${parsed.time}` : null);
  const TONE = {
    danger: 'text-rose-600 dark:text-rose-400',
    warn: 'text-amber-600 dark:text-amber-400',
    muted: 'text-ink-500 dark:text-ink-400',
  };

  const cells = useMemo(() => {
    const lead = firstWeekday(view.y, view.m);
    const total = daysInMonth(view.y, view.m);
    return [...Array(lead).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)];
  }, [view]);

  const monthLabel = `${MONTHS[view.m][0].toUpperCase()}${MONTHS[view.m].slice(1)} ${view.y}`;
  const step = (n) => setView(({ y, m }) => {
    const t = new Date(Date.UTC(y, m + n, 1));
    return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: 1 };
  });

  return (
    <div className={`rounded-xl border transition ${open
      ? 'border-brand-400 ring-4 ring-brand-500/10 dark:border-brand-500'
      : 'border-ink-200 dark:border-white/10'}`}>

      {/* Yopiq holat — tanlangan muddat odam tilida */}
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left">
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${parsed
          ? 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300'
          : 'bg-ink-100 text-ink-400 dark:bg-white/10'}`}>
          {parsed ? <CalendarClock size={17} /> : <CalendarPlus size={17} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-[14px] font-semibold ${parsed ? '' : 'text-ink-400'}`}>
            {parsed ? info.text : 'Muddat belgilanmagan'}
          </span>
          {parsed && (
            <span className={`block truncate text-[11.5px] ${TONE[info.tone] || TONE.muted}`}>
              {fmtDateTime(`${parsed.date} ${parsed.time}`)}
            </span>
          )}
        </span>
        {parsed && (
          <span role="button" tabIndex={-1} title="Muddatni olib tashlash"
            onClick={(e) => { e.stopPropagation(); clear(); }}
            className="shrink-0 rounded-lg p-1.5 text-ink-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
            <X size={15} />
          </span>
        )}
        <ChevronDown size={17} className={`shrink-0 text-ink-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="animate-fade-up space-y-3 border-t border-ink-100 p-3 dark:border-white/10">

          {/* Tez tanlash */}
          <div className="grid grid-cols-4 gap-1.5">
            {presets.map((p) => {
              const on = parsed?.date === p.date;
              return (
                <button type="button" key={p.label} onClick={() => set(p.date)}
                  className={`rounded-lg px-1 py-2 text-[12px] font-semibold transition ${on
                    ? 'bg-brand-600 text-white shadow-lg shadow-brand-600/20'
                    : 'bg-ink-100 text-ink-600 hover:bg-ink-200 dark:bg-white/5 dark:text-ink-300 dark:hover:bg-white/10'}`}>
                  {p.label}
                </button>
              );
            })}
          </div>

          {/* Kalendar */}
          <div className="rounded-xl border border-ink-100 p-2.5 dark:border-white/10">
            <div className="mb-2 flex items-center justify-between">
              <button type="button" onClick={() => step(-1)} title="Oldingi oy"
                className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 transition hover:bg-ink-100 dark:hover:bg-white/10">
                <ChevronLeft size={17} />
              </button>
              <span className="text-[13.5px] font-bold tracking-tight">{monthLabel}</span>
              <button type="button" onClick={() => step(1)} title="Keyingi oy"
                className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 transition hover:bg-ink-100 dark:hover:bg-white/10">
                <ChevronRight size={17} />
              </button>
            </div>

            <div className="mb-1 grid grid-cols-7 gap-1">
              {WEEK.map((w, i) => (
                <span key={w} className={`text-center text-[10.5px] font-bold uppercase tracking-wide
                  ${i > 4 ? 'text-rose-400' : 'text-ink-400'}`}>{w}</span>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {cells.map((day, i) => {
                if (!day) return <span key={`x${i}`} />;
                const date = ymd(view.y, view.m, day);
                const on = parsed?.date === date;
                const isToday = date === today;
                const past = rank(date) < rank(today);
                return (
                  <button type="button" key={date} onClick={() => set(date)}
                    className={`grid h-9 place-items-center rounded-lg text-[13px] font-semibold transition
                      ${on ? 'bg-brand-600 text-white shadow-lg shadow-brand-600/25'
                        : isToday ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-300 dark:bg-brand-500/15 dark:text-brand-300 dark:ring-brand-500/40'
                          : past ? 'text-ink-300 hover:bg-ink-100 dark:text-ink-600 dark:hover:bg-white/5'
                            : 'text-ink-700 hover:bg-ink-100 dark:text-ink-200 dark:hover:bg-white/10'}`}>
                    {day}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Vaqt */}
          <div className="rounded-xl border border-ink-100 p-2.5 dark:border-white/10">
            <div className="mb-2 flex items-center gap-2">
              <Clock size={14} className="shrink-0 text-ink-400" />
              <span className="flex-1 text-[12px] font-bold uppercase tracking-wide text-ink-400">Soat</span>
              <input type="time" value={time}
                onChange={(e) => set(parsed?.date || today, e.target.value || defaultTime)}
                className="field !w-auto !py-1.5 !text-[13px] font-semibold" />
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {['10:00', '12:00', '14:00', '18:00', '21:00'].map((t) => (
                <button type="button" key={t} onClick={() => set(parsed?.date || today, t)}
                  className={`rounded-lg py-1.5 text-[12px] font-semibold transition ${time === t
                    ? 'bg-brand-600 text-white'
                    : 'bg-ink-100 text-ink-600 hover:bg-ink-200 dark:bg-white/5 dark:text-ink-300 dark:hover:bg-white/10'}`}>
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2">
            <button type="button" onClick={clear} className="btn-ghost flex-1 !py-2 !text-[12.5px]">
              <CalendarX2 size={14} /> Muddatsiz
            </button>
            <button type="button" onClick={() => setOpen(false)} className="btn-primary flex-1 !py-2 !text-[12.5px]">
              <Check size={14} /> Tayyor
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ————————————————— Tarix ————————————————— */

/** Ikki muddat orasidagi farq — «3 kun kechiktirildi» */
const shiftLabel = (from, to) => {
  if (!from || !to) return null;
  const a = new Date(String(from).replace(' ', 'T') + 'Z').getTime();
  const b = new Date(String(to).replace(' ', 'T') + 'Z').getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) return null;
  const mins = Math.round(Math.abs(b - a) / 60000);
  const later = b > a;
  const size = mins >= 1440
    ? `${Math.round(mins / 1440)} kun`
    : mins >= 60 ? `${Math.round(mins / 60)} soat` : `${mins} daqiqa`;
  return { text: `${size} ${later ? 'kechiktirildi' : 'oldinga surildi'}`, later };
};

/**
 * Muddat tarixi — vazifa oynasidagi kichik bo'lim.
 * Bitta yozuv bo'lsa (faqat belgilangan) — ro'yxat yopiq turadi, chunki
 * aytadigan gapi yo'q; o'zgarish bo'lsa darhol ochiq chiqadi.
 */
export function DeadlineHistory({ items = [] }) {
  const changes = items.filter((h) => h.old_deadline);   // haqiqiy o'zgarishlar
  const [open, setOpen] = useState(changes.length > 0);
  if (!items.length) return null;

  return (
    <div className="rounded-2xl border border-ink-100 dark:border-white/10">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left">
        <History size={15} className="shrink-0 text-ink-400" />
        <span className="min-w-0 flex-1">
          <span className="block text-[12.5px] font-bold">Muddat tarixi</span>
          <span className="block truncate text-[11.5px] text-ink-400">
            {changes.length
              ? `${changes.length} marta o‘zgartirilgan`
              : 'Belgilangandan beri o‘zgarmagan'}
          </span>
        </span>
        {changes.length > 0 && (
          <span className="chip shrink-0 bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
            {changes.length}
          </span>
        )}
        <ChevronDown size={16} className={`shrink-0 text-ink-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <ul className="animate-fade-up space-y-2.5 border-t border-ink-100 p-3 dark:border-white/10">
          {items.map((h) => {
            const moved = shiftLabel(h.old_deadline, h.new_deadline);
            return (
              <li key={h.id} className="flex items-start gap-2.5">
                <Avatar name={h.user_name || '—'} src={h.user_avatar} size="xs" />
                <div className="min-w-0 flex-1">
                  {/* Uch holat: belgilandi · ko'chirildi · olib tashlandi */}
                  {!h.old_deadline ? (
                    <p className="flex flex-wrap items-center gap-1.5 text-[12.5px] font-semibold">
                      <Calendar size={12} className="shrink-0 text-brand-500" />
                      Muddat belgilandi:
                      <span className="font-bold">{fmtDateTime(h.new_deadline)}</span>
                    </p>
                  ) : !h.new_deadline ? (
                    <p className="flex flex-wrap items-center gap-1.5 text-[12.5px] font-semibold text-ink-500 dark:text-ink-400">
                      <CalendarX2 size={12} className="shrink-0" />
                      Muddat olib tashlandi
                      <span className="text-ink-400 line-through">{fmtDateTime(h.old_deadline)}</span>
                    </p>
                  ) : (
                    <p className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
                      <span className="text-ink-400 line-through">{fmtDateTime(h.old_deadline)}</span>
                      <ArrowRight size={12} className="shrink-0 text-ink-400" />
                      <span className="font-bold">{fmtDateTime(h.new_deadline)}</span>
                      {moved && (
                        <span className={`chip ${moved.later
                          ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300'
                          : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'}`}>
                          {moved.text}
                        </span>
                      )}
                    </p>
                  )}
                  <p className="mt-0.5 text-[11px] text-ink-400">
                    {h.user_name || 'Noma’lum'} • {relative(h.created_at)}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
