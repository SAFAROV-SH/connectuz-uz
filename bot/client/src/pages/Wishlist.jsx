/**
 * Sevimlilar.
 *
 * Ro'yxat SERVERDA saqlanadi (`bot_wishlist`), sessiyaga bog'langan —
 * telefonni almashtirsa ham qoladi. Yurakni bosish kartochkani
 * shu yerda darhol olib tashlaydi.
 */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import TopBar from '../components/TopBar.jsx';
import BottomNav from '../components/BottomNav.jsx';
import ProductCard from '../components/ProductCard.jsx';
import { GridSkeleton } from '../components/Skeleton.jsx';

export default function Wishlist() {
  const [items, setItems] = useState(null);

  useEffect(() => {
    api.wishlist().then((d) => setItems(d?.success ? d.data : []));
  }, []);

  return (
    <div className="page">
      <TopBar title="Sevimlilar" back="/profil"
        right={<span className="count-tag">{items?.length ?? 0} ta</span>} />

      {items === null && <GridSkeleton count={4} className="products-grid tight" />}

      {items?.length === 0 && (
        <div className="empty-state tall">
          <i className="fa-regular fa-heart" />
          <h3>Sevimlilar bo'sh</h3>
          <p className="sub">Yoqtirgan mahsulotlaringizni<br />shu yerda saqlang</p>
          <Link className="shop-link" to="/katalog">Xarid qilish</Link>
        </div>
      )}

      {items?.length > 0 && (
        <div className="products-grid tight">
          {items.map((p) => (
            <ProductCard key={p.id} product={p}
              onWishRemoved={(id) => setItems((prev) => prev.filter((x) => String(x.id) !== String(id)))} />
          ))}
        </div>
      )}

      <BottomNav active="/profil" />
    </div>
  );
}
