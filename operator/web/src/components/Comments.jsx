/**
 * Izohlar bo'limi — mahsulot sahifasidagi mijoz izohlarini moderatsiya.
 *
 * Mijoz ilovada izoh qoldirsa u "kutmoqda" bo'lib tushadi va saytda
 * KO'RINMAYDI. Operator bu yerda:
 *
 *   · tasdiqlaydi — izoh saytda chiqadi, reyting qayta hisoblanadi,
 *     mijozga «Izohingiz tasdiqlandi» boradi;
 *   · javob yozadi — do'kon nomidan; mijozga «Sotuvchi izohingizga
 *     javob berdi» boradi;
 *   · rad etadi — izoh O'CHIRILADI (do'konda «rad» holati yo'q). Nusxa
 *     serverda qoladi va «O'chirilganlar» dan qaytariladi.
 *
 * Sukut — «Kutmoqda» navbati, eskisi tepada: kim uzoqroq kutgan bo'lsa,
 * o'sha birinchi.
 */
import { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBars, faBell, faBoxOpen, faCheck, faCircleCheck, faClock, faCommentDots,
  faMagnifyingGlass, faPaperPlane, faPen, faReply, faRotate, faRotateLeft,
  faSpinner, faStar, faTrash, faTriangleExclamation, faUserSlash, faWandMagicSparkles, faXmark,
  faListUl,
} from '@fortawesome/free-solid-svg-icons';
import { useAiDraft, useCommentAction, useComments } from '../hooks/useComments';
import { TemplatePicker, TemplatesSheet } from './ReplyTemplates';
import { dateTime, relative } from '../lib/format';

const BRAND = 'oklch(0.52 0.13 256)';
const OK = 'oklch(0.55 0.13 155)';
const WARN = 'oklch(0.62 0.15 70)';
const BAD = 'oklch(0.55 0.19 25)';
const GOLD = 'oklch(0.75 0.15 80)';
// AI tugmasining rangi — oddiy amallardan ajralib tursin (binafsha).
const AI = 'oklch(0.55 0.19 295)';
const MAX_REPLY = 1000;
const PAGE = 50;

const FILTERS = [
  { key: 'wait', label: 'Kutmoqda' },
  { key: 'unanswered', label: 'Javobsiz' },
  { key: 'answered', label: 'Javob berilgan' },
  { key: 'all', label: 'Hammasi' },
  { key: 'removed', label: 'O‘chirilganlar' },
];

const EMPTY = {
  wait: 'Navbat bo‘sh — hamma izoh ko‘rib chiqilgan',
  unanswered: 'Hamma tasdiqlangan izohga javob berilgan',
  answered: 'Javob berilgan izoh yo‘q',
  all: 'Izoh yo‘q',
  removed: 'Bu paneldan o‘chirilgan izoh yo‘q',
};

const soft = (c, p = 12) => `color-mix(in oklch, ${c} ${p}%, transparent)`;

function Stars({ value }) {
  return (
    <span className="inline-flex gap-0.5" title={`${value} / 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <FontAwesomeIcon key={i} icon={faStar} className="text-[11px]"
                         style={{ color: i <= value ? GOLD : 'var(--border)' }} />
      ))}
    </span>
  );
}

function Pill({ color, icon, children }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold"
          style={{ background: soft(color, 14), color }}>
      {icon && <FontAwesomeIcon icon={icon} className="text-[9px]" />}
      {children}
    </span>
  );
}

/** Rasm ochilmasa sindirilgan belgi emas — tartibli zaxira. */
function Img({ src, alt, className, fallback }) {
  const [bad, setBad] = useState(false);
  if (!src || bad) return fallback;
  return <img src={src} alt={alt} loading="lazy" className={className} onError={() => setBad(true)} />;
}

function initials(name) {
  const p = String(name || '').trim().split(/\s+/).filter(Boolean);
  return p.length ? (p[0][0] + (p[1]?.[0] || '')).toUpperCase() : '?';
}

/** Amal natijasidagi ikkinchi darajali muammo (reyting, bildirishnoma). */
function sideNote(d) {
  const out = [];
  if (d?.rating?.error) out.push(`reyting yangilanmadi: ${d.rating.error}`);
  if (d?.notification?.error) out.push(`mijozga xabar ketmadi: ${d.notification.error}`);
  return out.length ? ` Diqqat — ${out.join('; ')}.` : '';
}

/* ── Bitta izoh kartasi ─────────────────────────────────────────── */
function CommentCard({ c, onToast, onManage }) {
  const [mode, setMode] = useState(null);       // null | 'reply' | 'reject'
  const [text, setText] = useState('');
  // Shablon yoki AI matnni almashtirsa — oldingisi shu yerda, «Ortga» uchun.
  const [prev, setPrev] = useState(null);
  const [fromAi, setFromAi] = useState(false);
  const ai = useAiDraft();
  // AI javobi asinxron keladi — o'sha paytdagi matnni ref'dan olamiz.
  const textRef = useRef('');
  textRef.current = text;
  const [reason, setReason] = useState('');
  const [err, setErr] = useState(null);
  const act = useCommentAction();
  const taRef = useRef(null);

  const busy = act.isPending ? act.variables?.kind : null;
  const wait = c.status === 'wait';

  const run = (kind, extra, done) => {
    setErr(null);
    act.mutate({ kind, id: c._id, ...extra }, {
      onSuccess: (res) => { setMode(null); done?.(res.data); },
      onError: (e) => setErr(e.message),
    });
  };

  const openReply = () => {
    setText(c.reply || ''); setMode('reply'); setErr(null); setPrev(null); setFromAi(false);
    setTimeout(() => taRef.current?.focus(), 30);
  };

  /** Matnni almashtiradi va oldingisini «Ortga» uchun eslab qoladi. */
  const almashtir = (yangi, aiDan) => {
    setPrev(textRef.current);
    setText(yangi);
    setFromAi(aiDan);
    setTimeout(() => { const ta = taRef.current; if (ta) { ta.focus(); ta.setSelectionRange(yangi.length, yangi.length); } }, 30);
  };

  /** «Izohga mos javob» — AI qoralama javob maydoniga tushadi, YUBORILMAYDI. */
  const runAi = () => {
    setErr(null);
    if (mode !== 'reply') { setText(c.reply || ''); setPrev(null); setMode('reply'); }
    ai.mutate(c._id, {
      onSuccess: (res) => almashtir(res.data.text, true),
      onError: (e) => setErr(e.message),
    });
  };
  const sendReply = () => run('reply', { text }, (d) =>
    onToast(d?.notification?.error ? 'warn' : 'ok',
      `Javob ${c.reply ? 'yangilandi' : 'yuborildi'} — ${c.user.name}ga bildirishnoma ketdi.${sideNote(d)}`));

  const len = text.trim().length;
  const same = text.trim() === (c.reply || '').trim();

  return (
    <article className="rounded-2xl border p-3.5 sm:p-4"
             style={{ background: 'var(--surface)', borderColor: c.removed ? soft(BAD, 40) : 'var(--border)',
                      borderStyle: c.removed ? 'dashed' : 'solid' }}>
      {/* Muallif */}
      <header className="flex items-start gap-3">
        <Img src={c.user.photo} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover"
             fallback={(
               <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[12px] font-bold"
                     style={{ background: soft(BRAND, 14), color: BRAND }}>
                 {c.user.missing ? <FontAwesomeIcon icon={faUserSlash} className="text-[11px]" /> : initials(c.user.name)}
               </span>
             )} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-semibold">{c.user.name}</p>
          <p className="truncate text-[11px]" style={{ color: 'var(--text-dim)' }}>
            {c.user.phone && <span>{c.user.phone} · </span>}
            <span title={dateTime(c.createdAt)}>{relative(c.createdAt)}</span>
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <Stars value={c.rating} />
          {c.status === 'checked'
            ? <Pill color={OK} icon={faCircleCheck}>tasdiqlangan</Pill>
            : <Pill color={WARN} icon={faClock}>kutmoqda</Pill>}
        </div>
      </header>

      {/* Matn va rasm */}
      <p className="mt-2.5 whitespace-pre-wrap break-words text-[13.5px] leading-relaxed">{c.content}</p>
      {c.photo && (
        <a href={c.photo} target="_blank" rel="noreferrer" className="mt-2 inline-block">
          <Img src={c.photo} alt="Izoh rasmi" className="max-h-44 rounded-xl border object-cover"
               fallback={<span className="text-[11px]" style={{ color: 'var(--text-dim)' }}>rasm ochilmadi</span>} />
        </a>
      )}

      {/* Mahsulot */}
      <div className="mt-3 flex items-center gap-2.5 rounded-xl px-2.5 py-2" style={{ background: 'var(--surface-2)' }}>
        <Img src={c.product.image} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover"
             fallback={(
               <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ background: 'var(--border)' }}>
                 <FontAwesomeIcon icon={faBoxOpen} className="text-[12px]" style={{ color: 'var(--text-dim)' }} />
               </span>
             )} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12.5px] font-medium">{c.product.title}</p>
          {c.product.ratingCount != null && (
            <p className="text-[10.5px]" style={{ color: 'var(--text-dim)' }}>
              {c.product.ratingCount > 0
                ? <>saytda: <FontAwesomeIcon icon={faStar} className="text-[9px]" style={{ color: GOLD }} /> {Number(c.product.ratingAverage || 0).toFixed(1)} · {c.product.ratingCount} ta izoh</>
                : 'saytda hali baho yo‘q'}
            </p>
          )}
        </div>
      </div>

      {/* Do'kon javobi */}
      {c.reply && mode !== 'reply' && (
        <div className="mt-2.5 rounded-xl border-l-[3px] px-3 py-2" style={{ background: soft(BRAND, 7), borderColor: BRAND }}>
          <p className="text-[10.5px] font-semibold" style={{ color: BRAND }}>
            <FontAwesomeIcon icon={faReply} className="mr-1" />
            Do‘kon javobi{c.repliedAt && <span className="font-normal" style={{ color: 'var(--text-dim)' }}> · {dateTime(c.repliedAt)}</span>}
          </p>
          <p className="mt-0.5 whitespace-pre-wrap break-words text-[12.5px] leading-relaxed">{c.reply}</p>
        </div>
      )}

      {/* ── Amallar ── */}
      {c.removed ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-[11px]" style={{ color: 'var(--text-dim)' }}>
            <FontAwesomeIcon icon={faTrash} className="mr-1" />
            {dateTime(c.removedAt)}{c.removedBy && ` · ${c.removedBy}`}{c.reason && ` · «${c.reason}»`}
          </p>
          <Btn icon={faRotateLeft} busy={busy === 'restore'} disabled={!!busy}
               onClick={() => run('restore', {}, (d) => onToast(d?.rating?.error ? 'warn' : 'ok',
                 `Izoh qaytarildi (${d?.status === 'checked' ? 'tasdiqlangan' : 'kutmoqda'} holatida).${sideNote(d)}`))}>
            Qaytarish
          </Btn>
        </div>
      ) : !mode ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {wait && (
            <Btn primary icon={faCheck} busy={busy === 'approve'} disabled={!!busy}
                 onClick={() => run('approve', {}, (d) => onToast(d?.rating?.error || d?.notification?.error ? 'warn' : 'ok',
                   `Izoh tasdiqlandi — saytda ko‘rinadi, ${c.user.name}ga bildirishnoma ketdi.${sideNote(d)}`))}>
              Tasdiqlash
            </Btn>
          )}
          <Btn icon={c.reply ? faPen : faReply} disabled={!!busy} onClick={openReply}>
            {c.reply ? 'Javobni tahrirlash' : 'Javob yozish'}
          </Btn>
          <Btn ai icon={faWandMagicSparkles} busy={ai.isPending} disabled={!!busy || ai.isPending} onClick={runAi}
               title="AI izoh mazmuni va oldingi javoblarga qarab qoralama yozadi — yuborishdan oldin tekshirasiz">
            Izohga mos javob
          </Btn>
          {c.reply && (
            <Btn ghost icon={faXmark} busy={busy === 'unreply'} disabled={!!busy}
                 onClick={() => run('unreply', {}, () => onToast('ok', 'Javob olib tashlandi.'))}>
              Javobni olib tashlash
            </Btn>
          )}
          <span className="flex-1" />
          <Btn danger icon={faTrash} disabled={!!busy} onClick={() => { setMode('reject'); setErr(null); }}>
            {wait ? 'Rad etish' : 'O‘chirish'}
          </Btn>
        </div>
      ) : mode === 'reply' ? (
        <div className="mt-3 rounded-xl border p-2.5" style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}>
          {/* Yordamchilar: tayyor javob va AI qoralama */}
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <TemplatePicker comment={c} disabled={ai.isPending || !!busy} onManage={onManage}
                            onPick={(t) => almashtir(t, false)} />
            <Btn ai icon={faWandMagicSparkles} busy={ai.isPending} disabled={ai.isPending || !!busy} onClick={runAi}
                 title="AI izoh mazmuni va oldingi javoblarga qarab qoralama yozadi">
              {fromAi ? 'Boshqa variant' : 'Izohga mos javob'}
            </Btn>
            {prev != null && !ai.isPending && (
              <button type="button" onClick={() => { setText(prev); setPrev(null); setFromAi(false); }}
                      className="inline-flex items-center gap-1 px-1 text-[11.5px] font-medium" style={{ color: 'var(--text-dim)' }}>
                <FontAwesomeIcon icon={faRotateLeft} className="text-[10px]" />
                Ortga
              </button>
            )}
          </div>
          <div className="relative">
          <textarea
            ref={taRef} value={text} maxLength={MAX_REPLY} rows={4} readOnly={ai.isPending}
            onChange={(e) => { setText(e.target.value); }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && len && !same && !busy) sendReply();
              if (e.key === 'Escape') setMode(null);
            }}
            placeholder={`${c.user.name}ga do‘kon nomidan javob…`}
            className="w-full resize-y rounded-lg border px-3 py-2 text-[13px] leading-relaxed outline-none"
            style={{ background: 'var(--surface)', borderColor: fromAi ? soft(AI, 45) : 'var(--border)', color: 'var(--text)' }}
          />
          {ai.isPending && (
            <div className="fade-in absolute inset-0 flex items-center justify-center gap-2 rounded-lg text-[12.5px] font-medium"
                 style={{ background: 'color-mix(in oklch, var(--surface) 82%, transparent)', color: AI }}>
              <FontAwesomeIcon icon={faWandMagicSparkles} className="animate-pulse" />
              Izoh va oldingi javoblar o‘qilmoqda, javob tayyorlanmoqda…
            </div>
          )}
          </div>
          {fromAi && !ai.isPending && (
            <p className="mt-1.5 text-[11px] leading-snug" style={{ color: AI }}>
              <FontAwesomeIcon icon={faWandMagicSparkles} className="mr-1" />
              AI qoralamasi — o‘qib chiqing va kerak bo‘lsa tuzating. Mijozga faqat «Yuborish» bosilganda ketadi.
            </p>
          )}
          <p className="mt-1.5 text-[11px] leading-snug" style={{ color: 'var(--text-dim)' }}>
            <FontAwesomeIcon icon={faBell} className="mr-1" style={{ color: BRAND }} />
            Javob izoh ostida chiqadi va mijozga bildirishnoma boradi.
            {wait && <b style={{ color: WARN }}> Izoh hali tasdiqlanmagan — saytda tasdiqdan keyin ko‘rinadi.</b>}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <span className="flex-1 text-[10.5px] tabular-nums" style={{ color: len > MAX_REPLY * 0.9 ? WARN : 'var(--text-dim)' }}>
              {len} / {MAX_REPLY}
            </span>
            <Btn ghost disabled={!!busy} onClick={() => setMode(null)}>Bekor</Btn>
            <Btn primary icon={faPaperPlane} busy={busy === 'reply'} disabled={!len || same || !!busy}
                 onClick={sendReply} title="Ctrl+Enter">
              {c.reply ? 'Saqlash' : 'Yuborish'}
            </Btn>
          </div>
        </div>
      ) : (
        <div className="mt-3 rounded-xl border p-2.5" style={{ background: soft(BAD, 7), borderColor: soft(BAD, 35) }}>
          <p className="text-[12px] leading-snug">
            <FontAwesomeIcon icon={faTriangleExclamation} className="mr-1.5" style={{ color: BAD }} />
            Izoh do‘kon bazasidan <b>o‘chiriladi</b>{c.status === 'checked' && ' va mahsulot reytingidan chiqariladi'}.
            Do‘konda «rad etildi» holati yo‘q — adminka ham shunday qiladi. Nusxasi saqlanadi va
            «O‘chirilganlar»dan qaytarish mumkin. Mijozga xabar bormaydi.
          </p>
          <input
            autoFocus value={reason} maxLength={300}
            onChange={(e) => setReason(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !busy) run('reject', { text: reason }, (d) => onToast(d?.rating?.error ? 'warn' : 'ok', `Izoh o‘chirildi — «O‘chirilganlar»dan qaytarish mumkin.${sideNote(d)}`));
              if (e.key === 'Escape') setMode(null);
            }}
            placeholder="Sabab (ixtiyoriy): spam, haqorat, boshqa mahsulot haqida…"
            className="mt-2 w-full rounded-lg border px-3 py-1.5 text-[12.5px] outline-none"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
          />
          <div className="mt-2 flex justify-end gap-2">
            <Btn ghost disabled={!!busy} onClick={() => setMode(null)}>Bekor</Btn>
            <Btn danger solid icon={faTrash} busy={busy === 'reject'} disabled={!!busy}
                 onClick={() => run('reject', { text: reason }, (d) => onToast(d?.rating?.error ? 'warn' : 'ok', `Izoh o‘chirildi — «O‘chirilganlar»dan qaytarish mumkin.${sideNote(d)}`))}>
              Ha, o‘chirish
            </Btn>
          </div>
        </div>
      )}

      {err && (
        <p className="mt-2 text-[11.5px]" style={{ color: BAD }}>
          <FontAwesomeIcon icon={faTriangleExclamation} className="mr-1" />{err}
        </p>
      )}
    </article>
  );
}

function Btn({ children, icon, busy, primary, danger, ghost, solid, ai, ...rest }) {
  const style = primary ? { background: BRAND, color: 'white', borderColor: BRAND }
    : ai ? { background: soft(AI, 9), color: AI, borderColor: soft(AI, 35) }
    : danger && solid ? { background: BAD, color: 'white', borderColor: BAD }
    : danger ? { background: 'transparent', color: BAD, borderColor: soft(BAD, 40) }
    : ghost ? { background: 'transparent', color: 'var(--text-dim)', borderColor: 'transparent' }
    : { background: 'var(--surface)', color: 'var(--text)', borderColor: 'var(--border)' };
  return (
    <button type="button" {...rest}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
            style={style}>
      {(busy || icon) && <FontAwesomeIcon icon={busy ? faSpinner : icon} spin={!!busy} className="text-[11px]" />}
      {children}
    </button>
  );
}

/* ── Bo'lim ─────────────────────────────────────────────────────── */
export default function Comments({ onMenu }) {
  const [filter, setFilter] = useState('wait');
  const [qInput, setQInput] = useState('');
  const [q, setQ] = useState('');
  const [rating, setRating] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [toast, setToast] = useState(null);
  const [shablonlar, setShablonlar] = useState(false);

  // Filtr o'zgarsa ro'yxat boshidan boshlanadi.
  useEffect(() => { setLimit(PAGE); }, [filter, q, rating]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(t);
  }, [toast]);

  const { data, isLoading, error, refetch, isFetching } = useComments({ filter, q, rating, limit });
  const rows = data?.data || [];
  const meta = data?.meta;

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
            <h1 className="flex items-center gap-2 text-sm font-semibold">
              Izohlar
              {isFetching && <FontAwesomeIcon icon={faSpinner} spin className="text-[10px]" style={{ color: 'var(--text-dim)' }} />}
            </h1>
            <p className="truncate text-[11px]" style={{ color: 'var(--text-dim)' }}>
              {meta
                ? <>{meta.wait} ta tasdiq kutmoqda{meta.oldestWaitAt && ` · eng eskisi ${relative(meta.oldestWaitAt)}`}</>
                : 'Mahsulot sahifasidagi mijoz izohlari'}
            </p>
          </div>
          <button onClick={() => setShablonlar(true)} title="Tayyor javoblarni boshqarish"
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium"
                  style={{ borderColor: 'var(--border)', color: 'var(--text)' }}>
            <FontAwesomeIcon icon={faListUl} className="text-[11px]" style={{ color: BRAND }} />
            <span className="hidden sm:inline">Tayyor javoblar</span>
          </button>
          <button onClick={() => refetch()} aria-label="Yangilash" title="Yangilash"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
                  style={{ borderColor: 'var(--border)', color: 'var(--text-dim)' }}>
            <FontAwesomeIcon icon={faRotate} className="text-xs" />
          </button>
        </div>

        {/* Navbatlar */}
        <div className="no-scrollbar -mx-1 mt-2.5 flex gap-1.5 overflow-x-auto px-1">
          {FILTERS.map((f) => {
            const faol = f.key === filter;
            const n = meta?.[f.key];
            const hot = f.key === 'wait' && n > 0;
            return (
              <button key={f.key} onClick={() => setFilter(f.key)}
                      className="flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11.5px] font-medium"
                      style={{
                        borderColor: faol ? BRAND : 'var(--border)',
                        background: faol ? soft(BRAND, 10) : 'transparent',
                        color: faol ? BRAND : 'var(--text)',
                      }}>
                {f.label}
                {n != null && (
                  <span className="rounded-full px-1.5 text-[10px] font-bold tabular-nums"
                        style={hot ? { background: BAD, color: 'white' } : { background: 'var(--surface-2)', color: 'var(--text-dim)' }}>
                    {n}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Qidiruv va baho — o'chirilganlarda yo'q (ular bazada emas) */}
        {filter !== 'removed' && (
          <div className="mt-2 flex gap-2">
            <div className="relative min-w-0 flex-1">
              <FontAwesomeIcon icon={faMagnifyingGlass}
                               className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px]"
                               style={{ color: 'var(--text-dim)' }} />
              <input value={qInput} onChange={(e) => setQInput(e.target.value)}
                     onKeyDown={(e) => { if (e.key === 'Enter') setQ(qInput.trim()); }}
                     placeholder="Izoh matni, mahsulot, mijoz yoki telefon… (Enter)"
                     className="w-full rounded-lg border py-1.5 pl-8 pr-8 text-xs outline-none"
                     style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text)' }} />
              {(qInput || q) && (
                <button onClick={() => { setQInput(''); setQ(''); }} aria-label="Tozalash"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px]" style={{ color: 'var(--text-dim)' }}>
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              )}
            </div>
            <select value={rating} onChange={(e) => setRating(e.target.value)}
                    className="shrink-0 rounded-lg border px-2 py-1.5 text-xs outline-none"
                    style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text)' }}>
              <option value="">Har qanday baho</option>
              {[5, 4, 3, 2, 1].map((s) => <option key={s} value={s}>{s} ★</option>)}
            </select>
          </div>
        )}
      </header>

      {/* ── Ro'yxat ── */}
      <div className="no-scrollbar flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl space-y-3 p-3 sm:p-5">
          {toast && (
            <div className="fade-in flex items-start gap-2 rounded-xl border px-3 py-2.5 text-[12.5px]"
                 style={{ background: soft(toast.tone === 'ok' ? OK : WARN, 10),
                          borderColor: soft(toast.tone === 'ok' ? OK : WARN, 35) }}>
              <FontAwesomeIcon icon={toast.tone === 'ok' ? faCircleCheck : faTriangleExclamation}
                               className="mt-0.5" style={{ color: toast.tone === 'ok' ? OK : WARN }} />
              <span className="flex-1">{toast.text}</span>
              <button onClick={() => setToast(null)} aria-label="Yopish" style={{ color: 'var(--text-dim)' }}>
                <FontAwesomeIcon icon={faXmark} className="text-[11px]" />
              </button>
            </div>
          )}

          {isLoading ? (
            <div className="flex h-40 items-center justify-center">
              <FontAwesomeIcon icon={faSpinner} spin style={{ color: 'var(--text-dim)' }} />
            </div>
          ) : error ? (
            <div className="p-8 text-center">
              <FontAwesomeIcon icon={faTriangleExclamation} className="mb-2 text-2xl" style={{ color: BAD }} />
              <p className="mb-3 text-xs" style={{ color: 'var(--text-dim)' }}>{error.message}</p>
              <Btn primary icon={faRotate} onClick={() => refetch()}>Qayta urinish</Btn>
            </div>
          ) : rows.length === 0 ? (
            <div className="p-10 text-center text-xs" style={{ color: 'var(--text-dim)' }}>
              <FontAwesomeIcon icon={filter === 'wait' && !q && !rating ? faCircleCheck : faCommentDots}
                               className="mb-2 text-3xl" style={{ color: filter === 'wait' && !q && !rating ? OK : undefined }} />
              <p>{q || rating ? 'Qidiruv bo‘yicha hech nima topilmadi' : EMPTY[filter]}</p>
            </div>
          ) : (
            <>
              {rows.map((c) => (
                <CommentCard key={`${c._id}-${c.removed ? 'r' : ''}`} c={c} onManage={() => setShablonlar(true)}
                             onToast={(tone, text) => setToast({ tone, text })} />
              ))}
              {data.total > rows.length && (
                <div className="flex justify-center pt-1">
                  <Btn icon={isFetching ? faSpinner : null} disabled={isFetching} onClick={() => setLimit((l) => l + PAGE)}>
                    Yana ko‘rsatish ({data.total - rows.length} ta qoldi)
                  </Btn>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <TemplatesSheet open={shablonlar} onClose={() => setShablonlar(false)} />
    </div>
  );
}
