/**
 * Afzalliklar — `products.description` ni qo'lda va AI bilan boshqarish.
 *
 * MAYDON NOMI CHALG'ITMASIN: bazada mahsulot matni ikki joyda —
 * `about` uzun tavsif (bu bo'lim unga tegmaydi), `description` esa
 * mahsulot kartasidagi afzalliklar ro'yxati, har qatori bitta afzallik.
 *
 * Sahifa ISH NAVBATI sifatida qurilgan (kalit so'zlar bo'limidagi kabi):
 * sukut bo'yicha qatori eng kam mahsulotlar tepada. Asosiy ish — 211 ta
 * mahsulotda ro'yxat o'rniga bitta uzun paragraf turibdi; ular «Matn»
 * filtri ostida yig'ilgan.
 *
 * Filtrlar manzilga yoziladi — havolani ulashish va «orqaga» tugmasi
 * kutilganidek ishlaydi.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ListChecks, Search, X, RefreshCw, ChevronLeft, ChevronRight, Database,
  Package, AlertTriangle, CheckCircle2, Layers, Sparkles, Pencil, List,
  AlignLeft, Hash, Ruler, Wand2,
} from 'lucide-react';
import { Button, Select, Stat, EmptyState, Notice, Spinner, Card, CardHead, Badge } from '../components/ui/index.jsx';
import BenefitEditor from '../components/BenefitEditor.jsx';
import BenefitAiPanel from '../components/BenefitAiPanel.jsx';
import BenefitSamplePanel from '../components/BenefitSamplePanel.jsx';
import { getBenefits, refreshBenefits } from '../lib/api.js';
import { num } from '../lib/format.js';

const VIEWS = ['list', 'ai', 'sample'];

export default function BenefitsPage() {
  const [params, setParams] = useSearchParams();

  const [data, setData] = useState(null);
  const [overview, setOverview] = useState(null);
  const [facets, setFacets] = useState(null);
  const [icons, setIcons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [toast, setToast] = useState(null);

  const [q, setQ] = useState(params.get('q') || '');
  const qRef = useRef(q);

  // Uch ko'rinish va ular UCH XIL ISHNI bajaradi:
  //   list   — bazadagi mahsulotni qo'lda tuzatish
  //   ai     — bazadagi mahsulotlarga AI bilan afzallik yozdirish
  //   sample — mahsulot NOMIDAN karta matnini yozdirish (bazaga tegmaydi)
  const view = VIEWS.includes(params.get('view')) ? params.get('view') : 'list';

  const filters = useMemo(() => ({
    q: params.get('q') || '',
    category: params.get('category') || '',
    brand: params.get('brand') || '',
    quality: params.get('quality') || '',
    edited: params.get('edited') || '',
    status: params.get('status') || '',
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
    // «Namuna» bo'limchasi bazaga umuman tegmaydi — ochilganda 853 ta
    // mahsulotni tortib olish bekorga bo'lardi. Qaytib kelinganda
    // `params` o'zgargani uchun bu effekt qayta ishga tushadi.
    if (params.get('view') === 'sample') return undefined;

    let alive = true;
    setLoading(true);
    getBenefits(Object.fromEntries([...params]))
      .then((d) => {
        if (!alive) return;
        setData(d.data); setOverview(d.overview); setFacets(d.facets); setIcons(d.icons); setErr(null);
      })
      .catch((e) => { if (alive) setErr(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [params]);

  useEffect(load, [load]);

  const refresh = async () => {
    setBusy(true);
    try { await refreshBenefits(); load(); } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const onSaved = (r) => {
    setToast(r);
    load();
    setTimeout(() => setToast(null), 7000);
  };

  const active = filters.q || filters.category || filters.brand || filters.quality
    || filters.edited || filters.status;
  const clearAll = () => { setQ(''); patch({ q: '', category: '', brand: '', quality: '', edited: '', status: '' }); };

  return (
    <div className="keywords benefits">
      <div className="page-head">
        <div className="grow">
          <h2>Afzalliklar</h2>
          <p>
            {view === 'sample'
              ? <>Mahsulot <b>nomidan</b> karta matnini yozdirish: nom, afzalliklar
                 va batafsil tavsif. Bazaga yozilmaydi — natija nusxa olish uchun.</>
              : <>Mahsulot kartasidagi afzalliklar ro'yxati (<code>description</code>) —
                 har qatori bitta afzallik. Ro'yxat qatori eng kam mahsulotdan
                 boshlanadi: yuqoridan pastga tuzatib boring.</>}
          </p>
        </div>
        {/* Kesh — mahsulotlar ro'yxatiniki. «Namuna» bazani umuman
            o'qimaydi, shuning uchun u yerda tugma ko'rsatilmaydi. */}
        {view !== 'sample' && (
          <Button icon={<RefreshCw size={15} className={busy ? 'spin' : ''} />} onClick={refresh} disabled={busy}>
            Yangilash
          </Button>
        )}
      </div>

      {/* Qo'lda tahrirlash va AI — bitta bo'limning ikki usuli */}
      <div className="segment kw-views">
        <button className={view === 'list' ? 'on brand' : ''} onClick={() => patch({ view: '' })}>
          <List size={15} /> Ro'yxat
        </button>
        <button className={view === 'ai' ? 'on brand' : ''} onClick={() => patch({ view: 'ai' })}>
          <Sparkles size={15} /> AI bilan yozdirish
        </button>
        {/* Uchinchisi boshqa ishni bajaradi: bazadagi mahsulotni emas,
            HALI YO'Q mahsulotning matnini yozadi. */}
        <button className={view === 'sample' ? 'on brand' : ''} onClick={() => patch({ view: 'sample' })}>
          <Wand2 size={15} /> Namuna
        </button>
      </div>

      {toast && (
        <Notice tone={toast.reverted ? 'warn' : 'ok'} icon={<CheckCircle2 size={16} />}>
          {toast.reverted
            ? <>Oldingi holat qaytarildi — endi <b>{toast.count} ta</b> afzallik.</>
            : toast.changed
              ? <>Saqlandi — <b>{toast.count} ta</b> afzallik. Do'kon saytida darhol ko'rinadi.</>
              : <>O'zgarish bo'lmadi — bazaga tegilmadi.</>}
        </Notice>
      )}

      {err ? (
        <Card><EmptyState icon={<Database size={26} />} title="Ma'lumotni olib bo'lmadi">{err}</EmptyState></Card>
      ) : view === 'sample' ? (
        <BenefitSamplePanel />
      ) : view === 'ai' ? (
        <BenefitAiPanel facets={facets} onApplied={() => { refreshBenefits().catch(() => {}); load(); }} />
      ) : (
        <>
          <div className="stat-grid">
            <Stat
              tone="p" icon={<Package size={15} />} label="Mahsulot"
              value={overview ? num(overview.products) : '—'}
              note={overview ? `${num(overview.totalBenefits)} ta afzallik qatori` : null}
            />
            <Stat
              tone="info" icon={<Hash size={15} />} label="O'rtacha"
              value={overview ? overview.avg : '—'}
              note="bitta mahsulotdagi afzallik soni"
            />
            <Stat
              tone={overview?.text || overview?.empty ? 'warn' : 'ok'} icon={<AlignLeft size={15} />}
              label="Ro'yxat emas"
              value={overview ? num(overview.text + overview.empty) : '—'}
              valueTone={overview?.text + overview?.empty > 0 ? 'warn' : 'ok'}
              note={overview ? `${overview.text} tasida bitta uzun matn · ${overview.empty} tasi bo'sh` : null}
            />
            <Stat
              tone="ok" icon={<Pencil size={15} />} label="Qo'lda tuzatilgan"
              value={overview ? num(overview.edited) : '—'}
              note={overview ? `${num(overview.products - overview.edited)} ta hali tegilmagan` : null}
            />
          </div>

          {/* ── Ish navbati: tez filtrlar ──
              «Matn» — asosiy ish: ro'yxat o'rniga bitta paragraf turibdi. */}
          <div className="report-tabs">
            {[
              { id: '', label: 'Hammasi', icon: Layers, n: overview?.products },
              { id: 'text', label: "Matn (ro'yxat emas)", icon: AlignLeft, n: overview?.text },
              { id: 'empty', label: "Bo'sh", icon: AlertTriangle, n: overview?.empty },
              { id: 'few', label: `Kam (${overview?.fewThreshold ?? 5} tadan kam)`, icon: Hash, n: overview?.few },
              { id: 'many', label: `Ko'p (${overview?.manyThreshold ?? 8} tadan ko'p)`, icon: Sparkles, n: overview?.many },
            ].map(({ id, label, icon: Icon, n }) => (
              <button
                key={id || 'all'}
                className={`report-tab ${filters.quality === id ? 'on' : ''}`}
                onClick={() => patch({ quality: id })}
              >
                <Icon size={14} />{label}
                {n != null && <span className="tab-n">{num(n)}</span>}
              </button>
            ))}
          </div>

          <div className="filter-bar">
            <div className="search-input sm">
              <Search size={15} />
              <input value={q} onChange={(e) => setQ(e.target.value)}
                     placeholder="Mahsulot nomi yoki afzallik matni…" />
              {q && <button className="search-clear" onClick={() => setQ('')} aria-label="Tozalash"><X size={14} /></button>}
            </div>

            <Select value={filters.category} onChange={(e) => patch({ category: e.target.value })}>
              <option value="">Barcha kategoriyalar</option>
              {facets?.categories.map((c) => (
                <option key={c.value} value={c.value}>{c.label.slice(0, 40)} ({c.count})</option>
              ))}
            </Select>

            <Select value={filters.brand} onChange={(e) => patch({ brand: e.target.value })}>
              <option value="">Barcha brendlar</option>
              {facets?.brands.map((b) => (
                <option key={b.value} value={b.value}>{b.label.slice(0, 40)} ({b.count})</option>
              ))}
            </Select>

            <Select value={filters.edited} onChange={(e) => patch({ edited: e.target.value })}>
              <option value="">Tahrir: farqi yo'q</option>
              <option value="1">Qo'lda tuzatilgan</option>
              <option value="0">Hali tegilmagan</option>
            </Select>

            <Select value={filters.status} onChange={(e) => patch({ status: e.target.value })}>
              <option value="">Holati: hammasi</option>
              <option value="active">Faol</option>
              <option value="inactive">Nofaol</option>
            </Select>

            {active && (
              <Button size="sm" variant="ghost" icon={<X size={14} />} onClick={clearAll}>
                Tozalash
              </Button>
            )}
          </div>

          {loading && !data ? (
            <Card><div className="modal-loading"><Spinner /> Yuklanmoqda…</div></Card>
          ) : !data?.rows.length ? (
            <Card>
              <EmptyState icon={<ListChecks size={26} />} title="Mos mahsulot topilmadi"
                          action={active ? <Button onClick={clearAll}>Filtrlarni tozalash</Button> : null}>
                Filtrlarni yumshatib ko'ring.
              </EmptyState>
            </Card>
          ) : (
            <>
              <div className="rv-count">
                {num(data.total)} ta mahsulot
                {data.pages > 1 && <span className="mut"> · {data.page}-sahifa / {data.pages}</span>}
                {loading && <Spinner className="sm" />}
              </div>

              <div className="kw-list bf-list">
                {data.rows.map((r) => (
                  <button key={r._id} className="kw-row bf-row" onClick={() => setOpenId(r._id)}>
                    {r.image
                      ? <img className="kw-row-img" src={r.image} alt="" loading="lazy" />
                      : <span className="kw-row-img kw-img-ph"><Package size={16} /></span>}

                    <span className="kw-row-main">
                      <span className="kw-row-title">
                        {r.title}
                        {!r.status && <Badge tone="mut">nofaol</Badge>}
                        {r.editedAt && <Badge tone="ok"><Pencil size={10} />tuzatilgan</Badge>}
                        {/* Bitta uzun qator — ro'yxat emas, paragraf. Aynan
                            shu belgi bo'yicha ish navbati tuziladi. */}
                        {r.count === 1 && r.longest > (overview?.softLineLength ?? 120) && (
                          <Badge tone="warn"><AlignLeft size={10} />matn</Badge>
                        )}
                      </span>
                      <span className="kw-row-sub">{r.category} · {r.brand}</span>
                      <span className="bf-row-lines">
                        {r.benefits.length
                          ? r.benefits.slice(0, 6).map((l, i) => (
                            <span key={i} className="bf-row-line">{l}</span>
                          ))
                          : <span className="kw-empty">afzallik yozilmagan</span>}
                        {r.benefits.length > 6 && (
                          <span className="mut bf-row-more">yana {r.benefits.length - 6} ta…</span>
                        )}
                      </span>
                    </span>

                    <span className={`kw-row-n ${r.count === 0 ? 'bad' : r.count < (overview?.fewThreshold ?? 5) ? 'warn' : ''}`}>
                      {r.count}
                    </span>
                  </button>
                ))}
              </div>

              {data.pages > 1 && (
                <Pager page={data.page} pages={data.pages}
                       onGo={(p) => patch({ page: p }, { keepPage: true })} />
              )}
            </>
          )}

          {/* Katalogda qaysi belgilar qabul qilingan — yangi afzallik
              yozayotganda har kim o'z emojisini o'ylab topmasin. */}
          {icons.length > 0 && (
            <Card>
              <CardHead icon={<Ruler size={16} />} tone="info"
                        title="Katalogda eng ko'p ishlatilgan belgilar"
                        sub="yangi afzallik yozganda shu belgilardan foydalaning — kartalar bir xil ko'rinsin" />
              <div className="card-body tight bf-icons">
                {icons.map((c) => (
                  <span key={c.icon} className="bf-icon">
                    <b>{c.icon}</b><i>{num(c.count)}</i>
                  </span>
                ))}
              </div>
            </Card>
          )}
        </>
      )}

      {openId && (
        <BenefitEditor id={openId} onClose={() => setOpenId(null)} onSaved={onSaved} />
      )}
    </div>
  );
}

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
