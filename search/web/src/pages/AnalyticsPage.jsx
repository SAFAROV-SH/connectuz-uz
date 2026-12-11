/**
 * Analitika — do'kon bazasidagi (MongoDB) mahsulotlar tahlili.
 *
 * MUHIM: bu sahifa bazaning maydon nomlarini BILMAYDI. Server hisobot bilan
 * birga `columns` ro'yxatini ham yuboradi, jadval esa o'shanga qarab
 * chiziladi. Shu sabab bazadagi maydon boshqacha atalsa yoki yangi
 * ko'rsatkich qo'shilsa, bu faylni qayta yozish shart emas.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search, X, RefreshCw, FileDown, Package, Trophy, Ban, Eye, EyeOff, ShoppingCart,
  Ghost, PackageX, Layers, TrendingDown, ChevronLeft, ChevronRight, ChevronDown,
  AlertTriangle, Database, Boxes, Percent, ArrowUp, ArrowDown, Wallet, Heart, Tag,
  Truck, CheckCircle2,
} from 'lucide-react';
import { Button, Select, Input, Badge, Stat, EmptyState, Notice, Spinner } from '../components/ui/index.jsx';
import ProductModal from '../components/ProductModal.jsx';
import { getAnalytics, getReport, analyticsExportUrl, refreshAnalytics } from '../lib/api.js';
import { sum, num } from '../lib/format.js';

// Server hisobot bilan ikonka NOMINI yuboradi — komponentga shu yerda o'giriladi.
const ICONS = {
  package: Package, trophy: Trophy, ban: Ban, eye: Eye, 'eye-off': EyeOff,
  'shopping-cart': ShoppingCart, 'cart-off': ShoppingCart, ghost: Ghost,
  'package-x': PackageX, layers: Layers, 'trending-down': TrendingDown,
  wallet: Wallet, heart: Heart, tag: Tag,
};

export default function AnalyticsPage() {
  const [params, setParams] = useSearchParams();

  const [meta, setMeta] = useState(null);       // hisobotlar, KPI, filtr qiymatlari, sxema
  const [metaErr, setMetaErr] = useState(null);
  const [data, setData] = useState(null);       // joriy hisobot jadvali
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  // Ochiq modal — jadval qatoriga bosilganda mahsulot id si shu yerga tushadi
  const [openId, setOpenId] = useState(null);

  const report = params.get('r') || 'all';
  const page = Number(params.get('page')) || 1;

  // Filtr maydonlari — yozilayotganda har harfda so'rov ketmasligi uchun
  // alohida holatda turadi va 400 ms dan keyin manzilga yoziladi.
  const [q, setQ] = useState(params.get('q') || '');
  const qRef = useRef(q);

  const filters = useMemo(() => ({
    q: params.get('q') || '',
    category: params.get('category') || '',
    brand: params.get('brand') || '',
    minPrice: params.get('minPrice') || '',
    maxPrice: params.get('maxPrice') || '',
    stock: params.get('stock') || '',
    status: params.get('status') || '',
    discount: params.get('discount') || '',
    sortKey: params.get('sortKey') || '',
    sortDir: params.get('sortDir') || '',
  }), [params]);

  /** Manzil parametrlarini yangilaydi (sahifa raqami filtr o'zgarsa 1 ga qaytadi). */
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

  // Qidiruv maydoni — kechiktirilgan (debounce)
  useEffect(() => {
    qRef.current = q;
    const t = setTimeout(() => {
      if (qRef.current !== (params.get('q') || '')) patch({ q: qRef.current });
    }, 400);
    return () => clearTimeout(t);
  }, [q]);   // eslint-disable-line react-hooks/exhaustive-deps

  // Sahifa ochilganda: hisobotlar ro'yxati, KPI va filtr qiymatlari
  const loadMeta = useCallback(() => {
    getAnalytics()
      .then((d) => { setMeta(d); setMetaErr(null); })
      .catch((e) => setMetaErr(e.message));
  }, []);
  useEffect(() => { loadMeta(); }, [loadMeta]);

  // Hisobot jadvali — hisobot, sahifa yoki filtr o'zgarganda qayta so'raladi
  useEffect(() => {
    let alive = true;
    setLoading(true);
    getReport(report, { page, ...filters })
      .then((d) => { if (alive) { setData(d.data); setErr(null); } })
      .catch((e) => { if (alive) { setErr(e.message); setData(null); } })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [report, page, filters]);

  const onRefresh = async () => {
    setBusy(true);
    try {
      await refreshAnalytics();
      loadMeta();
      const d = await getReport(report, { page, ...filters });
      setData(d.data); setErr(null);
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  // Baza umuman ochilmadi — sabab va yechimni ko'rsatamiz
  if (metaErr) return <ConnectionError error={metaErr} onRetry={loadMeta} />;

  const reports = meta?.reports || [];
  const hasFilters = Boolean(filters.q || filters.category || filters.brand || filters.minPrice
    || filters.maxPrice || filters.stock || filters.status || filters.discount);

  return (
    <div className="analytics">
      {/* ── Umumiy ko'rsatkichlar ── */}
      <Kpi o={meta?.overview} />

      {/* ── Hisobot tanlash ── */}
      <div className="report-tabs">
        {reports.map((r) => {
          const Icon = ICONS[r.icon] || Package;
          return (
            <button key={r.id} type="button" title={r.desc}
                    className={`report-tab ${report === r.id ? 'on' : ''}`}
                    onClick={() => patch({ r: r.id, sortKey: '', sortDir: '' })}>
              <Icon size={14} /> {r.name}
            </button>
          );
        })}
        {!reports.length && <span className="mut">hisobotlar yuklanmoqda…</span>}
      </div>

      {/* ── Filtrlar ── */}
      <div className="filter-bar">
        <div className="search-input sm">
          <Search size={15} className="mut" />
          <input value={q} onChange={(e) => setQ(e.target.value)} type="search"
                 placeholder="Mahsulot nomi yoki artikul bo'yicha qidirish" autoComplete="off" />
          {q && <button type="button" className="search-clear" onClick={() => setQ('')}><X size={13} /></button>}
        </div>

        {meta?.facets?.categories?.length > 0 && (
          <Select value={filters.category} onChange={(e) => patch({ category: e.target.value })}
                  aria-label="Kategoriya">
            <option value="">Barcha kategoriyalar</option>
            {meta.facets.categories.map((c) => (
              <option key={c.value} value={c.value}>{c.label} ({c.count})</option>
            ))}
          </Select>
        )}

        {meta?.facets?.brands?.length > 0 && (
          <Select value={filters.brand} onChange={(e) => patch({ brand: e.target.value })} aria-label="Brend">
            <option value="">Barcha brendlar</option>
            {meta.facets.brands.map((b) => (
              <option key={b.value} value={b.value}>{b.label} ({b.count})</option>
            ))}
          </Select>
        )}

        <Select value={filters.stock} onChange={(e) => patch({ stock: e.target.value })} aria-label="Qoldiq">
          <option value="">Qoldiq: barchasi</option>
          <option value="in">Omborda bor</option>
          <option value="out">Omborda yo'q</option>
        </Select>

        <Select value={filters.status} onChange={(e) => patch({ status: e.target.value })} aria-label="Holat">
          <option value="">Holat: barchasi</option>
          <option value="active">Faol</option>
          <option value="inactive">Nofaol</option>
        </Select>

        <div className="price-range">
          <Input type="number" min="0" step="1000" placeholder="narx dan"
                 value={filters.minPrice} onChange={(e) => patch({ minPrice: e.target.value })} />
          <span className="mut">—</span>
          <Input type="number" min="0" step="1000" placeholder="gacha"
                 value={filters.maxPrice} onChange={(e) => patch({ maxPrice: e.target.value })} />
        </div>

        <button type="button" className={`toggle ${filters.discount ? 'on' : ''}`}
                onClick={() => patch({ discount: filters.discount ? '' : '1' })}>
          <Percent size={13} /> Chegirmada
        </button>

        <span className="grow" />

        {hasFilters && (
          <Button variant="default" size="sm" icon={<X size={13} />}
                  onClick={() => setParams({ r: report }, { replace: true }) || setQ('')}>
            Tozalash
          </Button>
        )}
        <Button variant="default" size="sm" onClick={onRefresh} disabled={busy}
                icon={busy ? <Spinner className="sm" /> : <RefreshCw size={13} />}
                title="Keshni tozalab, bazadan qaytadan o'qish">
          Yangilash
        </Button>
        <a className="btn btn-default btn-sm"
           href={analyticsExportUrl({ report, ...filters })}>
          <FileDown size={13} /> CSV
        </a>
      </div>

      {/* ── Jadval ── */}
      {err ? <ConnectionError error={err} onRetry={onRefresh} inline />
        : loading && !data ? <TableSkeleton />
        : !data ? null
        : !data.available ? (
          <Notice tone="warn" icon={<AlertTriangle size={16} />}>
            <b>{data.reason}</b>
            {data.hint && <div className="mut" style={{ marginTop: 4, fontSize: 12.5 }}>{data.hint}</div>}
          </Notice>
        ) : (
          <>
            <div className="table-head-row">
              <div>
                <b>{data.name}</b>
                <span className="mut"> — {data.desc}</span>
              </div>
              <span className="mut">
                {num(data.total)} ta natija · {data.pageSize} tadan · {data.page}/{data.pages}-sahifa
              </span>
            </div>

            <ReportTable data={data} loading={loading} onOpen={setOpenId}
                         onSort={(key) => patch({
                           sortKey: key,
                           sortDir: data.sortKey === key && data.sortDir === 'desc' ? 'asc' : 'desc',
                         })} />

            <Pager page={data.page} pages={data.pages}
                   onGo={(p) => patch({ page: p }, { keepPage: true })} />
          </>
        )}

      {/* ── Baza tuzilishi ── */}
      {meta?.schema && <SchemaPanel schema={meta.schema} />}

      {/* ── Mahsulotning to'liq ma'lumoti ── */}
      {openId && <ProductModal id={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}

/* ── Umumiy ko'rsatkichlar ──────────────────────────────────────── */
function Kpi({ o }) {
  if (!o) return <div className="stat-grid">{Array.from({ length: 6 }, (_, i) =>
    <div className="stat" key={i}><div className="skeleton" style={{ height: 44 }} /></div>)}</div>;
  if (o.available === false) return null;

  // Konversiya — yagona ko'rsatkich, unda "yaxshi/yomon" degan ma'no bor,
  // shuning uchun faqat u rang bilan baholanadi. Qolganlari xolis raqam.
  const cr = o.viewToSale;
  const crTone = cr == null ? '' : cr >= 5 ? 'ok' : cr >= 1 ? '' : 'bad';

  return (
    <div className="stat-grid">
      <Stat accent tone="p" icon={<Boxes size={14} />} label="Jami mahsulot" value={num(o.products)}
            note={`${num(o.active)} ta faol · o'rtacha ${sum(o.avgPrice)}`} />
      <Stat tone="ok" icon={<Trophy size={14} />} label="Sotilgan" value={`${num(o.sold)} dona`}
            note={`${num(o.neverSold)} ta hech sotilmagan`} />
      <Stat tone="gold" icon={<Wallet size={14} />} label="Tushum" value={sum(o.revenue)}
            note={`taxminiy · ${num(o.delivered)} dona yetkazilgan`} />
      <Stat tone="info" icon={<Eye size={14} />} label="Tashrif" value={num(o.views)}
            note={`${num(o.noViews)} ta umuman ko'rilmagan`} />
      <Stat tone="p" icon={<ShoppingCart size={14} />} label="Savatda" value={`${num(o.cart)} dona`}
            note={`${num(o.inCart)} xil mahsulotda`} />
      <Stat tone="warn" icon={<Percent size={14} />} label="Konversiya" value={`${cr ?? 0}%`}
            valueTone={crTone}
            note={o.cartToSale != null ? `tashrifdan sotuvga · savatdan ${o.cartToSale}%` : 'tashrifdan sotuvga'} />
      <Stat tone="bad" icon={<Heart size={14} />} label="Sevimlilarda" value={num(o.fav)}
            note="marta qo'shilgan" />
      <Stat tone="mut" icon={<PackageX size={14} />} label="Omborda yo'q" value={num(o.outOfStock)}
            note={`umumiy qoldiq ${num(o.stock)} dona`} />
    </div>
  );
}

/* ── Hisobot jadvali ────────────────────────────────────────────── */
function ReportTable({ data, loading, onSort, onOpen }) {
  // Guruhlangan hisobotlarda (kategoriyalar, brendlar) qator — mahsulot emas,
  // kesim. Uning `_id` si kategoriya id si, ya'ni mahsulot modalini ocholmaydi.
  const clickable = !data.grouped;
  /** Qatorni ochish funksiyasi — yoki `null`, agar qator mahsulot bo'lmasa. */
  const open = (row) => (clickable && row._id ? () => onOpen(row._id) : null);
  const onRowKey = (row) => (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const go = open(row);
    if (!go) return;
    e.preventDefault();      // Probel sahifani pastga surib yubormasin
    go();
  };

  if (!data.rows.length) {
    return (
      <EmptyState icon={<Search size={26} />} title="Bu shartlarga mos mahsulot yo'q">
        Filtrlarni yumshatib ko'ring yoki boshqa hisobotni tanlang.
      </EmptyState>
    );
  }
  return (
    <div className={`table-wrap ${loading ? 'is-loading' : ''}`}>
      <table className="data analytics-table">
        <thead>
          <tr>
            <th className="col-n">#</th>
            {data.columns.map((c) => {
              const active = data.sortKey === c.key;
              return (
                <th key={c.key}
                    className={`${c.type === 'product' || c.type === 'text' ? 'col-product' : 'col-num'} ${c.highlight ? 'hl' : ''}`}
                    onClick={c.sortable ? () => onSort(c.key) : undefined}
                    style={c.sortable ? { cursor: 'pointer', userSelect: 'none' } : undefined}
                    title={c.hint || (c.sortable ? 'Saralash uchun bosing' : undefined)}>
                  {c.label}
                  {active && (data.sortDir === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {/* Qator bosiladigan: sichqoncha bilan ham, Enter/Probel bilan ham ochiladi */}
          {data.rows.map((row, i) => (
            <tr key={row._id || i}
                className={clickable ? 'is-clickable' : ''}
                onClick={open(row) || undefined}
                tabIndex={open(row) ? 0 : undefined}
                onKeyDown={onRowKey(row)}
                title={clickable ? "To'liq ma'lumot uchun bosing" : undefined}>
              <td className="col-n mut">{(data.page - 1) * data.pageSize + i + 1}</td>
              {data.columns.map((c) => <Cell key={c.key} col={c} row={row} />)}
            </tr>
          ))}
        </tbody>

        {/* Jamlanma — JORIY SAHIFA emas, butun hisobot bo'yicha */}
        {data.summary && (
          <tfoot>
            <tr className="sum-row">
              <td className="col-n" />
              {data.columns.map((c, i) => {
                if (i === 0) return <td key={c.key}>Jami: {num(data.summary.count)} ta</td>;
                const v = data.summary[c.key];
                if (v == null) return <td key={c.key} className="col-num mut">—</td>;
                return (
                  <td key={c.key} className={`col-num ${c.highlight ? 'hl' : ''}`}>
                    {c.type === 'sum' ? sum(v) : c.type === 'pct' ? `${v}%` : num(v)}
                  </td>
                );
              })}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

function Cell({ col, row }) {
  const v = row[col.key];
  const cls = col.highlight ? 'hl' : '';

  if (col.type === 'product') {
    return (
      <td className={`col-product ${cls}`}>
        <div className="cell-product">
          {row.image ? <img src={row.image} alt="" loading="lazy"
                            onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                     : <span className="cell-ph"><Package size={14} /></span>}
          <div className="cell-product-txt">
            <span className="cell-title" title={v}>{v || '(nomsiz)'}</span>
            {(row.sku || row.brand) && (
              <span className="cell-sub">{[row.brand, row.sku].filter(Boolean).join(' · ')}</span>
            )}
          </div>
        </div>
      </td>
    );
  }
  if (col.type === 'sum')  return <td className={`col-num ${cls}`}>{v ? sum(v) : <span className="mut">—</span>}</td>;
  if (col.type === 'pct') {
    // Konversiya: past qiymat muammo belgisi, shuning uchun rang bilan ajratiladi
    if (v == null) return <td className={`col-num mut ${cls}`}>—</td>;
    const tone = v >= 5 ? 'ok' : v >= 1 ? '' : 'bad';
    return <td className={`col-num ${cls}`}><span className={`cr ${tone}`}>{v}%</span></td>;
  }
  if (col.type === 'num')  return <td className={`col-num ${cls}`}>{v ? num(v) : <span className="zero">0</span>}</td>;
  if (col.type === 'rating') {
    return <td className={`col-num ${cls}`}>{v ? <span className="product-rate"><Star size={10} fill="currentColor" />{v}</span> : <span className="mut">—</span>}</td>;
  }
  return <td className={cls}>{v || <span className="mut">—</span>}</td>;
}

/* ── Sahifalash ─────────────────────────────────────────────────── */
function Pager({ page, pages, onGo }) {
  if (pages <= 1) return null;

  // Ko'rinadigan raqamlar: joriy sahifa atrofidagi oyna + chekkalar
  const win = [];
  const from = Math.max(1, Math.min(page - 2, pages - 4));
  const to = Math.min(pages, Math.max(page + 2, 5));
  for (let i = from; i <= to; i++) win.push(i);

  return (
    <nav className="pager" aria-label="Sahifalash">
      <Button variant="default" size="sm" disabled={page <= 1} onClick={() => onGo(page - 1)}
              icon={<ChevronLeft size={14} />}>Oldingi</Button>

      {from > 1 && (<>
        <button className="pg" onClick={() => onGo(1)}>1</button>
        {from > 2 && <span className="pg-gap">…</span>}
      </>)}

      {win.map((p) => (
        <button key={p} className={`pg ${p === page ? 'on' : ''}`} onClick={() => onGo(p)}>{p}</button>
      ))}

      {to < pages && (<>
        {to < pages - 1 && <span className="pg-gap">…</span>}
        <button className="pg" onClick={() => onGo(pages)}>{pages}</button>
      </>)}

      <Button variant="default" size="sm" disabled={page >= pages} onClick={() => onGo(page + 1)}>
        Keyingi <ChevronRight size={14} />
      </Button>
    </nav>
  );
}

/* ── Baza tuzilishi (yopiladigan panel) ─────────────────────────── */
//
// Panel ikki savolga javob beradi: bazada NIMA bor va yuqoridagi raqamlar
// QAYERDAN olingan. Ikkinchisi muhim — "sotilgan 130 ta" degan son qanday
// hisoblanganini ko'rmasdan unga ishonib bo'lmaydi.
function SchemaPanel({ schema }) {
  const [open, setOpen] = useState(false);
  const used = (schema.collections || []).filter((c) => c.used);

  return (
    <div className={`schema-panel ${open ? 'open' : ''}`}>
      <button className="schema-head" onClick={() => setOpen((v) => !v)}>
        <Database size={15} />
        <span className="grow">
          Baza tuzilishi — <b>{schema.db}</b> · {schema.collections?.length || 0} ta kolleksiya ·
          {' '}{num(schema.totalDocs)} ta hujjat
          <span className="mut"> · analitika {used.length} tasidan o‘qiydi</span>
        </span>
        <ChevronDown size={15} className="chev" />
      </button>

      {open && (
        <div className="schema-body">
          <div className="schema-col">
            <div className="field-label">Kolleksiyalar</div>
            <table className="data compact">
              <thead><tr><th>Nomi</th><th className="col-num">Hujjat</th><th className="col-num">Indeks</th></tr></thead>
              <tbody>
                {(schema.collections || []).map((c) => (
                  <tr key={c.name} className={c.used ? 'is-active' : ''}>
                    <td>{c.name}{c.used && <Badge tone="p">analitika</Badge>}</td>
                    <td className="col-num">{c.count != null ? num(c.count) : '—'}</td>
                    <td className="col-num mut">{c.indexes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="schema-col">
            <div className="field-label">Ko‘rsatkichlar qayerdan olinadi</div>
            <table className="data compact">
              <thead><tr><th>Ko‘rsatkich</th><th>Manba</th><th>Qanday hisoblanadi</th></tr></thead>
              <tbody>
                {(schema.sources || []).map((s) => (
                  <tr key={s.metric}>
                    <td><b>{s.metric}</b></td>
                    <td><code>{s.from}</code></td>
                    <td className="mut">{s.how}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mut" style={{ fontSize: 12, marginTop: 8 }}>
              Bazaga faqat o‘qish uchun ulanamiz — drayverning barcha yozuv
              metodlari kod darajasida bloklangan.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Ulanish xatosi ─────────────────────────────────────────────── */
function ConnectionError({ error, onRetry, inline }) {
  const tunnel = /tunnel|ECONNREFUSED|ulanib bo'lmadi|Server selection/i.test(error);
  const body = (
    <>
      <p className="mut" style={{ marginBottom: 12 }}>{error}</p>
      {tunnel && (
        <div className="tunnel-hint">
          <div className="field-label">Do'kon bazasi boshqa serverda — SSH tunnel ochilishi kerak:</div>
          <code>ssh -f -N -L 27090:127.0.0.1:27090 &lt;user&gt;@&lt;server-ip&gt;</code>
        </div>
      )}
      <Button variant="primary" onClick={onRetry} icon={<RefreshCw size={14} />}
              style={{ marginTop: 14 }}>Qaytadan urinish</Button>
    </>
  );

  if (inline) return <Notice tone="bad" icon={<AlertTriangle size={16} />}><div>{body}</div></Notice>;
  return <EmptyState icon={<Database size={26} />} title="Do'kon bazasiga ulanib bo'lmadi">{body}</EmptyState>;
}

function TableSkeleton() {
  return (
    <div className="table-wrap">
      <table className="data analytics-table">
        <tbody>
          {Array.from({ length: 10 }, (_, i) => (
            <tr key={i}><td colSpan={8}><div className="skeleton" style={{ height: 34 }} /></td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
