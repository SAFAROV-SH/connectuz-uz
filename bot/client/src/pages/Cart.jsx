/* ══════════════════════════════════════════════════════════════
   Savatcha.

   Har bir mahsulot bitta dona — miqdor tugmalari yo'q. Savatda
   turgan mahsulotni shu orada birov sotib olgan bo'lishi mumkin,
   shuning uchun "sotib bo'lingan" belgisi alohida ko'rsatiladi va
   u jamiga qo'shilmaydi.

   Valyutalar aralash bo'lsa har biri ALOHIDA qatorda: dollar
   bilan so'mni qo'shib bo'lmaydi.
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useShop } from '../lib/shop.jsx';
import TopBar from '../components/TopBar.jsx';
import BottomNav from '../components/BottomNav.jsx';
import { RowSkeleton } from '../components/Skeleton.jsx';
import { fmtPrice, thumbs, onImgError, PLACEHOLDER } from '../lib/format.js';

export default function Cart() {
  const nav = useNavigate();
  const { setCartCount, toast } = useShop();
  const [data, setData] = useState(null);   // null — yuklanmoqda

  async function load() {
    const d = await api.cart();
    setData(d?.success ? d : { data: [], totals: {}, total_text: '' });
    if (d?.success) setCartCount(d.count ?? 0);
  }

  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  async function remove(pid) {
    const d = await api.removeFromCart(pid);
    if (!d?.success) { toast(d?.message || 'Xatolik'); return; }
    toast('Savatdan olib tashlandi');
    load();
  }

  if (data === null) {
    return (
      <div className="page">
        <TopBar />
        <RowSkeleton />
        <BottomNav />
      </div>
    );
  }

  const items = data.data ?? [];
  const live  = items.filter((i) => i.available);
  const totals = data.totals ?? {};

  if (!items.length) {
    return (
      <div className="page">
        <TopBar />
        <div className="empty-page">
          <div className="empty-icon"><i className="fa-solid fa-cart-shopping" /></div>
          <h2 className="empty-title">Savatcha bo'sh</h2>
          <p className="empty-sub">Hali hech narsa qo'shmadingiz.<br />Xarid qilishni boshlang!</p>
          <Link className="shop-btn" to="/katalog"><i className="fa-solid fa-bag-shopping" /> Xarid qilish</Link>
        </div>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className="page">
      {/* Sarlavha qolgan uch bo'lim bilan AYNAN bir xil: savatga
          o'tganda o'ng tomondagi qo'ng'iroqcha joyidan qimirlamasin.
          Mahsulotlar soni pastdagi "Jami" qismida ko'rinadi. */}
      <TopBar />

      <div className="cart-items">
        {items.map((item) => {
          const gone = !item.available;
          return (
            <div key={item.id} className={`cart-item${gone ? ' unavailable' : ''}`}>
              <img className="item-img" src={thumbs(item)[0]} alt="" loading="lazy" decoding="async"
                onError={(e) => onImgError(e, PLACEHOLDER)}
                onClick={() => nav(`/product/${encodeURIComponent(item.id)}`)} />
              <div className="item-info">
                <p className="item-name" onClick={() => nav(`/product/${encodeURIComponent(item.id)}`)}>
                  {item.name}
                </p>
                {gone ? (
                  <p className="item-gone"><i className="fa-solid fa-triangle-exclamation" /> Sotib bo'lingan</p>
                ) : (
                  <p className="item-meta">
                    {item.emoji} {item.category}
                    {item.condition ? ` · ${item.condition}` : ''}
                    {item.battery ? ` · ${item.battery}%` : ''}
                  </p>
                )}
                <div className="item-bottom">
                  <span className={`item-price${gone ? ' muted' : ''}`}>
                    {fmtPrice(item.price, item.currency)}
                  </span>
                  <button className="item-del" onClick={() => remove(item.id)} aria-label="O'chirish">
                    <i className="fa-solid fa-trash-can" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="summary">
        <div className="sum-row">
          <span className="sum-label">Mahsulotlar ({live.length})</span>
          <span className="sum-val">{data.total_text}</span>
        </div>
        {Boolean(totals.USD) && (
          <div className="sum-row">
            <span className="sum-label">Dollar mahsulotlar</span>
            <span className="sum-val">{fmtPrice(totals.USD, 'USD')}</span>
          </div>
        )}
        {Boolean(totals.UZS) && (
          <div className="sum-row">
            <span className="sum-label">So'm mahsulotlar</span>
            <span className="sum-val">{fmtPrice(totals.UZS, 'UZS')}</span>
          </div>
        )}
        {Boolean(totals.USD) && (
          <div className="sum-row total-row">
            <span className="sum-label" style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)' }}>Jami ($)</span>
            <span className="sum-val total">{fmtPrice(totals.USD, 'USD')}</span>
          </div>
        )}
        {Boolean(totals.UZS) && (
          <div className="sum-row total-row">
            <span className="sum-label" style={{ fontSize: 15, fontWeight: 800, color: 'var(--text)' }}>Jami (so'm)</span>
            <span className="sum-val total">{fmtPrice(totals.UZS, 'UZS')}</span>
          </div>
        )}
      </div>

      <div className="checkout-wrap">
        <button className="checkout-btn" disabled={!live.length} onClick={() => nav('/checkout')}>
          <i className="fa-brands fa-telegram" /> Buyurtma berish
        </button>
      </div>

      <BottomNav />
    </div>
  );
}
