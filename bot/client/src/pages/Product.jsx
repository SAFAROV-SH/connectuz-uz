/* ══════════════════════════════════════════════════════════════
   Bitta mahsulot sahifasi.

   Ma'lumot admin panelining bazasidan to'g'ridan-to'g'ri keladi,
   xususiyatlar ro'yxati kategoriyaga qarab tuziladi — panelda
   qaysi maydon to'ldirilgan bo'lsa, mijoz aynan shuni ko'radi.

   Mahsulot sotilgan bo'lsa quruq 404 emas, sababi va o'xshash
   mahsulotlar ko'rsatiladi.
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useShop } from '../lib/shop.jsx';
import TopBar from '../components/TopBar.jsx';
import BottomNav from '../components/BottomNav.jsx';
import ProductCard from '../components/ProductCard.jsx';
import { fmtPrice, images, thumb, onImgError } from '../lib/format.js';

const GONE_IMG = 'https://placehold.co/430x538/e2e8f0/94a3b8?text=Rasm';

export default function Product() {
  const { id } = useParams();
  const nav = useNavigate();
  const { cartCount, setCartCount, isWished, toggleWish, toast } = useShop();

  const [state, setState] = useState({ loading: true });
  const [idx, setIdx]     = useState(0);
  const [inCart, setInCart] = useState(false);
  const [busy, setBusy]   = useState(false);
  const touch = useRef({ x: 0, y: 0 });

  useEffect(() => {
    let alive = true;
    setState({ loading: true });
    setIdx(0);

    (async () => {
      const [d, c] = await Promise.all([api.product(id), api.cart()]);
      if (!alive) return;
      setState({ loading: false, ...d });
      // Savatda turganmi — tugma matni shunga qarab o'zgaradi
      setInCart(Boolean(c?.success && c.data.some((x) => String(x.id) === String(id))));
    })();

    return () => { alive = false; };
  }, [id]);

  if (state.loading) {
    return (
      <div className="page">
        <TopBar title="Mahsulot" />
        <div className="skeleton" style={{ aspectRatio: '4/5', borderRadius: 0 }} />
        <div style={{ padding: 16 }}>
          <div className="skeleton skel-line w50" />
          <div className="skeleton" style={{ height: 22, margin: '10px 0' }} />
          <div className="skeleton skel-line w70" />
        </div>
        <BottomNav />
      </div>
    );
  }

  // Sotilgan yoki band qilingan
  if (!state.success) return <Gone info={state} />;

  const p = state.data;
  const imgs = images(p);

  function galMove(dir) {
    if (imgs.length > 1) setIdx((i) => (i + dir + imgs.length) % imgs.length);
  }

  async function onAdd() {
    if (inCart) { nav('/savatcha'); return; }
    setBusy(true);
    const d = await api.addToCart(p.id);
    setBusy(false);
    if (!d?.success) { toast(d?.message || 'Xatolik'); return; }
    setInCart(true);
    setCartCount(d.cart_count);
    toast("Savatga qo'shildi ✓");
  }

  const wished = isWished(p.id);

  return (
    <div className="page" style={{ paddingBottom: 100 }}>
      <header className="topbar glass">
        <button className="icon-btn outlined" onClick={() => (window.history.length > 1 ? nav(-1) : nav('/katalog'))}>
          <i className="fa-solid fa-chevron-left" />
        </button>
        <div style={{ flex: 1 }} />
        <div className="topbar-right">
          <button className={`icon-btn outlined${wished ? ' wish-active' : ''}`}
            onClick={() => toggleWish(p.id)}>
            <i className={`fa-${wished ? 'solid' : 'regular'} fa-heart`} />
          </button>
          <Link className="icon-btn outlined" to="/savatcha" style={{ position: 'relative' }}>
            <i className="fa-solid fa-cart-shopping" />
            {cartCount > 0 && <span className="badge">{cartCount}</span>}
          </Link>
        </div>
      </header>

      {/* GALEREYA */}
      <div className="gallery-wrap">
        <div className="gallery-main"
          onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
          onTouchEnd={(e) => {
            const dx = e.changedTouches[0].clientX - touch.current.x;
            const dy = e.changedTouches[0].clientY - touch.current.y;
            // Vertikal siljish sahifani aylantirish — unga tegmaymiz
            if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 40) galMove(dx < 0 ? 1 : -1);
          }}>
          <div className="gallery-slider" style={{ transform: `translateX(-${idx * 100}%)` }}>
            {imgs.map((src, i) => (
              <img key={`${src}-${i}`} src={thumb(src, 800)} alt={i === 0 ? p.name : ''}
                decoding="async" loading={i === 0 ? undefined : 'lazy'}
                fetchPriority={i === 0 ? 'high' : undefined}
                onError={(e) => onImgError(e, GONE_IMG)} />
            ))}
          </div>

          {Boolean(p.verified) && (
            <span className="brand-badge" style={{ background: '#16a34a' }}>
              <i className="fa-solid fa-circle-check" /> Connect Verified
            </span>
          )}

          {imgs.length > 1 && (
            <>
              <button className="gal-prev" onClick={() => galMove(-1)}><i className="fa-solid fa-chevron-left" /></button>
              <button className="gal-next" onClick={() => galMove(1)}><i className="fa-solid fa-chevron-right" /></button>
            </>
          )}
        </div>

        {imgs.length > 1 && (
          <>
            <div className="gallery-dots">
              {imgs.map((_, i) => (
                <div key={i} className={`gdot${i === idx ? ' active' : ''}`} onClick={() => setIdx(i)} />
              ))}
            </div>
            <div className="thumbs">
              {imgs.map((src, i) => (
                <img key={`t-${i}`} className={`thumb${i === idx ? ' active' : ''}`}
                  src={thumb(src, 200)} alt="" onClick={() => setIdx(i)}
                  loading="lazy" decoding="async"
                  onError={(e) => onImgError(e, 'https://placehold.co/64x64/e2e8f0/94a3b8?text=?')} />
              ))}
            </div>
          </>
        )}
      </div>

      {/* MAZMUN */}
      <div className="content">
        <div className="brand-row">
          <span className="brand-pill" style={{ background: p.cat_color || '#2563eb' }}>
            {p.emoji} {p.category}
          </span>
          <Link className="cat-link" to={`/katalog?cat=${encodeURIComponent(p.cat_slug)}`}>
            <i className="fa-solid fa-chevron-right fa-xs" />Shu turkumdagilar
          </Link>
        </div>

        <h1 className="product-name">{p.name}</h1>

        <div className="price-wrap">
          <span className="price-main">{p.price_fmt || fmtPrice(p.price, p.currency)}</span>
        </div>

        {p.specs?.length > 0 && (
          <>
            <p className="section-title">Xususiyatlar</p>
            <div className="specs-card">
              {p.specs.map((s) => (
                <div key={s.label} className="spec-row">
                  <span className="spec-label">{s.label}</span>
                  <span className="spec-val">{s.value}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {p.description?.trim() && (
          <>
            <p className="section-title">Tavsif</p>
            <div className="specs-card">
              <div className="spec-row" style={{ alignItems: 'flex-start' }}>
                <span className="spec-val" style={{ lineHeight: 1.9, display: 'block', color: 'var(--text)', whiteSpace: 'pre-line' }}>
                  {p.description}
                </span>
              </div>
            </div>
          </>
        )}

        <div className="note-box note-warranty">
          <div className="note-icon"><i className="fa-solid fa-shield-halved" /></div>
          <div>
            <p className="note-title">12 oy kafolat</p>
            <p className="note-sub">Connect Mobile magazinimiz tomonidan 12 oy rasmiy kafolat beriladi</p>
          </div>
        </div>

        {Boolean(p.verified) && (
          <div className="note-box note-verified">
            <div className="note-icon"><i className="fa-solid fa-circle-check" /></div>
            <div>
              <p className="note-title">Connect Verified</p>
              <p className="note-sub">Qurilma xodimimiz tomonidan shaxsan tekshirilgan</p>
            </div>
          </div>
        )}

        {p.related?.length > 0 && (
          <p className="section-title" style={{ marginTop: 6 }}>O'xshash mahsulotlar</p>
        )}
      </div>

      {p.related?.length > 0 && (
        <>
          <div className="related-scroll">
            {p.related.map((rp) => (
              <div key={rp.id} className="related-card"
                onClick={() => nav(`/product/${encodeURIComponent(rp.id)}`)}>
                <img className="related-img" src={rp.thumb} alt="" loading="lazy" decoding="async"
                  onError={(e) => onImgError(e, 'https://placehold.co/150x150/e2e8f0/94a3b8?text=?')} />
                <div className="related-body">
                  <p className="related-name">{rp.name}</p>
                  <span className="related-price">{rp.price_fmt}</span>
                </div>
              </div>
            ))}
          </div>
          <div style={{ height: 8 }} />
        </>
      )}

      <div className="bottom-bar">
        <button className="add-btn" onClick={onAdd} disabled={busy}>
          {inCart
            ? <><i className="fa-solid fa-check" /> Savatda — o'tish</>
            : <><i className="fa-solid fa-cart-plus" /> Savatga qo'shish</>}
        </button>
      </div>
    </div>
  );
}

/**
 * Mahsulot sotilgan yoki band qilingan — mijoz sababini bilib
 * turishi kerak, "topilmadi" degan quruq 404 dan ko'ra shu tushunarli.
 */
function Gone({ info }) {
  const name  = info.data?.name || 'Mahsulot';
  const state = info.data?.status === 'Band qilingan' ? 'band qilingan' : 'sotilgan';
  const alt   = info.related ?? [];

  return (
    <div className="page">
      <TopBar title="Mahsulot" back="/katalog" />

      <div className="gone-box">
        <i className="fa-solid fa-box-open" />
        <h2>Afsuski, ulgurmadingiz</h2>
        <p><b>{name}</b><br />allaqachon {state}.</p>
        <Link className="btn" to="/katalog"><i className="fa-solid fa-table-cells-large" /> Katalogga o'tish</Link>
      </div>

      {alt.length > 0 && (
        <>
          <p className="sec-title" style={{ padding: '8px 20px 12px' }}>Shunga o'xshashlari</p>
          <div className="products-grid">
            {alt.map((p) => <ProductCard key={p.id} product={p} />)}
          </div>
        </>
      )}

      <BottomNav />
    </div>
  );
}
