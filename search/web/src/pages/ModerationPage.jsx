/**
 * Izohlar — do'kon adminkasidagi izoh moderatsiyasi.
 *
 * Mijoz ilovada izoh qoldirganda u `wait` bo'lib tushadi va saytda
 * KO'RINMAYDI. Bu sahifa uch ishni bajaradi:
 *
 *   · Tasdiqlash — izoh saytda ko'rinadi, reyting hisoblagichi qayta
 *     hisoblanadi, mijozga «Izohingiz tasdiqlandi» bildirishnomasi boradi.
 *   · Javob — do'kon nomidan javob; mijozga «Sotuvchi izohingizga javob
 *     berdi» boradi. Javobni tahrirlash va olib tashlash ham mumkin.
 *   · Rad etish — izoh bazadan O'CHIRILADI (do'konda boshqa «rad» holati
 *     yo'q). Nusxa serverda qoladi va «O'chirilganlar» dan qaytariladi.
 *
 * Asosiy ko'rinish — «Kutmoqda» navbati, eskisi tepada: kim uzoqroq
 * kutgan bo'lsa, o'sha birinchi.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import {
  MessageSquareText, Search, X, RefreshCw, Clock, MessageCircleReply, CheckCheck,
  Inbox, Trash2, CheckCircle2, Reply, Pencil, Undo2, AlertTriangle, Database,
  ChevronLeft, ChevronRight, Send, Bell,
} from 'lucide-react';
import { Button, Select, Input, EmptyState, Notice, Spinner, Card } from '../components/ui/index.jsx';
import ReviewCard from '../components/ReviewCard.jsx';
import ProductModal from '../components/ProductModal.jsx';
import { Stars } from '../components/Stars.jsx';
import {
  getModeration, getRemoved, approveComment, replyComment, removeReply,
  rejectComment, restoreComment, refreshReviews, moderationChanged,
} from '../lib/api.js';
import { num, dateTime } from '../lib/format.js';

const TABS = [
  { id: 'wait',       icon: Clock,              label: 'Kutmoqda' },
  { id: 'unanswered', icon: MessageCircleReply, label: 'Javobsiz' },
  { id: 'answered',   icon: CheckCheck,         label: 'Javob berilgan' },
  { id: 'all',        icon: Inbox,              label: 'Hammasi' },
  { id: 'removed',    icon: Trash2,             label: "O'chirilganlar" },
];

const MAX_REPLY = 1000;

/** "3 soat oldin" — navbatda qancha kutgani muhim. */
function ago(iso) {
  if (!iso) return '';
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (m < 60) return `${m} daqiqa`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} soat`;
  return `${Math.round(h / 24)} kun`;
}

export default function ModerationPage() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'wait';

  const [res, setRes] = useState(null);          // {data, counts, oldestWait}
  const [removed, setRemoved] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(null);      // {tone, text}
  const [openProduct, setOpenProduct] = useState(null);
  const [lightbox, setLightbox] = useState(null);

  const [q, setQ] = useState(params.get('q') || '');
  const qRef = useRef(q);

  const filters = useMemo(() => ({
    q: params.get('q') || '',
    product: params.get('product') || '',
    rating: params.get('rating') || '',
    photo: params.get('photo') || '',
    page: params.get('page') || '',
  }), [params]);

  const patch = useCallback((next, { keepPage = false } = {}) => {
    setParams((prev) => {
      const p = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(next)) {
        if (v === '' || v == null) p.delete(k); else p.set(k, String(v));
      }
      if (!keepPage && !('page' in next)) p.delete('page');
      return p;
    }, { replace: true });
  }, [setParams]);

  useEffect(() => {
    qRef.current = q;
    const t = setTimeout(() => {
      if (qRef.current !== (params.get('q') || '')) patch({ q: qRef.current });
    }, 400);
    return () => clearTimeout(t);
  }, [q]);   // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(() => {
    let alive = true;
    setLoading(true);
    const p = Object.fromEntries([...params]);
    Promise.all([
      getModeration({ ...p, tab: tab === 'removed' ? 'wait' : tab }),
      tab === 'removed' ? getRemoved() : Promise.resolve(null),
    ])
      .then(([d, rm]) => {
        if (!alive) return;
        setRes(d); setRemoved(rm); setErr(null);
      })
      .catch((e) => { if (alive) setErr(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [params, tab]);

  useEffect(load, [load]);

  const refresh = async () => {
    setBusy(true);
    try { await refreshReviews(); load(); moderationChanged(); } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const say = (tone, text) => {
    setFlash({ tone, text, at: Date.now() });
  };
  useEffect(() => {
    if (!flash) return undefined;
    const t = setTimeout(() => setFlash(null), 9000);
    return () => clearTimeout(t);
  }, [flash]);

  /** Amal bajarilgach: xabar, ro'yxat va yon menyu belgisi yangilanadi. */
  const done = (tone, text) => {
    say(tone, text);
    load();
    moderationChanged();
  };

  const counts = res?.counts;
  const data = res?.data;
  const active = filters.q || filters.product || filters.rating || filters.photo;
  const clearFilters = () => { setQ(''); patch({ q: '', product: '', rating: '', photo: '' }); };

  return (
    <div className="reviews iz">
      <div className="page-head">
        <div className="grow">
          <h2>Izohlar</h2>
          <p>
            Mahsulot sahifasidagi mijoz izohlari — tasdiqlash, javob berish va rad etish.
            {data?.cachedAt && <span className="mut"> Yangilangan: {dateTime(data.cachedAt)}</span>}
          </p>
        </div>
        <div className="row gap-2">
          <Button icon={<RefreshCw size={15} className={busy ? 'spin' : ''} />} onClick={refresh} disabled={busy}>
            Yangilash
          </Button>
        </div>
      </div>

      {flash && (
        <Notice tone={flash.tone} icon={flash.tone === 'ok' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                action={<Button size="sm" variant="ghost" icon={<X size={14} />} onClick={() => setFlash(null)} />}>
          {flash.text}
        </Notice>
      )}

      {err ? (
        <Card>
          <EmptyState icon={<Database size={26} />} title="Izohlarni olib bo'lmadi">{err}</EmptyState>
        </Card>
      ) : (
        <>
          {/* ── Navbatlar ── */}
          <div className="filter-bar iz-tabs">
            <div className="segment">
              {TABS.map(({ id, icon: Icon, label }) => {
                const n = counts?.[id];
                return (
                  <button key={id} className={tab === id ? 'on brand' : ''}
                          onClick={() => patch({ tab: id === 'wait' ? '' : id })}>
                    <Icon size={14} /> {label}
                    {n != null && <span className={`iz-count ${id === 'wait' && n ? 'hot' : ''}`}>{n}</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {tab === 'wait' && counts?.wait > 0 && (
            <Notice tone="warn" icon={<Clock size={16} />}>
              <b>{counts.wait} ta izoh</b> tasdiq kutmoqda va saytda ko'rinmayapti.
              {res.oldestWait && <> Eng eskisi <b>{ago(res.oldestWait)}</b> kutyapti.</>}
            </Notice>
          )}

          {tab !== 'removed' && (
            <div className="filter-bar">
              <div className="search-input sm">
                <Search size={15} />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Izoh matni, mahsulot yoki mijoz…" />
                {q && <button className="search-clear" onClick={() => setQ('')} aria-label="Tozalash"><X size={14} /></button>}
              </div>
              <Select value={filters.rating} onChange={(e) => patch({ rating: e.target.value })}>
                <option value="">Har qanday baho</option>
                {[5, 4, 3, 2, 1].map((s) => <option key={s} value={s}>{s} yulduzcha</option>)}
              </Select>
              <Select value={filters.photo} onChange={(e) => patch({ photo: e.target.value })}>
                <option value="">Rasm: farqi yo'q</option>
                <option value="1">Rasmli</option>
                <option value="0">Rasmsiz</option>
              </Select>
              {active && (
                <Button size="sm" variant="ghost" icon={<X size={14} />} onClick={clearFilters}>Filtrlarni tozalash</Button>
              )}
            </div>
          )}

          {tab === 'removed' ? (
            <RemovedList rows={removed} loading={loading} onDone={done} onPhoto={setLightbox} />
          ) : loading && !data ? (
            <Card><div className="modal-loading"><Spinner /> Izohlar yuklanmoqda…</div></Card>
          ) : !data?.rows.length ? (
            <Card>
              <EmptyState
                icon={tab === 'wait' ? <CheckCircle2 size={26} /> : <MessageSquareText size={26} />}
                title={active ? "Bu filtrlarga mos izoh yo'q"
                  : tab === 'wait' ? 'Navbat bo\'sh — hamma izoh ko\'rib chiqilgan'
                  : tab === 'unanswered' ? 'Hamma tasdiqlangan izohga javob berilgan'
                  : "Izoh yo'q"}
                action={active ? <Button onClick={clearFilters}>Filtrlarni tozalash</Button> : null}
              >
                {tab === 'wait' && !active ? 'Mijoz yangi izoh qoldirsa, u shu yerda paydo bo\'ladi.' : null}
              </EmptyState>
            </Card>
          ) : (
            <>
              <div className="rv-count">
                {num(data.total)} ta izoh
                {data.pages > 1 && <span className="mut"> · {data.page}-sahifa / {data.pages}</span>}
                {loading && <Spinner className="sm" />}
              </div>
              <div className="rv-list">
                {data.rows.map((r) => (
                  <ReviewCard key={r._id} review={r} onPhoto={setLightbox} onProduct={setOpenProduct}>
                    <Actions review={r} onDone={done} />
                  </ReviewCard>
                ))}
              </div>
              {data.pages > 1 && (
                <Pager page={data.page} pages={data.pages} onGo={(p) => patch({ page: p }, { keepPage: true })} />
              )}
            </>
          )}
        </>
      )}

      {openProduct && <ProductModal id={openProduct} onClose={() => setOpenProduct(null)} />}
      {lightbox && <Lightbox src={lightbox} onClose={() => setLightbox(null)} />}
    </div>
  );
}

/** Amal natijasidagi ikkinchi darajali ogohlantirishlar (reyting, bildirishnoma). */
function sideNotes(r) {
  const out = [];
  if (r?.rating_sync?.error) out.push(`reyting hisoblagichi yangilanmadi: ${r.rating_sync.error}`);
  if (r?.notification?.error) out.push(`mijozga bildirishnoma yuborilmadi: ${r.notification.error}`);
  return out.length ? ` Diqqat — ${out.join('; ')}.` : '';
}

/* ── Bitta izoh ostidagi amallar ─────────────────────────────── */
function Actions({ review: r, onDone }) {
  const [mode, setMode] = useState(null);        // null | 'reply' | 'reject'
  const [text, setText] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(null);        // qaysi amal bajarilmoqda
  const [err, setErr] = useState(null);
  const taRef = useRef(null);

  const wait = r.status === 'wait';

  const run = async (kind, fn) => {
    setBusy(kind); setErr(null);
    try { await fn(); }
    catch (e) {
      // 404/409 — boshqa admin shu orada o'zgartirgan: ro'yxat yangilansin
      if (e.status === 404 || e.status === 409) onDone('warn', e.message);
      else setErr(e.message);
    } finally { setBusy(null); }
  };

  const approve = () => run('approve', async () => {
    const res = await approveComment(r._id);
    onDone(res.rating_sync?.error || res.notification?.error ? 'warn' : 'ok',
      `Izoh tasdiqlandi — «${r.product.title}» sahifasida endi ko'rinadi, ${r.user.name}ga bildirishnoma yuborildi.${sideNotes(res)}`);
  });

  const openReply = () => {
    setText(r.reply || ''); setMode('reply'); setErr(null);
    setTimeout(() => taRef.current?.focus(), 30);
  };

  const sendReply = () => run('reply', async () => {
    const res = await replyComment(r._id, text);
    setMode(null);
    onDone(res.notification?.error ? 'warn' : 'ok',
      `Javob ${r.reply ? 'yangilandi' : 'yozildi'} — ${r.user.name}ga bildirishnoma yuborildi.${sideNotes(res)}`);
  });

  const dropReply = () => run('unreply', async () => {
    await removeReply(r._id);
    onDone('ok', 'Javob olib tashlandi.');
  });

  const reject = () => run('reject', async () => {
    const res = await rejectComment(r._id, reason);
    setMode(null);
    onDone(res.rating_sync?.error ? 'warn' : 'ok',
      `Izoh o'chirildi. Nusxasi saqlandi — «O'chirilganlar» bo'limidan qaytarish mumkin.${sideNotes(res)}`);
  });

  const len = text.trim().length;
  const same = text.trim() === (r.reply || '').trim();

  return (
    <div className="iz-actions">
      {!mode && (
        <div className="iz-bar">
          {wait && (
            <Button size="sm" variant="primary" icon={busy === 'approve' ? <Spinner className="sm" /> : <CheckCircle2 size={14} />}
                    onClick={approve} disabled={!!busy}>
              Tasdiqlash
            </Button>
          )}
          <Button size="sm" icon={r.reply ? <Pencil size={14} /> : <Reply size={14} />} onClick={openReply} disabled={!!busy}>
            {r.reply ? 'Javobni tahrirlash' : 'Javob yozish'}
          </Button>
          {r.reply && (
            <Button size="sm" variant="ghost" icon={busy === 'unreply' ? <Spinner className="sm" /> : <X size={14} />}
                    onClick={dropReply} disabled={!!busy}>
              Javobni olib tashlash
            </Button>
          )}
          <span className="grow" />
          <Button size="sm" variant="danger" icon={<Trash2 size={14} />}
                  onClick={() => { setMode('reject'); setErr(null); }} disabled={!!busy}>
            {wait ? 'Rad etish' : "O'chirish"}
          </Button>
        </div>
      )}

      {mode === 'reply' && (
        <div className="iz-panel">
          <textarea
            ref={taRef} className="rv-textarea iz-ta" value={text} maxLength={MAX_REPLY}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && len && !same && !busy) sendReply();
              if (e.key === 'Escape') setMode(null);
            }}
            placeholder={`${r.user.name}ga do'kon nomidan javob…`}
          />
          <div className="iz-panel-foot">
            <span className="rv-foot-hint">
              <Bell size={13} />
              Javob mahsulot sahifasida izoh ostida chiqadi va mijozga bildirishnoma boradi.
              {wait && <b> Izoh hali tasdiqlanmagan — javob saytda tasdiqdan keyin ko'rinadi.</b>}
            </span>
            <span className={`iz-len ${len > MAX_REPLY * 0.9 ? 'warn' : ''}`}>{len} / {MAX_REPLY}</span>
            <Button size="sm" variant="ghost" onClick={() => setMode(null)} disabled={!!busy}>Bekor</Button>
            <Button size="sm" variant="primary" icon={busy === 'reply' ? <Spinner className="sm" /> : <Send size={14} />}
                    onClick={sendReply} disabled={!len || same || !!busy} title="Ctrl+Enter">
              {r.reply ? 'Saqlash' : 'Javob yuborish'}
            </Button>
          </div>
        </div>
      )}

      {mode === 'reject' && (
        <div className="iz-panel iz-panel-bad">
          <div className="iz-reject-txt">
            <AlertTriangle size={15} />
            <span>
              Izoh do'kon bazasidan <b>o'chiriladi</b>{r.status === 'checked' && ' va mahsulot reytingidan chiqariladi'}.
              Do'konda «rad etildi» holati yo'q — adminka ham shunday qiladi. Nusxasi saqlanadi va
              «O'chirilganlar» bo'limidan qaytarish mumkin. Mijozga xabar borMAYDI.
            </span>
          </div>
          <Input size="sm" value={reason} maxLength={300} autoFocus
                 onChange={(e) => setReason(e.target.value)}
                 onKeyDown={(e) => { if (e.key === 'Enter' && !busy) reject(); if (e.key === 'Escape') setMode(null); }}
                 placeholder="Sabab (ixtiyoriy, faqat panel jurnali uchun): spam, haqorat, boshqa mahsulot haqida…" />
          <div className="iz-panel-foot">
            <span className="grow" />
            <Button size="sm" variant="ghost" onClick={() => setMode(null)} disabled={!!busy}>Bekor</Button>
            <Button size="sm" variant="danger" icon={busy === 'reject' ? <Spinner className="sm" /> : <Trash2 size={14} />}
                    onClick={reject} disabled={!!busy}>
              Ha, o'chirish
            </Button>
          </div>
        </div>
      )}

      {err && <div className="iz-err"><AlertTriangle size={13} /> {err}</div>}
    </div>
  );
}

/* ── O'chirilgan izohlar (qaytarish mumkin) ──────────────────── */
function RemovedList({ rows, loading, onDone, onPhoto }) {
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState(null);

  const restore = async (r) => {
    setBusy(r._id); setErr(null);
    try {
      const res = await restoreComment(r._id);
      onDone(res.rating_sync?.error ? 'warn' : 'ok',
        `Izoh qaytarildi (${res.status === 'checked' ? 'tasdiqlangan' : 'kutmoqda'} holatida).${sideNotes(res)}`);
    } catch (e) { setErr(`${r.user.name}: ${e.message}`); }
    finally { setBusy(null); }
  };

  if (loading && !rows) return <Card><div className="modal-loading"><Spinner /> Yuklanmoqda…</div></Card>;
  if (!rows?.length) {
    return (
      <Card>
        <EmptyState icon={<Trash2 size={26} />} title="O'chirilgan izoh yo'q">
          Shu paneldan rad etilgan izohlar shu yerda saqlanadi va ularni qaytarish mumkin.
        </EmptyState>
      </Card>
    );
  }

  return (
    <>
      {err && <Notice tone="bad" icon={<AlertTriangle size={16} />}>{err}</Notice>}
      <div className="rv-count">{num(rows.length)} ta o'chirilgan izoh</div>
      <div className="rv-list">
        {rows.map((r) => (
          <article key={r._id} className="rv iz-removed">
            <header className="rv-head">
              <div className="rv-who">
                <div className="rv-name">{r.user.name}</div>
                <div className="rv-sub">
                  <span>{r.product.title}</span>
                  {r.createdAt && <span>yozilgan: {dateTime(r.createdAt)}</span>}
                </div>
              </div>
              <div className="rv-head-end"><Stars value={r.rating} size={15} /></div>
            </header>
            <p className="rv-text">{r.content}</p>
            {r.photo && (
              <button type="button" className="rv-photo" onClick={() => onPhoto(r.photo)}>
                <img src={r.photo} alt="Izoh rasmi" loading="lazy" />
              </button>
            )}
            <div className="iz-bar">
              <span className="iz-removed-meta">
                <Trash2 size={12} /> {dateTime(r.removedAt)}{r.removedBy && ` · ${r.removedBy}`}
                {r.reason && <> · «{r.reason}»</>}
                {' · '}{r.status === 'checked' ? 'tasdiqlangan edi' : 'kutmoqda edi'}
              </span>
              <span className="grow" />
              <Button size="sm" icon={busy === r._id ? <Spinner className="sm" /> : <Undo2 size={14} />}
                      onClick={() => restore(r)} disabled={!!busy}>
                Qaytarish
              </Button>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}

/* ── Sahifalash ── */
function Pager({ page, pages, onGo }) {
  const list = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 1) list.push(i);
    else if (list.at(-1) !== '…') list.push('…');
  }
  return (
    <div className="pager">
      <button className="pg" onClick={() => onGo(page - 1)} disabled={page <= 1} aria-label="Oldingi"><ChevronLeft size={15} /></button>
      {list.map((p, i) => (p === '…'
        ? <span key={`g${i}`} className="pg-gap">…</span>
        : <button key={p} className={`pg ${p === page ? 'on' : ''}`} onClick={() => onGo(p)}>{p}</button>))}
      <button className="pg" onClick={() => onGo(page + 1)} disabled={page >= pages} aria-label="Keyingi"><ChevronRight size={15} /></button>
    </div>
  );
}

/* ── Rasmni kattalashtirish (portal — ReviewsPage'dagi sabab bilan) ── */
function Lightbox({ src, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  return createPortal((
    <div className="rv-lightbox" onClick={onClose} role="dialog" aria-modal="true" aria-label="Izoh rasmi">
      <button className="rv-lightbox-x" onClick={onClose} aria-label="Yopish"><X size={20} /></button>
      <img src={src} alt="Izoh rasmi" onClick={(e) => e.stopPropagation()} />
    </div>
  ), document.body);
}

