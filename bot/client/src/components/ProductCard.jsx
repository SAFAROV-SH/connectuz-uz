/**
 * Mahsulot kartochkasi — ro'yxatlarda ishlatiladigan yagona ko'rinish.
 *
 * PHP davrida bu uch joyda takrorlanardi (`_kartochka.php`,
 * `shop.js:cardHtml`, `_sotilgan.php`) va biri o'zgarsa qolganlari
 * ortda qolardi. Endi bitta komponent.
 *
 * Rasm ustida yorliq YO'Q: "Connect Verified" va holat ("A+")
 * faqat mahsulot sahifasida ko'rinadi — ro'yxatda ular rasmni
 * to'sib, kartochkani shovqinli qilardi.
 *
 * MUHIM: mahsulot id si matn ("IPH-4C897090"), raqam emas.
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useShop } from '../lib/shop.jsx';
import { fmtPrice, thumbs, onImgError, PLACEHOLDER } from '../lib/format.js';

export default function ProductCard({ product: p, onWishRemoved }) {
  const nav = useNavigate();
  const { isWished, toggleWish, addToCart } = useShop();

  const imgs  = thumbs(p);
  const multi = imgs.length > 1;
  const [idx, setIdx]     = useState(0);
  const [added, setAdded] = useState(false);

  const wished = isWished(p.id);

  function slide(e, dir) {
    e.stopPropagation();
    setIdx((i) => (i + dir + imgs.length) % imgs.length);
  }

  async function onAdd(e) {
    e.stopPropagation();
    setAdded(true);
    await addToCart(p.id);
    // Tugma qisqa vaqt "✓" bo'lib turadi — bosilgani sezilsin
    setTimeout(() => setAdded(false), 1600);
  }

  async function onWish(e) {
    e.stopPropagation();
    const d = await toggleWish(p.id);
    // Sevimlilar sahifasida yurakni bosish kartochkani ham olib tashlaydi
    if (d?.success && !d.wishlisted) onWishRemoved?.(p.id);
  }

  return (
    <div className="product-card" onClick={() => nav(`/product/${encodeURIComponent(p.id)}`)}>
      <div className="card-img-wrap">
        <div className="card-img-slider" style={{ transform: `translateX(-${idx * 100}%)` }}>
          {imgs.map((src, i) => (
            <img key={`${src}-${i}`} src={src} alt="" decoding="async"
              loading={i === 0 ? undefined : 'lazy'}
              onError={(e) => onImgError(e, PLACEHOLDER)} />
          ))}
        </div>

        <button className={`card-wish${wished ? ' active' : ''}`} onClick={onWish}
          aria-label="Sevimlilar">
          <i className={`fa-${wished ? 'solid' : 'regular'} fa-heart`} />
        </button>

        {multi && (
          <>
            <div className="card-img-dots">
              {imgs.map((_, i) => (
                <div key={i} className={`cidot${i === idx ? ' active' : ''}`}
                  onClick={(e) => { e.stopPropagation(); setIdx(i); }} />
              ))}
            </div>
            <button className="card-img-prev" onClick={(e) => slide(e, -1)}>
              <i className="fa-solid fa-chevron-left" />
            </button>
            <button className="card-img-next" onClick={(e) => slide(e, 1)}>
              <i className="fa-solid fa-chevron-right" />
            </button>
          </>
        )}
      </div>

      <div className="card-body">
        <p className="card-name">{p.name}</p>
        <div className="card-rating">{p.emoji || ''} <span>{p.category || ''}</span></div>
        <div className="card-price-row">
          <div className="card-prices">
            <span className="price-main">{p.price_fmt || fmtPrice(p.price, p.currency)}</span>
          </div>
          <button className={`add-cart-btn${added ? ' done' : ''}`} onClick={onAdd} aria-label="Savatga">
            <i className={`fa-solid fa-${added ? 'check' : 'cart-plus'}`} />
          </button>
        </div>
      </div>
    </div>
  );
}
