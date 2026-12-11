import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search, X, Zap, RefreshCw, FileDown, Bot, Eye, EyeOff, PackageOpen, Info,
  CheckCircle2, XCircle, TrendingDown, TrendingUp, Scale, Percent, Flame,
  ShoppingCart, Star, ExternalLink, SearchX, AlertTriangle, ChevronDown,
} from 'lucide-react';
import { Button, Select, Badge, Stat, EmptyState, Notice, Spinner } from '../components/ui/index.jsx';
import { useSearchStream } from '../hooks/useSearchStream.js';
import { exportUrl } from '../lib/api.js';
import { sum, num, MARKETS } from '../lib/format.js';

const ALL_SOURCES = ['uzum', 'yandex', 'asaxiy'];

const SORTERS = {
  'price-asc':  (a, b) => a.price - b.price,
  'price-desc': (a, b) => b.price - a.price,
  'disc-desc':  (a, b) => (b.discount ?? -1) - (a.discount ?? -1),
  // Sotuv sonini faqat Uzum beradi — ma'lumoti yo'qlar oxiriga tushadi
  'sold-desc':  (a, b) => (b.sold ?? -1) - (a.sold ?? -1) || a.price - b.price,
  'source':     (a, b) => a.source.localeCompare(b.source) || a.price - b.price,
};

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const stream = useSearchStream();

  const [query, setQuery] = useState(params.get('q') || '');
  const [sources, setSources] = useState(ALL_SOURCES);
  const [ai, setAi] = useState(true);
  const [limit, setLimit] = useState('24');
  const [sort, setSort] = useState('price-asc');
  const [showDropped, setShowDropped] = useState(false);

  const run = useCallback((q, fresh = false) => {
    const text = q.trim();
    if (!text) return;
    setShowDropped(false);
    setParams(text ? { q: text } : {}, { replace: true });
    stream.start(text, { sources, limit, fresh, ai });
  }, [sources, limit, ai, stream, setParams]);

  // Manzilda `?q=` bo'lsa ochilishda avtomatik qidiramiz (havolani ulashish uchun)
  useEffect(() => {
    const initial = params.get('q');
    if (initial) stream.start(initial, { sources, limit, fresh: false, ai });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleSource = (id) =>
    setSources((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const visible = useMemo(() => {
    const active = new Set(sources);
    return stream.products
      .filter((p) => active.has(p.source) && (!ai || showDropped || !stream.dropped.has(p.uid)))
      .sort(SORTERS[sort]);
  }, [stream.products, stream.dropped, sources, ai, showDropped, sort]);

  const running = stream.status === 'running';
  const hasResults = stream.products.length > 0;

  return (
    <div>
      {/* ── Qidiruv paneli ── */}
      <div className="search-panel">
        <form className="search-main" onSubmit={(e) => { e.preventDefault(); run(query); }}>
          <div className="search-input">
            <Search size={17} className="mut" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} type="search"
                   placeholder="Mahsulot nomini yozing — masalan: iphone 15, muzlatgich, konditsioner"
                   autoComplete="off" />
            {query && (
              <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Tozalash">
                <X size={14} />
              </button>
            )}
          </div>
          <Button type="submit" variant="primary" size="lg" disabled={running || !query.trim()}
                  icon={running ? <Spinner className="on-dark" /> : <Zap size={16} />}>
            {running ? 'Qidirilmoqda…' : 'Qidirish'}
          </Button>
        </form>

        <div className="search-bar">
          {ALL_SOURCES.map((id) => (
            <button key={id} data-m={id} className={`toggle ${sources.includes(id) ? 'on' : ''}`}
                    onClick={() => toggleSource(id)} type="button">
              <i className="led" />{MARKETS[id].name}
            </button>
          ))}
          <button data-m="ai" className={`toggle ${ai ? 'on' : ''}`} onClick={() => setAi((v) => !v)} type="button"
                  title="AI kelgan natijalarni tekshirib, so'rovga aloqasi yo'qlarini olib tashlaydi">
            <Bot size={14} /> AI filtr
          </button>

          <span className="grow" />

          <Select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Saralash">
            <option value="price-asc">Narx: arzondan qimmatga</option>
            <option value="price-desc">Narx: qimmatdan arzonga</option>
            <option value="disc-desc">Chegirma bo'yicha</option>
            <option value="sold-desc">Ko'p sotilgani (Uzum)</option>
            <option value="source">Marketplace bo'yicha</option>
          </Select>
          <Select value={limit} onChange={(e) => setLimit(e.target.value)} aria-label="Har manbadan nechta">
            <option value="12">12 tadan</option>
            <option value="24">24 tadan</option>
            <option value="40">40 tadan</option>
          </Select>
          <Button variant="default" onClick={() => run(query, true)} disabled={running || !query.trim()}
                  icon={<RefreshCw size={14} />} title="Keshni chetlab o'tib, yangi narxlarni olish">
            Yangilash
          </Button>
          <a className={`btn btn-default ${!hasResults ? 'btn-off' : ''}`}
             href={hasResults ? exportUrl({ format: 'csv', q: stream.query, sources: sources.join(','), limit, ai: ai ? undefined : 0 }) : undefined}
             aria-disabled={!hasResults}
             style={!hasResults ? { opacity: .5, pointerEvents: 'none' } : undefined}>
            <FileDown size={14} /> CSV
          </a>
        </div>

      </div>

      {/* ── Manba holati ── */}
      {stream.status !== 'idle' && <SourceStrip sources={stream.sources} />}

      {/* ── AI filtri xabari ── */}
      {ai && <FilterPanel stream={stream} showDropped={showDropped} onToggle={() => setShowDropped((v) => !v)} />}

      {/* ── Analitika ── */}
      {stream.analytics && <Analytics a={stream.analytics} />}

      {/* ── Natijalar ── */}
      {visible.length > 0 ? (
        <div className="product-grid">
          {visible.map((p) => (
            <Product key={p.uid} p={p} reason={stream.dropped.get(p.uid)} />
          ))}
        </div>
      ) : (
        <ResultPlaceholder stream={stream} ai={ai} />
      )}
    </div>
  );
}

/* ── Manba holati kartalari ─────────────────────────────────────── */
function SourceStrip({ sources }) {
  return (
    <div className="source-strip">
      {Object.entries(sources).map(([id, s]) => {
        const m = MARKETS[id];
        const busy = s.pending;
        return (
          <div className={`source-card ${s.ok === false ? 'failed' : ''}`} key={id}>
            <span className="bar" style={{ background: m.color }} />
            {busy ? <Spinner /> : s.ok === false
              ? <XCircle size={16} style={{ color: 'var(--bad)' }} />
              : <CheckCircle2 size={16} style={{ color: 'var(--ok)' }} />}
            <span className="grow" style={{ minWidth: 0 }}>
              <span className="source-name" style={{ color: m.color }}>{m.name}</span>
              <span className="source-meta" title={s.error || ''}>
                {s.pending === 'search' ? 'qidirilmoqda…'
                  : s.ok === false ? (s.error || 'xatolik')
                  : `${s.count} ta · ${(s.ms / 1000).toFixed(1)}s${s.cached ? ' · keshdan' : ''}` +
                    (s.pending === 'sold' ? ' · sotuv soni…' : '')}
              </span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

/* ── AI qarori: nima qidirilgani va nima uchun nimalar olindi ──── */

// Modeldan keladigan qat'iy sabab kodlari -> foydalanuvchi tili
const REASON_TEXT = {
  aksessuar: 'aksessuar yoki ehtiyot qism',
  boshqa: 'boshqa toifa mahsuloti',
  model: "so'ralgan model emas",
};
const REASON_SHORT = {
  aksessuar: 'aksessuar',
  boshqa: 'boshqa toifa',
  model: 'boshqa model',
};

function FilterPanel({ stream, showDropped, onToggle }) {
  const { status, filter, products } = stream;

  // Natijalar bor, AI javobi hali yo'q — tekshiruv fon rejimida ketyapti
  if (!filter && status === 'running' && products.length > 0) {
    return (
      <div className="ai-panel waiting">
        <Spinner />
        <div className="grow">AI natijalarni «{stream.query}» so'roviga solishtirmoqda…</div>
      </div>
    );
  }
  if (!filter) return null;

  // AI ishlamasa foydalanuvchini bezovta qilmaymiz: natijalar filtrsiz,
  // to'liq ko'rsatiladi. Sabab konsolda va /api/health da qoladi.
  if (!filter.ok) {
    if (filter.error) console.warn('[ai-filter]', filter.error);
    return null;
  }

  const p = filter.profile;
  const breakdown = Object.entries(filter.reasons || {})
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]);

  return (
    <div className={`ai-panel ${filter.removed ? '' : 'clean'}`}>
      <span className={`tile ${filter.removed ? 'tile-p' : 'tile-ok'}`}>
        {filter.removed ? <Bot size={17} /> : <CheckCircle2 size={17} />}
      </span>

      <div className="grow ai-body">
        {/* 1-bosqich: AI so'rovni nima deb tushundi */}
        {p && (
          <div className="ai-understood">
            <span className="ai-label">AI so'rovni shunday tushundi</span>
            <div className="ai-item">
              <b>{p.item}</b>
              {p.category && <span className="mut"> · {p.category}</span>}
              <span className="badge badge-mut ai-scope">
                {p.scope === 'model' ? 'aniq model' : 'umumiy toifa'}
              </span>
            </div>
            {p.definition && <div className="ai-def">{p.definition}</div>}
          </div>
        )}

        {/* 2-bosqich: har bir nom shu ta'rifga solishtirildi */}
        <div className="ai-verdict">
          {filter.removed ? (
            <>
              <b>{filter.removed} ta</b> natija shu mahsulot emas deb topildi
              <span className="mut"> — {filter.kept}/{filter.total} qoldi</span>
              {breakdown.length > 0 && (
                <span className="ai-reasons">
                  {breakdown.map(([r, n]) => (
                    <span className="badge badge-mut" key={r}>{n} × {REASON_TEXT[r] || r}</span>
                  ))}
                </span>
              )}
              {filter.examples?.length > 0 && (
                <div className="ai-examples">
                  {filter.examples.map((t) => `«${t.slice(0, 44)}»`).join(', ')}
                </div>
              )}
            </>
          ) : (
            <>{filter.total} ta natijaning hammasi shu mahsulotga mos keldi.</>
          )}
        </div>
      </div>

      {filter.removed > 0 && (
        <Button variant="default" size="sm" onClick={onToggle}
                icon={showDropped ? <EyeOff size={13} /> : <Eye size={13} />}>
          {showDropped ? 'Yashirish' : "Ko'rsatish"}
        </Button>
      )}
    </div>
  );
}

/* ── Analitika ──────────────────────────────────────────────────── */
function Analytics({ a }) {
  const rows = Object.entries(a.bySource);
  return (
    <>
      <div className="stat-grid">
        <Stat accent icon={<TrendingDown size={12} />} label="Eng arzon taklif"
              value={sum(a.cheapest.price)} note={MARKETS[a.cheapest.source].name} />
        <Stat icon={<Scale size={12} />} label="O'rtacha narx"
              value={sum(a.overall.avg)} note={`mediana ${sum(a.overall.median)}`} />
        <Stat icon={<TrendingUp size={12} />} label="Eng qimmat"
              value={sum(a.priciest.price)} note={MARKETS[a.priciest.source].name} />
        <Stat icon={<Scale size={12} />} label="Narx farqi"
              value={sum(a.spread)} note={`${a.spreadPct}% tarqoqlik`} />
        <Stat icon={<Percent size={12} />} label="Chegirmadagi"
              value={`${a.overall.discounted} / ${a.overall.count}`}
              note={a.overall.avgDiscount != null ? `o'rtacha −${a.overall.avgDiscount}%` : 'chegirma yo‘q'} />
        {a.bestDeal && (
          <Stat icon={<Flame size={12} />} label="Eng katta chegirma"
                value={`−${a.bestDeal.discount}%`}
                note={`${MARKETS[a.bestDeal.source].name} · ${sum(a.bestDeal.price)}`} />
        )}
        {a.bestSeller && (
          <Stat icon={<ShoppingCart size={12} />} label="Eng ko'p sotilgan"
                value={`${a.bestSeller.sold} ta / hafta`}
                note={`${MARKETS[a.bestSeller.source].name} · ${sum(a.bestSeller.price)}`} />
        )}
      </div>

      {rows.length > 1 && (
        <div className="table-wrap" style={{ marginBottom: 'var(--s5)' }}>
          <table className="data">
            <thead>
              <tr>
                <th>Marketplace</th><th>Mahsulot</th><th>Eng arzon</th><th>Mediana</th>
                <th>O'rtacha</th><th>Eng qimmat</th><th>Chegirmada</th>
                <th title="Bu hafta sotib olganlar soni">Haftalik sotuv</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([id, v]) => (
                <tr key={id}>
                  <td>
                    <span className="cell-market">
                      <i className="swatch" style={{ background: MARKETS[id].color }} />
                      {MARKETS[id].name}
                    </span>
                  </td>
                  <td>{v.count}</td>
                  <td>{sum(v.min)}</td>
                  <td>{sum(v.median)}</td>
                  <td>{sum(v.avg)}</td>
                  <td>{sum(v.max)}</td>
                  <td>
                    {v.discounted}
                    {v.avgDiscount != null && <span style={{ color: 'var(--bad)' }}> (−{v.avgDiscount}%)</span>}
                  </td>
                  <td>
                    {/* `—` ataylab: nol emas, "bu marketplace oshkor qilmaydi" degani */}
                    {v.soldTotal != null
                      ? <>{num(v.soldTotal)} ta <span className="mut">({v.soldKnown}/{v.count})</span></>
                      : <span className="mut" title="Bu marketplace sotuv sonini oshkor qilmaydi">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/* ── Mahsulot kartasi ───────────────────────────────────────────── */
function Product({ p, reason }) {
  const m = MARKETS[p.source];
  const dropped = reason != null;
  // Asaxiy CDN'i ba'zi rasmlarni faqat `.webp` shaklida saqlaydi va `src`
  // dagi `.jpg` 404 beradi — shuning uchun zaxira manzil sinaladi.
  const [src, setSrc] = useState(p.image);
  const onError = () => setSrc(p.imageFallback && src !== p.imageFallback ? p.imageFallback : null);

  return (
    <article className={`product ${dropped ? 'muted' : ''}`}
             title={dropped ? `AI: ${REASON_TEXT[reason] || reason}` : undefined}>
      <div className="product-thumb">
        <div className="product-tags">
          <span className="tag-market" style={{ background: m.color }}>{m.short}</span>
          {dropped ? <span className="tag-skip">{REASON_SHORT[reason] || 'mos emas'}</span>
            : p.discount != null ? <span className="tag-off">−{p.discount}%</span> : null}
        </div>
        {src ? <img src={src} alt={p.title} loading="lazy" onError={onError} />
             : <PackageOpen size={30} className="ph" />}
      </div>

      <div className="product-body">
        <div className="product-name-wrap">
          <a className="product-name" href={p.url || '#'} target="_blank" rel="noopener noreferrer">{p.title}</a>
        </div>

        <div className="product-price">
          <span className="price-now">{sum(p.price)}</span>
          {p.oldPrice && <span className="price-old">{sum(p.oldPrice)}</span>}
        </div>

        {p.sold > 0 && (
          <span className="product-sold" title="Uzum ma'lumoti: shu hafta ichida sotib olganlar soni">
            <ShoppingCart size={12} /> Bu haftada <b>{p.sold} ta</b>
          </span>
        )}

        <div className="product-foot">
          <span className="row gap-2">
            {p.rating && <span className="product-rate"><Star size={11} fill="currentColor" />{p.rating}</span>}
            {p.reviews && <span>{p.reviews} sharh</span>}
          </span>
          {p.url && (
            <a className="product-open" href={p.url} target="_blank" rel="noopener noreferrer">
              Ochish <ExternalLink size={11} />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

/* ── Natija o'rnidagi holatlar ──────────────────────────────────── */
function ResultPlaceholder({ stream, ai }) {
  const { status, products, dropped } = stream;

  if (status === 'idle') {
    return (
      <EmptyState icon={<Search size={26} />} title="Mahsulot nomini kiriting">
        Tizim uchala marketplace'dan narxlarni bir vaqtda olib, taqqoslab beradi.
        Natijalar har bir manba tayyor bo'lishi bilan ekranga chiqadi.
      </EmptyState>
    );
  }
  if (status === 'running' && !products.length) {
    return (
      <div className="product-grid">
        {Array.from({ length: 8 }, (_, i) => (
          <div className="product" key={i}>
            <div className="skeleton" style={{ aspectRatio: 1, borderRadius: 0 }} />
            <div className="product-body">
              <div className="skeleton" style={{ height: 12, width: '90%' }} />
              <div className="skeleton" style={{ height: 12, width: '65%' }} />
              <div className="skeleton" style={{ height: 17, width: '55%', marginTop: 4 }} />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (status === 'error') {
    return (
      <EmptyState icon={<AlertTriangle size={26} />} title="Ulanishda xatolik">
        {stream.error || 'Qaytadan urinib ko‘ring.'}
      </EmptyState>
    );
  }
  // Natija bor edi, lekin AI hammasini olib tashladi
  if (ai && products.length > 0 && dropped.size >= products.length) {
    return (
      <EmptyState icon={<Bot size={26} />} title="Mos mahsulot topilmadi">
        Marketplace'lar {products.length} ta natija berdi, lekin AI ularning hech biri
        so'rovingizga tegishli emas deb topdi. Filtrni o'chirib xom natijalarni ko'rishingiz mumkin.
      </EmptyState>
    );
  }
  return (
    <EmptyState icon={<SearchX size={26} />} title="Hech narsa topilmadi">
      Boshqa so'z bilan urinib ko'ring yoki manbalarni tekshiring.
    </EmptyState>
  );
}
