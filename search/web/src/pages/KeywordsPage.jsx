/**
 * Kalit so'zlar — `products.searchKeywords` ni qo'lda boshqarish.
 *
 * Sahifa ISH NAVBATI sifatida qurilgan: sukut bo'yicha kalit so'zi eng kam
 * mahsulotlar tepada turadi, ya'ni ro'yxatni yuqoridan pastga qarab
 * tuzatib borish mumkin. Tahrirlanganlar belgilanadi, shuning uchun qayerda
 * to'xtaganingiz ko'rinib turadi.
 *
 * Filtrlar manzilga yoziladi — havolani ulashish va «orqaga» tugmasi
 * kutilganidek ishlaydi (analitika va sharhlar sahifalaridagi kabi).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Tag, Search, X, RefreshCw, ChevronLeft, ChevronRight, Database, Package,
  AlertTriangle, CheckCircle2, Hash, Layers, Sparkles, Pencil, List,
} from 'lucide-react';
import { Button, Select, Stat, EmptyState, Notice, Spinner, Card, CardHead, Badge } from '../components/ui/index.jsx';
import KeywordEditor from '../components/KeywordEditor.jsx';
import KeywordAiPanel from '../components/KeywordAiPanel.jsx';
import { getKeywords, refreshKeywords } from '../lib/api.js';
import { num, dateTime } from '../lib/format.js';

export default function KeywordsPage() {
  const [params, setParams] = useSearchParams();

  const [data, setData] = useState(null);
  const [overview, setOverview] = useState(null);
  const [facets, setFacets] = useState(null);
  const [cloud, setCloud] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [toast, setToast] = useState(null);

  const [q, setQ] = useState(params.get('q') || '');
  const qRef = useRef(q);

  // Ikki ko'rinish: qo'lda tahrirlash ro'yxati va AI bo'limchasi.
  // Manzilga yoziladi — havolani ulashish va "orqaga" ishlaydi.
  const view = params.get('view') === 'ai' ? 'ai' : 'list';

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
    let alive = true;
    setLoading(true);
    getKeywords(Object.fromEntries([...params]))
      .then((d) => {
        if (!alive) return;
        setData(d.data); setOverview(d.overview); setFacets(d.facets); setCloud(d.cloud); setErr(null);
      })
      .catch((e) => { if (alive) setErr(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [params]);

  useEffect(load, [load]);

  const refresh = async () => {
    setBusy(true);
    try { await refreshKeywords(); load(); } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const onSaved = (r) => {
    setToast(r);
    load();
    setTimeout(() => setToast(null), 7000);
  };

  const active = filters.q || filters.category || filters.brand || filters.quality || filters.edited || filters.status;
  const clearAll = () => { setQ(''); patch({ q: '', category: '', brand: '', quality: '', edited: '', status: '' }); };

  return (
    <div className="keywords">
      <div className="page-head">
        <div className="grow">
          <h2>Kalit so'zlar</h2>
          <p>
            Do'kon qidiruvi shu maydondan foydalanadi (<code>searchKeywords</code>).
            Ro'yxat kalit so'zi eng kam mahsulotdan boshlanadi — yuqoridan pastga tuzatib boring.
          </p>
        </div>
        <Button icon={<RefreshCw size={15} className={busy ? 'spin' : ''} />} onClick={refresh} disabled={busy}>
          Yangilash
        </Button>
      </div>

      {/* Qo'lda tahrirlash va AI — bitta bo'limning ikki usuli */}
      <div className="segment kw-views">
        <button className={view === 'list' ? 'on brand' : ''}
                onClick={() => patch({ view: '' })}>
          <List size={15} /> Ro'yxat
        </button>
        <button className={view === 'ai' ? 'on brand' : ''}
                onClick={() => patch({ view: 'ai' })}>
          <Sparkles size={15} /> AI bilan yozdirish
        </button>
      </div>

      {toast && (
        <Notice tone={toast.reverted ? 'warn' : 'ok'} icon={<CheckCircle2 size={16} />}>
          {toast.reverted
            ? <>Oldingi holat qaytarildi — endi <b>{toast.count} ta</b> kalit so'z.</>
            : toast.changed
              ? <>Saqlandi — <b>{toast.count} ta</b> kalit so'z. Do'kon qidiruvida darhol ishlaydi.</>
              : <>O'zgarish bo'lmadi — bazaga tegilmadi.</>}
        </Notice>
      )}

      {err ? (
        <Card><EmptyState icon={<Database size={26} />} title="Ma'lumotni olib bo'lmadi">{err}</EmptyState></Card>
      ) : view === 'ai' ? (
        <KeywordAiPanel facets={facets} onApplied={() => { refreshKeywords().catch(() => {}); load(); }} />
      ) : (
        <>
          <div className="stat-grid">
            <Stat
              tone="p" icon={<Package size={15} />} label="Mahsulot"
              value={overview ? num(overview.products) : '—'}
              note={overview ? `${num(overview.totalKeywords)} ta kalit so'z · ${num(overview.uniqueKeywords)} tasi noyob` : null}
            />
            <Stat
              tone="info" icon={<Hash size={15} />} label="O'rtacha"
              value={overview ? overview.avg : '—'}
              note="bitta mahsulotga to'g'ri keladigan kalit so'z"
            />
            <Stat
              tone={overview?.empty || overview?.few ? 'warn' : 'ok'} icon={<AlertTriangle size={15} />}
              label="E'tibor talab"
              value={overview ? num(overview.empty + overview.few) : '—'}
              valueTone={overview?.empty + overview?.few > 0 ? 'warn' : 'ok'}
              note={overview ? `${overview.empty} ta bo'sh · ${overview.few} tasida ${overview.fewThreshold} tadan kam` : null}
            />
            <Stat
              tone="ok" icon={<Pencil size={15} />} label="Qo'lda tuzatilgan"
              value={overview ? num(overview.edited) : '—'}
              note={overview ? `${num(overview.products - overview.edited)} ta hali tegilmagan` : null}
            />
          </div>

          {/* ── Ish navbati: tez filtrlar ── */}
          <div className="report-tabs">
            {[
              { id: '', label: 'Hammasi', icon: Layers, n: overview?.products },
              { id: 'empty', label: "Bo'sh", icon: AlertTriangle, n: overview?.empty },
              { id: 'few', label: `Kam (${overview?.fewThreshold ?? 5} tadan kam)`, icon: Hash, n: overview?.few },
              { id: 'many', label: `Juda ko'p (${overview?.manyThreshold ?? 20} tadan ko'p)`, icon: Sparkles, n: overview?.many },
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
                     placeholder="Mahsulot nomi yoki kalit so'z…" />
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
              <EmptyState icon={<Tag size={26} />} title="Mos mahsulot topilmadi"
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

              <div className="kw-list">
                {data.rows.map((r) => (
                  <button key={r._id} className="kw-row" onClick={() => setOpenId(r._id)}>
                    {r.image
                      ? <img className="kw-row-img" src={r.image} alt="" loading="lazy" />
                      : <span className="kw-row-img kw-img-ph"><Package size={16} /></span>}

                    <span className="kw-row-main">
                      <span className="kw-row-title">
                        {r.title}
                        {!r.status && <Badge tone="mut">nofaol</Badge>}
                        {r.editedAt && <Badge tone="ok"><Pencil size={10} />tuzatilgan</Badge>}
                      </span>
                      <span className="kw-row-sub">{r.category} · {r.brand}</span>
                      <span className="kw-row-words">
                        {r.keywords.length
                          ? r.keywords.map((w) => <span key={w} className="kw-mini">{w}</span>)
                          : <span className="kw-empty">kalit so'z yo'q</span>}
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

          {/* Katalogda qanday so'zlar allaqachon ishlatilgan — yozishda yordam beradi */}
          {cloud.length > 0 && (
            <Card>
              <CardHead icon={<Hash size={16} />} tone="info"
                        title="Katalogda eng ko'p ishlatilgan kalit so'zlar"
                        sub="bosilsa — o'sha so'z bor mahsulotlar ko'rsatiladi" />
              <div className="card-body tight kw-cloud">
                {cloud.map((c) => (
                  <button key={c.word} className={`kw-cloud-w ${filters.q === c.word ? 'on' : ''}`}
                          onClick={() => { setQ(c.word); patch({ q: c.word }); }}>
                    {c.word}<i>{c.count}</i>
                  </button>
                ))}
              </div>
            </Card>
          )}
        </>
      )}

      {openId && (
        <KeywordEditor id={openId} onClose={() => setOpenId(null)} onSaved={onSaved} />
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
