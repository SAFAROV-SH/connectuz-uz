/**
 * Mijozlar fikri — `connectuz.uz/client-feedback` so'rovnomasining javoblari.
 *
 * Eski `client-feedback/admin.php` ning o'rnini bosadi: statistika,
 * filtrlar, ro'yxat va CSV — alohida parolsiz, panelning o'z kirishi
 * bilan. FAQAT O'QIYDI.
 *
 * ── TUZILISH ─────────────────────────────────────────────────────
 *
 *   sarlavha       — qidiruv, sana, "izohlilar" va faol filtrlar qatori
 *   ko'rsatkichlar — to'rtta asosiy raqam
 *   grafik         — kunlik fikrlar (ustunni bosish = o'sha kun)
 *   o'ng ustun     — javoblar va mavzular taqsimoti (qatorni bosish = filtr)
 *   ro'yxat        — fikrlar
 *
 * Har bir taqsimot qatori va mavzu belgisi FILTR: operator "Yomon" ni
 * yoki "Narxlar" ni bosib, darhol o'sha mijozlarning gapini o'qiydi.
 * Filtrlar tepada o'chiriladigan belgilar bo'lib turadi — qaysi to'plamga
 * qarab turgani doim ko'rinsin.
 */
import { useEffect, useMemo, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBars, faCalendarDays, faChartColumn, faChevronDown, faCommentDots, faFilter, faCommentSlash, faFaceFrown,
  faFaceMeh, faFaceSmile, faFileArrowDown, faLocationDot, faMagnifyingGlass, faPhone,
  faRotate, faTag, faTriangleExclamation, faTruckFast, faXmark,
} from '@fortawesome/free-solid-svg-icons';
import { useFeedback } from '../hooks/useFeedback';
import { feedbackCsvUrl } from '../lib/api';
import { dateTime, phone as fmtPhone, relative, telHref } from '../lib/format';

// ── Ranglar ──────────────────────────────────────────────────────
// BRAND — panelning asosiy rangi (taxta va menyu bilan bir xil).
// OK / WARN / BAD — HOLAT ranglari: faqat javobning yaxshi-yomonligini
// bildiradi va doim matnli yorliq bilan chiqadi, hech qachon yolg'iz.
const BRAND = 'oklch(0.52 0.13 256)';
const OK = 'oklch(0.58 0.13 155)';
const INFO = 'oklch(0.60 0.11 235)';
const WARN = 'oklch(0.68 0.14 70)';
const BAD = 'oklch(0.57 0.19 25)';
const PAGE = 30;

const soft = (c, p = 12) => `color-mix(in oklch, ${c} ${p}%, transparent)`;
const DIM = { color: 'var(--text-dim)' };

// Variantlar — `src/feedback.js` (va so'rovnomaning `inc/db.php`) bilan bir xil.
const QUESTIONS = [
  {
    key: 'quality', col: 'product_quality', title: 'Mahsulot sifati', short: 'Mahsulot',
    opts: [['alo', 'A‘lo', OK], ['ortacha', 'O‘rtacha', WARN], ['yomon', 'Yomon', BAD]],
  },
  {
    key: 'time', col: 'delivery_time', title: 'Yetkazish muddati', short: 'Muddat',
    opts: [['1-3', '1–3 kunda', OK], ['3-5', '3–5 kunda', INFO], ['6-7', '6–7 kunda', WARN], ['kech', 'Kech qoldi', BAD]],
  },
  {
    key: 'pickup', col: 'pickup_ease', title: 'Topshirish punkti', short: 'Punkt',
    opts: [['oson', 'Oson va qulay', OK], ['qiynaldim', 'Biroz qiynaldim', WARN]],
  },
];
const OPT = Object.fromEntries(QUESTIONS.map((qq) => [qq.key, Object.fromEntries(qq.opts.map(([k, l, c]) => [k, { l, c }]))]));
const FACE = { alo: faFaceSmile, ortacha: faFaceMeh, yomon: faFaceFrown };

// So'rovnomadagi mavzu tugmalari — `src/feedback.js` dagi TOPICS bilan bir xil.
const TOPICS = ['Tezroq yetkazish', 'Qadoqlash', 'Mahsulot tanlovi', 'Narxlar', 'Operator xizmati'];
const TOPIC_RE = new RegExp(`^\\s*(${TOPICS.join('|')}):\\s*(.*)$`);

/**
 * Taklif matnini mavzu va gapga ajratadi.
 *
 * Mijoz mavzu tugmasini bossa, matnga `Narxlar: ` qatori qo'shiladi.
 * Ko'pincha undan keyin hech narsa yozilmaydi — xom ko'rinishda
 * "Mahsulot tanlovi:" degan yarim gap chiqib qolardi.
 */
function parseSuggestion(s) {
  const topics = [];
  const lines = [];
  for (const line of String(s || '').split(/\r?\n/)) {
    const m = line.match(TOPIC_RE);
    if (m) {
      if (!topics.includes(m[1])) topics.push(m[1]);
      if (m[2].trim()) lines.push(m[2].trim());
    } else if (line.trim()) {
      lines.push(line.trim());
    }
  }
  return { topics, text: lines.join('\n') };
}

/** So'rovnomada raqam ba'zan kodsiz (`901234567`) yoziladi — ko'rinish bir xil bo'lsin. */
const telefon = (raw) => {
  const d = String(raw || '').replace(/\D/g, '');
  return fmtPhone(d.length === 9 ? `998${d}` : raw);
};

/** Qidirilgan so'zni matnda belgilaydi. */
function Highlight({ text, q }) {
  if (!q) return text;
  const esc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.split(new RegExp(`(${esc})`, 'gi')).map((part, i) => (
    i % 2
      ? <mark key={i} className="rounded px-0.5" style={{ background: soft(WARN, 35), color: 'inherit' }}>{part}</mark>
      : part
  ));
}

// ── Sana ─────────────────────────────────────────────────────────
// Kun chegarasi brauzer (Toshkent) vaqtida.
const kunBoshi = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const kunOxiri = (d) => { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; };
const DATES = [
  { key: 'all', label: 'Hammasi', range: () => ({}) },
  { key: 'today', label: 'Bugun', range: () => ({ from: kunBoshi(new Date()) }) },
  { key: '7', label: '7 kun', range: () => ({ from: kunBoshi(Date.now() - 6 * 864e5) }) },
  { key: '30', label: '30 kun', range: () => ({ from: kunBoshi(Date.now() - 29 * 864e5) }) },
];
const toInput = (d) => (d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '');
const fromInput = (v, end) => (v ? (end ? kunOxiri : kunBoshi)(`${v}T00:00`) : null);
const OYLAR = ['yan', 'fev', 'mar', 'apr', 'may', 'iyun', 'iyul', 'avg', 'sen', 'okt', 'noy', 'dek'];
const kunNomi = (key) => { const [, m, d] = key.split('-'); return `${Number(d)}-${OYLAR[Number(m) - 1]}`; };
const qisqaSana = (d) => `${d.getDate()}-${OYLAR[d.getMonth()]}`;

const pct = (n, t) => (t ? Math.round((n / t) * 100) : 0);
const BOSH = { quality: '', time: '', pickup: '', topic: '', text: false, q: '', from: null, to: null };

// ── Kichik qismlar ───────────────────────────────────────────────
function Card({ className = '', style, children }) {
  return (
    <section className={`rounded-2xl border ${className}`}
             style={{ background: 'var(--surface)', borderColor: 'var(--border)', ...style }}>
      {children}
    </section>
  );
}

/**
 * 100% ga to'ldirilgan ingichka chiziq — har javobning ulushi.
 * Bo'laklar orasida 2px tirqish: qo'shni ranglar bir-biriga qo'shilib
 * ketmasin. Ma'nosi pastidagi matnda yozilgan — rang yolg'iz emas.
 */
function Meter({ parts, total }) {
  return (
    <div className="flex h-1.5 w-full gap-[2px] overflow-hidden rounded-full" style={{ background: 'var(--surface-2)' }}
         role="img" aria-label={parts.map((p) => `${p.l}: ${p.n}`).join(', ')}>
      {total > 0 && parts.filter((p) => p.n > 0).map((p) => (
        <span key={p.l} className="h-full first:rounded-l-full last:rounded-r-full"
              style={{ width: `${(p.n / total) * 100}%`, background: p.c }} />
      ))}
    </div>
  );
}

function Kpi({ icon, color, label, value, unit, meter, foot }) {
  return (
    <Card className="flex min-w-0 flex-col gap-2.5 p-3.5 sm:p-4">
      <div className="flex items-center gap-2">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
              style={{ background: soft(color, 14), color }}>
          <FontAwesomeIcon icon={icon} className="text-[12px]" />
        </span>
        <span className="min-w-0 text-[12px] font-medium leading-tight" style={DIM}>{label}</span>
      </div>
      <p className="text-[28px] font-extrabold leading-none tracking-tight tabular-nums">
        {value}
        {unit && <span className="ml-0.5 text-base font-bold" style={DIM}>{unit}</span>}
      </p>
      {meter}
      <p className="text-[11.5px] leading-snug" style={DIM}>{foot}</p>
    </Card>
  );
}

/** Taqsimot qatori — bosilsa filtr. */
function DistRow({ label, n, total, bar, color, active, onClick, dot = true }) {
  // `total` bor — ulush (%), yo'q — `bar` (eng kattasiga nisbatan).
  const kenglik = total != null ? pct(n, total) : bar;
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
            title={active ? 'Filtrni olib tashlash' : 'Shu javob bo‘yicha filtrlash'}
            className="w-full rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[var(--surface-2)]"
            style={active ? { background: soft(color, 12) } : undefined}>
      <span className="flex items-center gap-2 text-[12.5px]">
        {dot
          ? <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
          : <FontAwesomeIcon icon={faTag} className="w-2 text-[9px]" style={{ color }} />}
        <span className="min-w-0 flex-1 truncate" style={{ fontWeight: active ? 650 : 450 }}>{label}</span>
        <span className="font-semibold tabular-nums" style={n ? undefined : DIM}>{n}</span>
        {total != null && <span className="w-9 text-right text-[11px] tabular-nums" style={DIM}>{pct(n, total)}%</span>}
      </span>
      <span className="mt-1 block h-1 overflow-hidden rounded-full" style={{ background: 'var(--surface-2)' }}>
        <span className="block h-full rounded-full transition-[width] duration-300"
              style={{ width: `${kenglik}%`, background: color }} />
      </span>
    </button>
  );
}

/**
 * Kunlik fikrlar — bitta qator, bitta rang (legend shart emas, sarlavha
 * aytib turibdi). Ustun ustiga kelinsa — aniq son, bosilsa — o'sha kun
 * bo'yicha filtr.
 */
function DailyChart({ daily, onPickDay, activeDay }) {
  const [hover, setHover] = useState(null);
  const max = Math.max(1, ...daily.map((d) => d.n));
  const jami = daily.reduce((s, d) => s + d.n, 0);
  const h = hover != null ? daily[hover] : null;
  const belgilar = daily.length > 2 ? [0, Math.floor((daily.length - 1) / 2), daily.length - 1] : daily.map((_, i) => i);

  return (
    <Card className="p-3.5 sm:p-4">
      <div className="mb-4 flex flex-wrap items-baseline gap-x-2">
        <h2 className="text-[13px] font-bold">Kunlik fikrlar</h2>
        <span className="text-[11.5px]" style={DIM}>
          {daily.length > 0 && `${kunNomi(daily[0].day)} – ${kunNomi(daily[daily.length - 1].day)} · ${jami} ta`}
        </span>
        <span className="ml-auto hidden text-[11px] sm:inline" style={DIM}>ustunni bosing — o‘sha kun</span>
      </div>

      <div className="relative">
        {/* Eng yuqori qiymat chizig'i — o'q o'rnida, sokin */}
        <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed" style={{ borderColor: 'var(--border)' }} />
        <span className="pointer-events-none absolute -top-2 right-0 pl-1 text-[10px] tabular-nums"
              style={{ ...DIM, background: 'var(--surface)' }}>{max}</span>

        <div className="flex h-24 items-end gap-[2px] pr-5" onMouseLeave={() => setHover(null)}>
          {daily.map((d, i) => {
            const faol = activeDay === d.day;
            const xira = (hover != null && hover !== i) || (activeDay && !faol);
            return (
              <button key={d.day} type="button"
                      onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
                      onClick={() => d.n > 0 && onPickDay(d.day)}
                      aria-label={`${kunNomi(d.day)}: ${d.n} ta fikr`}
                      className="flex h-full min-w-0 flex-1 items-end"
                      style={{ cursor: d.n > 0 ? 'pointer' : 'default' }}>
                <span className="block w-full rounded-t-[4px] transition-opacity"
                      style={{
                        height: d.n ? `${Math.max(6, (d.n / max) * 100)}%` : '2px',
                        background: d.n ? BRAND : 'var(--border)',
                        opacity: xira ? 0.4 : 1,
                      }} />
              </button>
            );
          })}
        </div>

        {h && (
          <div className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 -translate-y-[calc(100%+6px)] whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-[11.5px] shadow-lg"
               style={{
                 left: `clamp(56px, ${((hover + 0.5) / daily.length) * 100}%, calc(100% - 56px))`,
                 background: 'var(--surface)', borderColor: 'var(--border)',
               }}>
            <span style={DIM}>{kunNomi(h.day)}</span>
            <b className="ml-1.5 tabular-nums">{h.n} ta fikr</b>
          </div>
        )}
      </div>

      <div className="relative mr-5 mt-1.5 h-3.5 text-[10.5px] tabular-nums" style={DIM}>
        {belgilar.map((i) => (
          <span key={i} className="absolute top-0 whitespace-nowrap"
                style={i === 0 ? { left: 0 } : i === daily.length - 1 ? { right: 0 }
                  : { left: `${((i + 0.5) / daily.length) * 100}%`, transform: 'translateX(-50%)' }}>
            {kunNomi(daily[i].day)}
          </span>
        ))}
      </div>
    </Card>
  );
}

/** Bitta fikr. */
function FeedbackCard({ r, q, onTopic, activeTopic }) {
  const { topics, text } = useMemo(() => parseSuggestion(r.suggestion), [r.suggestion]);
  const sifat = OPT.quality[r.quality] || { l: r.quality, c: 'var(--border)' };
  const muddat = OPT.time[r.time] || { l: r.time };
  const punkt = OPT.pickup[r.pickup] || { l: r.pickup };

  return (
    <article className="relative overflow-hidden rounded-2xl border p-3.5 pl-4 sm:p-4 sm:pl-5"
             style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
      {/* Chapdagi chiziq — mahsulot bahosi, ro'yxatni ko'z bilan tez saralash uchun */}
      <span className="absolute inset-y-0 left-0 w-[3px]" style={{ background: sifat.c }} />

      <header className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
              style={{ background: soft(sifat.c, 14), color: sifat.c }}>
          <FontAwesomeIcon icon={FACE[r.quality] || faFaceMeh} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-semibold">Mahsulot: {sifat.l}</p>
          <p className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px]" style={DIM}>
            <span className="inline-flex items-center gap-1.5">
              <FontAwesomeIcon icon={faTruckFast} className="text-[10px]" style={{ color: muddat.c }} />
              {muddat.l}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <FontAwesomeIcon icon={faLocationDot} className="text-[10px]" style={{ color: punkt.c }} />
              Punkt: {String(punkt.l).toLowerCase()}
            </span>
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[11.5px] font-medium">{relative(r.createdAt)}</p>
          <p className="text-[10.5px] tabular-nums" style={DIM}>#{r.id} · {dateTime(r.createdAt)}</p>
        </div>
      </header>

      {topics.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {topics.map((tp) => (
            <button key={tp} type="button" onClick={() => onTopic(tp)}
                    title={activeTopic === tp ? 'Filtrni olib tashlash' : 'Shu mavzu bo‘yicha filtrlash'}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold"
                    style={{ background: soft(BRAND, activeTopic === tp ? 22 : 10), color: BRAND }}>
              <FontAwesomeIcon icon={faTag} className="text-[9px]" />
              {tp}
            </button>
          ))}
        </div>
      )}

      {text ? (
        <p className="mt-2.5 whitespace-pre-wrap break-words text-[14px] leading-relaxed">
          <Highlight text={text} q={q} />
        </p>
      ) : (
        <p className="mt-2.5 text-[12.5px] italic" style={DIM}>
          {topics.length ? 'Mavzu belgilangan, izoh yozilmagan' : 'Izoh yozilmagan'}
        </p>
      )}

      {r.phone && (
        <a href={telHref(telefon(r.phone))}
           className="mt-3 inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[12.5px] font-semibold tabular-nums"
           style={{ borderColor: soft(BRAND, 30), color: BRAND, background: soft(BRAND, 6) }}>
          <FontAwesomeIcon icon={faPhone} className="text-[10px]" />
          <Highlight text={telefon(r.phone)} q={q} />
        </a>
      )}
    </article>
  );
}

function Skeleton() {
  const blok = (cls) => <div className={`animate-pulse rounded-2xl ${cls}`} style={{ background: 'var(--border)', opacity: 0.45 }} />;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i}>{blok('h-[124px]')}</div>)}</div>
      {blok('h-[160px]')}
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-2.5">{blok('h-28')}{blok('h-28')}{blok('h-28')}</div>
        {blok('h-72')}
      </div>
    </div>
  );
}

const fieldStyle = { background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text)' };
const segFaol = { background: 'var(--surface)', color: BRAND, boxShadow: '0 1px 2px oklch(0 0 0 / 0.10)' };

// ── Bo'lim ───────────────────────────────────────────────────────
export default function Feedback({ onMenu }) {
  const [qInput, setQInput] = useState('');
  const [f, setF] = useState(BOSH);
  const [oraliq, setOraliq] = useState(false);
  // Telefonda taqsimot sukut bo'yicha yig'iq — ro'yxat ekranning tepasida tursin.
  const [taqsimot, setTaqsimot] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  const set = (patch) => setF((o) => ({ ...o, ...patch }));
  const toggle = (key, val) => setF((o) => ({ ...o, [key]: o[key] === val ? '' : val }));

  // Server uchun ko'rinish — sanalar ISO, bo'sh qiymatlar tushib qoladi.
  const params = useMemo(() => ({
    quality: f.quality, time: f.time, pickup: f.pickup, topic: f.topic,
    text: f.text ? '1' : '', q: f.q,
    from: f.from?.toISOString(), to: f.to?.toISOString(),
  }), [f]);

  useEffect(() => { setLimit(PAGE); }, [params]);

  // Qidiruv yozilgach biroz kutib qo'llanadi — har harfda so'rov ketmasin.
  useEffect(() => {
    const tm = setTimeout(() => set({ q: qInput.trim() }), 350);
    return () => clearTimeout(tm);
  }, [qInput]);

  const { data, isLoading, error, refetch, isFetching } = useFeedback({ ...params, limit });
  const rows = data?.data || [];
  const st = data?.stats;
  const counts = data?.counts;
  const t = st?.total || 0;

  const faolSana = !f.to ? DATES.find((d) => toInput(d.range().from) === toInput(f.from))?.key : null;
  const birKun = f.from && f.to && toInput(f.from) === toInput(f.to) ? toInput(f.from) : null;

  // Faol filtrlar — o'chiriladigan belgilar.
  const chips = [
    ...QUESTIONS.filter((qq) => f[qq.key]).map((qq) => ({
      key: qq.key, label: `${qq.short}: ${OPT[qq.key][f[qq.key]].l}`, color: OPT[qq.key][f[qq.key]].c,
      clear: () => set({ [qq.key]: '' }),
    })),
    f.topic && { key: 'topic', label: `Mavzu: ${f.topic}`, color: BRAND, clear: () => set({ topic: '' }) },
    f.text && { key: 'text', label: 'Faqat izohlilar', color: BRAND, clear: () => set({ text: false }) },
    f.q && { key: 'q', label: `“${f.q}”`, color: BRAND, clear: () => setQInput('') },
    (f.from || f.to) && !faolSana && {
      key: 'date', color: BRAND, clear: () => { set({ from: null, to: null }); setOraliq(false); },
      label: birKun ? qisqaSana(f.from) : `${f.from ? qisqaSana(f.from) : '…'} – ${f.to ? qisqaSana(f.to) : 'bugun'}`,
    },
  ].filter(Boolean);

  const tozala = () => { setQInput(''); setF(BOSH); setOraliq(false); };

  const ulush = (i, col) => QUESTIONS[i].opts.map(([k, l, c]) => ({ l, c, n: counts[col][k] }));
  const quality = counts && ulush(0, 'product_quality');
  const time = counts && ulush(1, 'delivery_time');
  const pickup = counts && ulush(2, 'pickup_ease');
  const topicMax = Math.max(1, ...(data?.topics || []).map((x) => x.n));

  return (
    <div className="flex h-full min-w-0 flex-col">
      {/* ── Sarlavha ── */}
      <header className="shrink-0 border-b px-3 py-2.5 sm:px-5"
              style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
        <div className="flex items-center gap-2">
          <button onClick={onMenu} aria-label="Menyu"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border lg:hidden"
                  style={{ borderColor: 'var(--border)', color: 'var(--text-dim)' }}>
            <FontAwesomeIcon icon={faBars} className="text-xs" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-sm font-semibold">Mijozlar fikri</h1>
            <p className="truncate text-[11px]" style={DIM}>
              {st
                ? <>{t} ta fikr{st.today > 0 && <> · <b style={{ color: OK }}>bugun +{st.today}</b></>} · xariddan keyingi so‘rovnoma</>
                : 'Xariddan keyingi so‘rovnoma'}
            </p>
          </div>
          <a href={feedbackCsvUrl(params)} title="Ko‘rinib turgan ro‘yxatni Excel (CSV) qilib yuklash"
             className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium"
             style={{ borderColor: 'var(--border)', color: 'var(--text)' }}>
            <FontAwesomeIcon icon={faFileArrowDown} className="text-xs" style={{ color: OK }} />
            <span className="hidden sm:inline">Excel</span>
          </a>
          <button onClick={() => refetch()} aria-label="Yangilash" title="Yangilash"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
                  style={{ borderColor: 'var(--border)', color: 'var(--text-dim)' }}>
            <FontAwesomeIcon icon={faRotate} spin={isFetching} className="text-xs" />
          </button>
        </div>

        {/* Qidiruv, sana, izohlilar */}
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <div className="relative order-1 min-w-0 flex-1">
            <FontAwesomeIcon icon={faMagnifyingGlass}
                             className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px]" style={DIM} />
            <input value={qInput} onChange={(e) => setQInput(e.target.value)}
                   placeholder="Izoh matni yoki telefon raqami…"
                   className="h-8 w-full rounded-lg border pl-8 pr-8 text-xs outline-none"
                   style={fieldStyle} />
            {qInput && (
              <button onClick={() => setQInput('')} aria-label="Tozalash"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px]" style={DIM}>
                <FontAwesomeIcon icon={faXmark} />
              </button>
            )}
          </div>

          {/* Sana — bitta segmentli boshqaruv */}
          <div className="no-scrollbar order-3 flex min-w-0 max-w-full basis-full overflow-x-auto rounded-lg border p-0.5 sm:order-2 sm:basis-auto"
               style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}>
            {DATES.map((d) => (
              <button key={d.key} type="button"
                      onClick={() => { const r = d.range(); set({ from: r.from || null, to: null }); setOraliq(false); }}
                      className="shrink-0 rounded-md px-2.5 py-1 text-[11.5px] font-medium transition-colors"
                      style={d.key === faolSana && !oraliq ? segFaol : DIM}>
                {d.label}
              </button>
            ))}
            <button type="button" onClick={() => setOraliq((o) => !o)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-medium"
                    style={oraliq || (!faolSana && (f.from || f.to)) ? segFaol : DIM}>
              <FontAwesomeIcon icon={faCalendarDays} className="text-[10px]" />
              Oraliq
            </button>
          </div>

          <button type="button" onClick={() => set({ text: !f.text })} aria-pressed={f.text}
                  className="order-2 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[11.5px] font-medium sm:order-3"
                  style={f.text ? { borderColor: BRAND, background: soft(BRAND, 10), color: BRAND } : { borderColor: 'var(--border)', color: 'var(--text-dim)' }}>
            <FontAwesomeIcon icon={faCommentDots} className="text-[10px]" />
            Izohlilar
          </button>
        </div>

        {oraliq && (
          <div className="fade-in mt-2 flex flex-wrap items-center gap-2 text-[11.5px]" style={DIM}>
            <label className="inline-flex items-center gap-1.5">
              Dan
              <input type="date" value={toInput(f.from)} max={toInput(f.to) || undefined}
                     onChange={(e) => set({ from: fromInput(e.target.value) })}
                     className="h-8 rounded-lg border px-2 text-xs outline-none" style={fieldStyle} />
            </label>
            <label className="inline-flex items-center gap-1.5">
              Gacha
              <input type="date" value={toInput(f.to)} min={toInput(f.from) || undefined}
                     onChange={(e) => set({ to: fromInput(e.target.value, true) })}
                     className="h-8 rounded-lg border px-2 text-xs outline-none" style={fieldStyle} />
            </label>
          </div>
        )}

        {chips.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {chips.map((c) => (
              <span key={c.key} className="fade-in inline-flex items-center gap-1.5 rounded-full border py-0.5 pl-2.5 pr-1 text-[11.5px] font-medium"
                    style={{ borderColor: soft(c.color, 40), background: soft(c.color, 9) }}>
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: c.color }} />
                {c.label}
                <button type="button" onClick={c.clear} aria-label={`${c.label} filtrini olib tashlash`}
                        className="flex h-4 w-4 items-center justify-center rounded-full" style={DIM}>
                  <FontAwesomeIcon icon={faXmark} className="text-[9px]" />
                </button>
              </span>
            ))}
            {chips.length > 1 && (
              <button type="button" onClick={tozala} className="px-1 text-[11.5px] font-medium" style={{ color: BRAND }}>
                Hammasini tozalash
              </button>
            )}
          </div>
        )}
      </header>

      {/* ── Tana ── */}
      <div className="no-scrollbar flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl p-3 sm:p-5">
          {isLoading ? <Skeleton /> : error ? (
            <Card className="mx-auto mt-6 max-w-md p-8 text-center">
              <FontAwesomeIcon icon={faTriangleExclamation} className="mb-3 text-2xl" style={{ color: BAD }} />
              <p className="mb-4 text-[13px]" style={DIM}>{error.message}</p>
              <button onClick={() => refetch()}
                      className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[12.5px] font-semibold text-white"
                      style={{ background: BRAND }}>
                <FontAwesomeIcon icon={faRotate} className="text-[11px]" />
                Qayta urinish
              </button>
            </Card>
          ) : (
            <div className="space-y-3">
              {/* Asosiy raqamlar */}
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                <Kpi icon={faChartColumn} color={BRAND} label="Jami fikrlar" value={t}
                     meter={<Meter total={t} parts={[{ l: 'izohli', n: st.withText, c: BRAND }]} />}
                     foot={`${st.withText} tasida izoh · ${st.withPhone} tasida telefon`} />
                <Kpi icon={faFaceSmile} color={OK} label="Mahsulot a‘lo" value={pct(counts.product_quality.alo, t)} unit="%"
                     meter={<Meter total={t} parts={quality} />}
                     foot={quality.map((p) => `${p.l} ${p.n}`).join(' · ')} />
                <Kpi icon={faTruckFast} color={INFO} label="5 kungacha yetgan"
                     value={pct(counts.delivery_time['1-3'] + counts.delivery_time['3-5'], t)} unit="%"
                     meter={<Meter total={t} parts={time} />}
                     foot={`6–7 kun ${counts.delivery_time['6-7']} · kech ${counts.delivery_time.kech}`} />
                <Kpi icon={faLocationDot} color={OK} label="Punktni oson topgan" value={pct(counts.pickup_ease.oson, t)} unit="%"
                     meter={<Meter total={t} parts={pickup} />}
                     foot={`qiynalgan ${counts.pickup_ease.qiynaldim}`} />
              </div>

              <DailyChart daily={data.daily || []} activeDay={birKun}
                          onPickDay={(day) => {
                            if (birKun === day) { set({ from: null, to: null }); return; }
                            set({ from: fromInput(day), to: fromInput(day, true) }); setOraliq(false);
                          }} />

              <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
                {/* Taqsimot — telefonda ro'yxatdan oldin, kompyuterda o'ngda */}
                <button type="button" onClick={() => setTaqsimot((o) => !o)} aria-expanded={taqsimot}
                        className="flex w-full items-center gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-[12.5px] font-semibold lg:hidden"
                        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
                  <FontAwesomeIcon icon={faFilter} className="text-[11px]" style={{ color: BRAND }} />
                  <span className="flex-1">Javoblar va mavzular bo‘yicha filtr</span>
                  <FontAwesomeIcon icon={faChevronDown} className="text-[10px] transition-transform"
                                   style={{ ...DIM, transform: taqsimot ? 'rotate(180deg)' : 'none' }} />
                </button>
                <aside className={`space-y-3 lg:sticky lg:top-0 lg:order-2 lg:block ${taqsimot ? 'block' : 'hidden'}`}>
                  <Card className="p-2">
                    {QUESTIONS.map((qq, i) => (
                      <div key={qq.key} className={i ? 'mt-1 border-t pt-2' : ''} style={{ borderColor: 'var(--border)' }}>
                        <p className="px-2 pb-1 pt-1 text-[10.5px] font-semibold uppercase tracking-wider" style={DIM}>{qq.title}</p>
                        {qq.opts.map(([k, l, c]) => (
                          <DistRow key={k} label={l} n={counts[qq.col][k]} total={t} color={c}
                                   active={f[qq.key] === k} onClick={() => toggle(qq.key, k)} />
                        ))}
                      </div>
                    ))}
                  </Card>

                  <Card className="p-2">
                    <p className="px-2 pb-1 pt-1 text-[10.5px] font-semibold uppercase tracking-wider" style={DIM}>Takliflar mavzusi</p>
                    {(data.topics || []).map((x) => (
                      <DistRow key={x.name} label={x.name} n={x.n} color={BRAND} dot={false}
                               bar={(x.n / topicMax) * 100}
                               active={f.topic === x.name} onClick={() => toggle('topic', x.name)} />
                    ))}
                  </Card>
                </aside>

                {/* Ro'yxat */}
                <div className="min-w-0 space-y-2.5 lg:order-1">
                  <div className="flex items-baseline justify-between px-1">
                    <h2 className="text-[13px] font-bold">Fikrlar</h2>
                    <span className="text-[11.5px] tabular-nums" style={DIM}>
                      {rows.length < data.total ? `${rows.length} / ${data.total}` : `${data.total} ta`}
                    </span>
                  </div>

                  {rows.length === 0 ? (
                    <Card className="border-dashed p-10 text-center">
                      <FontAwesomeIcon icon={faCommentSlash} className="mb-3 text-3xl" style={DIM} />
                      <p className="text-[13px] font-medium">{chips.length || (faolSana && faolSana !== 'all') ? 'Bu filtr bo‘yicha fikr topilmadi' : 'Hozircha fikrlar yo‘q'}</p>
                      {(chips.length > 0 || faolSana !== 'all') && (
                        <button onClick={tozala} className="mt-2 text-[12px] font-medium" style={{ color: BRAND }}>Filtrlarni tozalash</button>
                      )}
                    </Card>
                  ) : (
                    <>
                      {rows.map((r) => (
                        <FeedbackCard key={r.id} r={r} q={f.q} activeTopic={f.topic} onTopic={(x) => toggle('topic', x)} />
                      ))}
                      {data.total > rows.length && (
                        <button type="button" disabled={isFetching} onClick={() => setLimit((l) => l + PAGE)}
                                className="w-full rounded-xl border py-2.5 text-[12.5px] font-medium disabled:opacity-60"
                                style={{ borderColor: 'var(--border)', background: 'var(--surface)', color: BRAND }}>
                          Yana ko‘rsatish · {data.total - rows.length} ta qoldi
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
