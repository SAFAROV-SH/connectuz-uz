/**
 * Sharhlar — do'kon bazasidagi `comments` kolleksiyasi.
 *
 * Sahifa ikki ishni bajaradi: mavjud sharhlarni ko'rsatadi va yangisini
 * yozadi. Yozish butun paneldagi yagona yozuv amali, shuning uchun u
 * alohida oynada (`ReviewComposer`) va ochiq ogohlantirish bilan.
 *
 * Filtrlar MANZILGA yoziladi (analitika sahifasidagi kabi) — topilgan
 * holatni havola qilib yuborish mumkin va brauzerning "orqaga" tugmasi
 * kutilganidek ishlaydi.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import {
  MessageSquare, Search, X, Plus, RefreshCw, Star, ShieldCheck,
  Image as ImageIcon, ChevronLeft, ChevronRight, Database, CheckCircle2,
  Scale, AlertTriangle,
} from 'lucide-react';
import { Button, Select, Stat, EmptyState, Notice, Spinner, Card, CardHead } from '../components/ui/index.jsx';
import ReviewCard from '../components/ReviewCard.jsx';
import ReviewComposer from '../components/ReviewComposer.jsx';
import ProductModal from '../components/ProductModal.jsx';
import { getReviews, refreshReviews, syncRatings } from '../lib/api.js';
import { num, dateTime } from '../lib/format.js';

export default function ReviewsPage() {
  const [params, setParams] = useSearchParams();

  const [data, setData] = useState(null);        // {rows, total, page, pages…}
  const [overview, setOverview] = useState(null);
  const [facets, setFacets] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  const [composing, setComposing] = useState(false);
  const [openProduct, setOpenProduct] = useState(null);
  const [lightbox, setLightbox] = useState(null);
  const [toast, setToast] = useState(null);      // yangi sharh qo'shilgani haqida

  const [q, setQ] = useState(params.get('q') || '');
  const qRef = useRef(q);

  const filters = useMemo(() => ({
    q: params.get('q') || '',
    product: params.get('product') || '',
    rating: params.get('rating') || '',
    status: params.get('status') || '',
    photo: params.get('photo') || '',
    sortKey: params.get('sortKey') || '',
    sortDir: params.get('sortDir') || '',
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

  // Qidiruv maydoni — kechiktirilgan, har harfda so'rov ketmasin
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
    getReviews(Object.fromEntries([...params]))
      .then((d) => {
        if (!alive) return;
        setData(d.data); setOverview(d.overview); setFacets(d.facets); setErr(null);
      })
      .catch((e) => { if (alive) setErr(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [params]);

  useEffect(load, [load]);

  const refresh = async () => {
    setBusy(true);
    try { await refreshReviews(); load(); } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  // ── Reyting hisoblagichini moslash ──
  //
  // Do'kon sharhlar sonini `comments` dan emas, `products.rating_count` dan
  // oladi. Yangi sharh qo'shilganda u avtomatik moslanadi, lekin ILGARI
  // qo'shilganlar sanalmay qolgan — shu tugma o'shani orqaga qarab tuzatadi.
  //
  // Ikki qadamli: avval DRY-RUN (nima o'zgarishini ko'rsatadi), keyin
  // foydalanuvchi tasdiqlaydi. Jonli mahsulot hujjatlariga tegadi, ya'ni
  // "bosdim-ketdi" bo'lmasligi kerak.
  const [syncPlan, setSyncPlan] = useState(null);   // dry-run natijasi
  const [syncDone, setSyncDone] = useState(null);   // qo'llangandan keyin
  const [syncing, setSyncing] = useState(false);

  const planSync = async () => {
    setSyncing(true); setSyncDone(null);
    try { setSyncPlan(await syncRatings({ dry: true })); }
    catch (e) { setErr(e.message); }
    finally { setSyncing(false); }
  };

  const applySync = async (prune) => {
    setSyncing(true);
    try {
      const res = await syncRatings({ prune });
      setSyncPlan(null);
      setSyncDone(res);
      await refreshReviews().catch(() => {});
      load();
    } catch (e) { setErr(e.message); }
    finally { setSyncing(false); }
  };

  // Yangi sharh qo'shildi: oyna yopiladi, ro'yxat yangilanadi va tasdiq
  // chiziqchasi ko'rinadi. Kesh serverda allaqachon tozalangan.
  const onCreated = async (review) => {
    setComposing(false);
    setToast(review);
    // Filtrlar yangi sharhni yashirib qo'ymasin — birinchi sahifaga qaytamiz
    patch({ page: '', product: '', rating: '', status: '', photo: '' });
    await refreshReviews().catch(() => {});
    load();
    setTimeout(() => setToast(null), 9000);
  };

  const active = filters.q || filters.product || filters.rating || filters.status || filters.photo;

  return (
    <div className="reviews">
      <div className="page-head">
        <div className="grow">
          <h2>Sharhlar</h2>
          <p>
            Do'kon bazasidagi mijoz sharhlari — ko'rish, filtrlash va yangisini qo'shish.
            {overview?.cachedAt && <span className="mut"> Yangilangan: {dateTime(overview.cachedAt)}</span>}
          </p>
        </div>
        <div className="row gap-2">
          <Button icon={<Scale size={15} className={syncing ? 'spin' : ''} />}
                  onClick={planSync} disabled={syncing || !!err}
                  title="Do'kondagi sharhlar sonini haqiqiy sharhlarga tenglashtirish">
            Reytingni moslash
          </Button>
          <Button icon={<RefreshCw size={15} className={busy ? 'spin' : ''} />} onClick={refresh} disabled={busy}>
            Yangilash
          </Button>
          <Button variant="primary" icon={<Plus size={16} />} onClick={() => setComposing(true)} disabled={!!err}>
            Yangi sharh
          </Button>
        </div>
      </div>

      {/* ── Reyting moslash rejasi (hali yozilmagan) ── */}
      {syncPlan && (
        <Card className="sync-plan">
          <CardHead
            icon={<Scale size={16} />} tone={syncPlan.changed ? 'warn' : 'ok'}
            title="Do'kon reyting hisoblagichi"
            sub={`${syncPlan.scanned} ta mahsulot ko'rildi`}
            action={<Button size="sm" variant="ghost" icon={<X size={14} />} onClick={() => setSyncPlan(null)} />}
          />
          {!syncPlan.changed && !syncPlan.skipped.length ? (
            <Notice tone="ok" icon={<CheckCircle2 size={16} />}>
              Hammasi joyida — hisoblagich sharhlar bilan mos.
            </Notice>
          ) : (
            <>
              {!!syncPlan.changed && (
                <>
                  <Notice tone="warn" icon={<AlertTriangle size={16} />}>
                    <b>{syncPlan.changed} ta mahsulotda</b> do'kon ko'rsatayotgan son
                    haqiqiy sharhlar soniga to'g'ri kelmayapti. Do'kon vitrinasi
                    sharhlar sonini <code>products.rating_count</code> dan oladi —
                    paneldan qo'shilgan sharhlar u yerda sanalmay qolgan.
                  </Notice>
                  <div className="table-wrap">
                    <table className="data compact sync-table">
                      <thead>
                        <tr><th>Mahsulot</th><th>Do'konda hozir</th><th>Bo'ladi</th></tr>
                      </thead>
                      <tbody>
                        {syncPlan.rows.map((r) => (
                          <tr key={r.productId}>
                            <td className="cell-title" title={r.title}>{r.title}</td>
                            <td className="mut">{r.before.count} ta · {r.before.average}★</td>
                            <td><b>{r.count} ta · {r.average}★</b></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              {/* Sharhsiz qolgan hisoblagich — ALOHIDA qaror. Uni tuzatish
                  do'kon vitrinasidan reytingni OLIB TASHLAYDI. */}
              {!!syncPlan.skipped.length && (
                <Notice tone="mut" icon={<AlertTriangle size={16} />}>
                  Yana <b>{syncPlan.skipped.length} ta mahsulotda</b> hisoblagich
                  turibdi, lekin bironta sharh yo'q (o'chirilgan sharhdan qolgan).
                  Ularni tozalash do'konda ko'rinib turgan reytingni <b>olib tashlaydi</b>,
                  shuning uchun alohida tugma:
                  <ul className="sync-list">
                    {syncPlan.skipped.map((r) => (
                      <li key={r.productId}>
                        {r.title}
                        <span className="mut"> — {r.before.count} ta · {r.before.average}★ → 0</span>
                      </li>
                    ))}
                  </ul>
                </Notice>
              )}

              <div className="row gap-2 sync-actions">
                {!!syncPlan.changed && (
                  <Button variant="primary" onClick={() => applySync(false)} disabled={syncing}>
                    {syncPlan.changed} ta hisoblagichni to'g'rilash
                  </Button>
                )}
                {!!syncPlan.skipped.length && (
                  <Button variant="danger" onClick={() => applySync(true)} disabled={syncing}>
                    Sharhsiz qoldiqni ham tozalash
                  </Button>
                )}
                <Button variant="ghost" onClick={() => setSyncPlan(null)} disabled={syncing}>Bekor</Button>
              </div>
            </>
          )}
        </Card>
      )}

      {syncDone && (
        <Notice tone="ok" icon={<CheckCircle2 size={16} />}
                action={<Button size="sm" variant="ghost" icon={<X size={14} />} onClick={() => setSyncDone(null)} />}>
          <b>Hisoblagich moslandi.</b> {syncDone.changed} ta mahsulot yangilandi —
          do'kondagi jami son {syncDone.totals.countBefore} dan {syncDone.totals.countAfter} ga o'zgardi.
          {!!syncDone.failed.length && <> {syncDone.failed.length} tasida xato bo'ldi.</>}
        </Notice>
      )}

      {toast && (
        <Notice tone="ok" icon={<CheckCircle2 size={16} />}>
          <b>Sharh qo'shildi.</b> {toast.rating}★ — «{toast.product.title}» · {toast.user.name}.
          Do'kon saytida darhol ko'rinadi.
        </Notice>
      )}

      {err ? (
        <Card>
          <EmptyState icon={<Database size={26} />} title="Sharhlarni olib bo'lmadi">{err}</EmptyState>
        </Card>
      ) : (
        <>
          {/* ── Ko'rsatkichlar ── */}
          <div className="stat-grid">
            <Stat
              tone="p" icon={<MessageSquare size={15} />} label="Jami sharh"
              value={overview ? num(overview.total) : '—'}
              note={overview ? `${overview.products} ta mahsulotga · ${overview.users} ta mijozdan` : null}
            />
            <Stat
              tone="gold" icon={<Star size={15} />} label="O'rtacha baho"
              value={overview?.avg != null ? overview.avg.toFixed(2) : '—'}
              valueTone={overview?.avg >= 4.5 ? 'ok' : overview?.avg < 3.5 ? 'bad' : null}
              note={overview ? `${overview.distribution[5]} ta besh yulduzli` : null}
            />
            <Stat
              tone={overview?.wait ? 'warn' : 'ok'} icon={<ShieldCheck size={15} />} label="Tasdiqlangan"
              value={overview ? `${num(overview.checked)} / ${num(overview.total)}` : '—'}
              note={overview?.wait
                ? `${overview.wait} ta kutmoqda — saytda ko'rinmaydi`
                : 'hammasi saytda ko\'rinadi'}
            />
            <Stat
              tone="info" icon={<ImageIcon size={15} />} label="Rasmli sharh"
              value={overview ? num(overview.withPhoto) : '—'}
              note={overview ? `oxirgi 7 kunda ${overview.lastWeek} ta yangi sharh` : null}
            />
          </div>

          {/* ── Yulduzcha taqsimoti ── */}
          {overview?.total > 0 && (
            <Card className="rv-dist-card">
              <CardHead
                icon={<Star size={16} />} tone="gold"
                title="Baholar taqsimoti"
                sub={`${overview.total} ta sharh · o'rtacha ${overview.avg?.toFixed(2)}`}
                action={filters.rating
                  ? <Button size="sm" icon={<X size={13} />} onClick={() => patch({ rating: '' })}>Filtrni olib tashlash</Button>
                  : null}
              />
              <div className="card-body tight rv-dist">
                {[5, 4, 3, 2, 1].map((s) => {
                  const n = overview.distribution[s] || 0;
                  const pctv = overview.total ? (n / overview.total) * 100 : 0;
                  const on = filters.rating === String(s);
                  return (
                    <button
                      key={s}
                      className={`rv-dist-row ${on ? 'on' : ''} ${n ? '' : 'empty'}`}
                      onClick={() => patch({ rating: on ? '' : s })}
                      disabled={!n}
                      title={n ? `${n} ta ${s} yulduzli sharh` : 'bunday baho yo\'q'}
                    >
                      <span className="rv-dist-k">{s} <Star size={11} fill="currentColor" /></span>
                      <span className="rv-dist-bar"><i style={{ width: `${pctv}%` }} /></span>
                      <span className="rv-dist-n">{n}</span>
                    </button>
                  );
                })}
              </div>
            </Card>
          )}

          {/* ── Filtrlar ── */}
          <div className="filter-bar">
            <div className="search-input sm">
              <Search size={15} />
              <input
                value={q} onChange={(e) => setQ(e.target.value)}
                placeholder="Sharh matni, mahsulot yoki mijoz…"
              />
              {q && <button className="search-clear" onClick={() => setQ('')} aria-label="Tozalash"><X size={14} /></button>}
            </div>

            <Select value={filters.product} onChange={(e) => patch({ product: e.target.value })}>
              <option value="">Barcha mahsulotlar</option>
              {facets?.products.map((p) => (
                <option key={p.value} value={p.value}>{p.label.slice(0, 46)} ({p.count})</option>
              ))}
            </Select>

            <Select value={filters.rating} onChange={(e) => patch({ rating: e.target.value })}>
              <option value="">Har qanday baho</option>
              {[5, 4, 3, 2, 1].map((s) => <option key={s} value={s}>{s} yulduzcha</option>)}
            </Select>

            <Select value={filters.status} onChange={(e) => patch({ status: e.target.value })}>
              <option value="">Holati: hammasi</option>
              <option value="checked">Tasdiqlangan</option>
              <option value="wait">Kutmoqda</option>
            </Select>

            <Select value={filters.photo} onChange={(e) => patch({ photo: e.target.value })}>
              <option value="">Rasm: farqi yo'q</option>
              <option value="1">Rasmli</option>
              <option value="0">Rasmsiz</option>
            </Select>

            <Select
              value={`${filters.sortKey || 'createdAt'}:${filters.sortDir || 'desc'}`}
              onChange={(e) => {
                const [sortKey, sortDir] = e.target.value.split(':');
                patch({ sortKey, sortDir });
              }}
            >
              <option value="createdAt:desc">Avval yangilari</option>
              <option value="createdAt:asc">Avval eskilari</option>
              <option value="rating:desc">Baho: yuqoridan</option>
              <option value="rating:asc">Baho: pastdan</option>
              <option value="product:desc">Mahsulot nomi</option>
              <option value="user:desc">Mijoz ismi</option>
            </Select>

            {active && (
              <Button size="sm" variant="ghost" icon={<X size={14} />}
                      onClick={() => { setQ(''); patch({ q: '', product: '', rating: '', status: '', photo: '' }); }}>
                Filtrlarni tozalash
              </Button>
            )}
          </div>

          {/* ── Ro'yxat ── */}
          {loading && !data ? (
            <Card><div className="modal-loading"><Spinner /> Sharhlar yuklanmoqda…</div></Card>
          ) : !data?.rows.length ? (
            <Card>
              <EmptyState
                icon={<MessageSquare size={26} />}
                title={active ? 'Bu filtrlarga mos sharh yo\'q' : 'Hali sharh yo\'q'}
                action={active
                  ? <Button onClick={() => { setQ(''); patch({ q: '', product: '', rating: '', status: '', photo: '' }); }}>
                      Filtrlarni tozalash
                    </Button>
                  : <Button variant="primary" icon={<Plus size={15} />} onClick={() => setComposing(true)}>
                      Birinchi sharhni qo'shish
                    </Button>}
              >
                {active
                  ? 'Filtrlarni yumshatib ko\'ring.'
                  : 'Mijozlar sharh yozganda ular shu yerda ko\'rinadi.'}
              </EmptyState>
            </Card>
          ) : (
            <>
              <div className="rv-count">
                {num(data.total)} ta sharh
                {data.pages > 1 && <span className="mut"> · {data.page}-sahifa / {data.pages}</span>}
                {loading && <Spinner className="sm" />}
              </div>

              <div className="rv-list">
                {data.rows.map((r) => (
                  <ReviewCard
                    key={r._id}
                    review={r}
                    onPhoto={setLightbox}
                    onProduct={setOpenProduct}
                  />
                ))}
              </div>

              {data.pages > 1 && (
                <Pager page={data.page} pages={data.pages} onGo={(p) => patch({ page: p }, { keepPage: true })} />
              )}
            </>
          )}
        </>
      )}

      {composing && <ReviewComposer onClose={() => setComposing(false)} onCreated={onCreated} />}
      {openProduct && <ProductModal id={openProduct} onClose={() => setOpenProduct(null)} />}
      {lightbox && <Lightbox src={lightbox} onClose={() => setLightbox(null)} />}
    </div>
  );
}

/* ── Sahifalash (analitikadagi bilan bir xil ko'rinish) ── */
function Pager({ page, pages, onGo }) {
  const list = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 1) list.push(i);
    else if (list.at(-1) !== '…') list.push('…');
  }
  return (
    <div className="pager">
      <button className="pg" onClick={() => onGo(page - 1)} disabled={page <= 1} aria-label="Oldingi">
        <ChevronLeft size={15} />
      </button>
      {list.map((p, i) => (p === '…'
        ? <span key={`g${i}`} className="pg-gap">…</span>
        : <button key={p} className={`pg ${p === page ? 'on' : ''}`} onClick={() => onGo(p)}>{p}</button>))}
      <button className="pg" onClick={() => onGo(page + 1)} disabled={page >= pages} aria-label="Keyingi">
        <ChevronRight size={15} />
      </button>
    </div>
  );
}

/* ── Rasmni kattalashtirish ──
   Sharh rasmi kartada kichik ko'rinadi; mijoz nimani suratga olganini
   ko'rish uchun to'liq o'lchamda ochiladi.

   PORTAL orqali `document.body` ga chiqariladi. `.workspace` da
   `animation: fade-up … both` turibdi va uning transform'i `position:
   fixed` uchun yangi tayanch yaratadi — portalsiz bu oyna butun ekranni
   emas, faqat ish maydonini qoplardi (ProductModal'da ham shu sabab). */
function Lightbox({ src, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return createPortal((
    <div className="rv-lightbox" onClick={onClose} role="dialog" aria-modal="true" aria-label="Sharh rasmi">
      <button className="rv-lightbox-x" onClick={onClose} aria-label="Yopish"><X size={20} /></button>
      <img src={src} alt="Sharh rasmi" onClick={(e) => e.stopPropagation()} />
    </div>
  ), document.body);
}
