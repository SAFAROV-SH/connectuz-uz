/* ══════════════════════════════════════════════════════════════
   Katalog — filtr, saralash, "ko'proq".

   Tanlangan kategoriya manzilda turadi (`?cat=iphone`): sahifa
   yangilansa yoki havola ulashilsa o'sha kategoriya ochiladi.
   ══════════════════════════════════════════════════════════════ */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import TopBar from '../components/TopBar.jsx';
import SearchBox from '../components/SearchBox.jsx';
import BottomNav from '../components/BottomNav.jsx';
import ProductCard from '../components/ProductCard.jsx';
import Sheet from '../components/Sheet.jsx';
import { GridSkeleton } from '../components/Skeleton.jsx';

const PER_PAGE = 24;

const SORTS = [
  { key: 'newest',     label: 'Avval yangilari',        short: 'Avval yangilari' },
  { key: 'price_asc',  label: 'Narx: arzondan qimmatga', short: 'Narx ↑' },
  { key: 'price_desc', label: 'Narx: qimmatdan arzonga', short: 'Narx ↓' },
  { key: 'name',       label: 'Nomi bo\'yicha',          short: 'Nomi' },
];

export default function Catalog() {
  const [params, setParams] = useSearchParams();
  const cat = params.get('cat') || 'all';

  const [cats, setCats]       = useState([]);
  const [items, setItems]     = useState(null);
  const [total, setTotal]     = useState(0);
  const [loading, setLoading] = useState(false);

  const [sort, setSort] = useState('newest');
  // Qo'llangan filtr (ro'yxatga ta'sir qiladi)
  const [filter, setFilter] = useState({ cond: '', verified: false, minP: '', maxP: '' });

  const [filterOpen, setFilterOpen] = useState(false);
  const [sortOpen, setSortOpen]     = useState(false);
  const [conditions, setConditions] = useState([]);
  // Oyna ichidagi vaqtinchalik holat — "Qo'llash" bosilguncha tegmaydi
  const [draft, setDraft] = useState(filter);

  // Ketma-ket so'rovlar aralashib ketmasin: faqat oxirgisi qabul qilinadi
  const reqId = useRef(0);

  useEffect(() => {
    api.categories().then((d) => {
      if (d?.success) setCats(d.data.filter((c) => c.count > 0));
    });
  }, []);

  const load = useCallback(async (reset, opts = {}) => {
    const f = { sort, ...filter, ...opts };
    const offset = reset ? 0 : (items?.length ?? 0);

    const my = ++reqId.current;
    setLoading(true);
    if (reset) setItems(null);

    const d = await api.products({
      category: opts.cat ?? cat,
      sort: f.sort,
      condition: f.cond,
      verified: f.verified,
      min_price: f.minP,
      max_price: f.maxP,
      limit: PER_PAGE,
      offset,
    });

    if (my !== reqId.current) return;   // eskirgan javob

    setTotal(d?.total ?? 0);
    setItems((prev) => (reset ? (d?.data ?? []) : [...(prev ?? []), ...(d?.data ?? [])]));
    setLoading(false);
  }, [cat, sort, filter, items]);

  // Kategoriya, saralash yoki filtr o'zgarsa ro'yxat boshidan yuklanadi
  useEffect(() => {
    load(true);
    // `load` har chizishda yangilanadi — bu yerda faqat shu uchtasi muhim
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cat, sort, filter]);

  function pickCat(slug) {
    // Kategoriya almashsa filtr ham tozalanadi: A+ holati bir
    // kategoriyada bor, boshqasida yo'q bo'lishi mumkin
    setFilter({ cond: '', verified: false, minP: '', maxP: '' });
    setParams(slug === 'all' ? {} : { cat: slug }, { replace: true });
  }

  async function openFilter() {
    setDraft(filter);
    setFilterOpen(true);
    const d = await api.conditions(cat);
    setConditions(d?.success ? d.data : []);
  }

  const hasFilter = Boolean(filter.cond || filter.verified || filter.minP || filter.maxP);
  const shown = items?.length ?? 0;
  const left  = total - shown;

  return (
    <div className="page">
      <TopBar />
      <SearchBox />

      {/* KATEGORIYALAR */}
      <section className="cat-sec">
        <div className="cat-sec-hdr">
          <h2 className="cat-sec-title">Kategoriyalar</h2>
        </div>
        <div className="cat-scroll">
          <div className={`cat-item${cat === 'all' ? ' active' : ''}`} onClick={() => pickCat('all')}>
            <div className="cat-img-wrap"><i className="fa-solid fa-table-cells-large" style={{ color: '#1e3a8a' }} /></div>
            <span className="cat-name">Barchasi</span>
            <div className="cat-dot" />
          </div>
          {cats.map((c) => (
            <div key={c.slug} className={`cat-item${cat === c.slug ? ' active' : ''}`}
              onClick={() => pickCat(c.slug)}>
              <div className="cat-img-wrap">
                <i className={`fa-solid ${c.icon || 'fa-tag'}`} style={{ color: c.color || '#2563eb' }} />
              </div>
              <span className="cat-name">{c.name} ({c.count})</span>
              <div className="cat-dot" />
            </div>
          ))}
        </div>
      </section>

      {/* FILTR PANELI */}
      <div className="filter-bar">
        <button className={`fbtn${hasFilter ? ' has-filter' : ''}`} onClick={openFilter}>
          <i className="fa-solid fa-sliders" /> Filtrlar
        </button>
        <button className="sort-btn" onClick={() => setSortOpen(true)}>
          <span>{SORTS.find((s) => s.key === sort)?.short}</span>
          <i className="fa-solid fa-chevron-down" />
        </button>
      </div>

      <div className="result-info"><b>{total}</b> ta mahsulot topildi</div>

      {items === null ? <GridSkeleton count={6} /> : (
        <div className="products-grid padded">
          {items.length ? items.map((p) => <ProductCard key={p.id} product={p} />) : (
            <div className="empty-state">
              <i className="fa-solid fa-box-open" />
              <p>Mahsulot topilmadi</p>
            </div>
          )}
        </div>
      )}

      {left > 0 && (
        <div className="load-more-wrap">
          <button className="load-more-btn" disabled={loading} onClick={() => load(false)}>
            <i className={`fa-solid ${loading ? 'fa-spinner fa-spin' : 'fa-circle-down'}`} />
            {loading ? ' Yuklanmoqda...' : ` Ko'proq (${left} ta qoldi)`}
          </button>
        </div>
      )}

      {/* FILTR OYNASI */}
      <Sheet open={filterOpen} onClose={() => setFilterOpen(false)}
        title="Filtrlar" icon="fa-solid fa-sliders"
        actions={(
          <>
            <button className="reset-btn" onClick={() => {
              setFilter({ cond: '', verified: false, minP: '', maxP: '' });
              setFilterOpen(false);
            }}>
              <i className="fa-solid fa-rotate-left" /> Tozalash
            </button>
            <button className="apply-btn" onClick={() => { setFilter(draft); setFilterOpen(false); }}>
              <i className="fa-solid fa-check" /> Qo'llash
            </button>
          </>
        )}>
        <div className="sheet-body">
          <p className="ssec-title">Holat</p>
          <div className="brand-chips">
            {conditions.length ? conditions.map((c) => (
              <button key={c} className={`brand-chip${draft.cond === c ? ' active' : ''}`}
                onClick={() => setDraft((d) => ({ ...d, cond: d.cond === c ? '' : c }))}>{c}</button>
            )) : <span style={{ color: 'var(--muted)', fontSize: 13 }}>Mavjud emas</span>}
          </div>

          <p className="ssec-title">Kafolat</p>
          <div className="brand-chips">
            <button className={`brand-chip${draft.verified ? ' active' : ''}`}
              onClick={() => setDraft((d) => ({ ...d, verified: !d.verified }))}>
              <i className="fa-solid fa-circle-check" /> Connect Verified
            </button>
          </div>

          <p className="ssec-title">Narx oralig'i</p>
          <div className="price-row">
            <input type="number" className="price-input" placeholder="Dan"
              value={draft.minP} onChange={(e) => setDraft((d) => ({ ...d, minP: e.target.value }))} />
            <span className="price-sep">—</span>
            <input type="number" className="price-input" placeholder="Gacha"
              value={draft.maxP} onChange={(e) => setDraft((d) => ({ ...d, maxP: e.target.value }))} />
          </div>
        </div>
      </Sheet>

      {/* SARALASH OYNASI */}
      <Sheet open={sortOpen} onClose={() => setSortOpen(false)}
        title="Saralash" icon="fa-solid fa-arrow-up-wide-short">
        <div className="sheet-body" style={{ paddingTop: 8 }}>
          {SORTS.map((s) => (
            <div key={s.key} className={`sort-opt${sort === s.key ? ' active' : ''}`}
              onClick={() => { setSort(s.key); setSortOpen(false); }}>
              <span>{s.label}</span>
              <div className="sort-check" />
            </div>
          ))}
        </div>
      </Sheet>

      <BottomNav />
    </div>
  );
}
