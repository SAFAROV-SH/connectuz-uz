/* ══════════════════════════════════════════════════════════════
   Buyurtma rasmiylashtirish.

   Do'kon tizimda buyurtma YARATMAYDI: mijozdan faqat ism va
   telefon so'raladi, so'rov guruhga tushadi va xodim mijoz bilan
   gaplashib buyurtmani panelda o'zi kiritadi. Shuning uchun
   izoh, yetkazib berish, to'lov turi va promokod maydonlari yo'q —
   qolgan hamma narsa telefonda gaplashib hal qilinadi.
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useShop } from '../lib/shop.jsx';
import TopBar from '../components/TopBar.jsx';
import { fmtPrice, fmtTotals, thumb, onImgError } from '../lib/format.js';
import { fmtPhoneInput } from '../lib/format.js';

export default function Checkout() {
  const nav = useNavigate();
  const { user, setCartCount, toast } = useShop();

  const [cart, setCart] = useState(null);
  const [name, setName]   = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy]   = useState(false);
  const [done, setDone]   = useState(null);   // yuborilgan so'rov raqami

  useEffect(() => {
    (async () => {
      const d = await api.cart();
      if (!d?.success || !d.data.some((i) => i.available)) { nav('/savatcha', { replace: true }); return; }
      setCart(d);
    })();
  }, [nav]);

  // Ism va telefonni oldingi ma'lumotdan to'ldiramiz — mijoz
  // har safar qaytadan yozmasin
  useEffect(() => {
    if (!user) return;
    setName((v) => v || user.name || '');
    setPhone((v) => v || fmtPhoneInput(String(user.phone || '').replace(/^\+?998/, '')));
  }, [user]);

  if (!cart) return null;

  const items  = cart.data.filter((i) => i.available);
  const totals = cart.totals ?? {};
  const totalText = cart.total_text || fmtTotals(totals);

  async function submit() {
    const digits = phone.replace(/\D/g, '');
    if (!name.trim()) { toast('Ismingizni kiriting'); return; }
    if (digits.length < 9) { toast("Telefon raqamni to'liq kiriting"); return; }

    setBusy(true);
    const d = await api.placeOrder({
      full_name: name.trim(),
      phone: `+998${digits}`,
    });
    setBusy(false);

    if (d?.success) {
      setDone(d.order_no);
      setCartCount(0);
      return;
    }
    toast(d?.message || 'Xatolik yuz berdi');
  }

  if (done) {
    return (
      <div className="success-page">
        <div className="success-icon"><i className="fa-solid fa-check" /></div>
        <h2 className="success-title">So'rovingiz yuborildi!</h2>
        <p className="success-sub">Operatorimiz tez orada siz bilan<br />bog'lanadi va buyurtmani rasmiylashtiradi.</p>
        <div className="success-order">So'rov raqami<b>{done}</b></div>
        <Link className="success-btn" to="/buyurtmalar">
          <i className="fa-solid fa-bag-shopping fa-sm" /> So'rovlarimni ko'rish
        </Link>
        <Link className="success-btn outline" to="/">
          <i className="fa-solid fa-house fa-sm" /> Bosh sahifaga
        </Link>
      </div>
    );
  }

  return (
    <div className="page" style={{ paddingBottom: 100 }}>
      <TopBar title="Buyurtma berish" back="/savatcha" />

      {/* ALOQA */}
      <div className="sec">
        <div className="sec-hdr">
          <div className="sec-icon" style={{ background: '#2563eb' }}><i className="fa-solid fa-user" /></div>
          <p className="sec-title">Aloqa uchun</p>
        </div>
        <div className="form-group">
          <label className="form-label">Ism familiya *</label>
          <input type="text" className="form-input" placeholder="Ism va familiya"
            value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="form-group">
          <label className="form-label">Telefon *</label>
          <div className="phone-wrap">
            <span className="phone-prefix">+998</span>
            <input type="tel" className="phone-num" placeholder="95 975 20 08" maxLength={12}
              value={phone} onChange={(e) => setPhone(fmtPhoneInput(e.target.value))} />
          </div>
        </div>
      </div>

      {/* MAHSULOTLAR */}
      <div className="sec">
        <div className="sec-hdr">
          <div className="sec-icon" style={{ background: '#0891b2' }}><i className="fa-solid fa-list" /></div>
          <p className="sec-title">Mahsulotlar ({items.length})</p>
        </div>
        {items.map((it) => (
          <div key={it.id} className="order-item">
            <img className="order-item-img" src={thumb(it.image, 200)} alt="" loading="lazy" decoding="async"
              onError={(e) => onImgError(e, 'https://placehold.co/45x56/e2e8f0/94a3b8?text=?')} />
            <div className="order-item-info">
              <p className="order-item-name">{it.name}</p>
              <p className="order-item-meta">{it.category}{it.condition ? ` · ${it.condition}` : ''}</p>
            </div>
            <span className="order-item-price">{it.price_fmt || fmtPrice(it.price, it.currency)}</span>
          </div>
        ))}
      </div>

      {/* JAMI */}
      <div className="sec">
        <div className="sec-hdr">
          <div className="sec-icon" style={{ background: '#16a34a' }}><i className="fa-solid fa-receipt" /></div>
          <p className="sec-title">Jami</p>
        </div>
        <div className="sum-row">
          <span className="sum-label">Mahsulotlar ({items.length})</span>
          <span className="sum-val">{totalText}</span>
        </div>
        {Object.entries(totals).filter(([, s]) => Number(s)).map(([cur, sum], _, arr) => (
          <div key={cur} className="sum-row total-row">
            <span className="sum-label">Jami{arr.length > 1 ? ` (${cur === 'UZS' ? "so'm" : '$'})` : ''}</span>
            <span className="sum-val">{fmtPrice(sum, cur)}</span>
          </div>
        ))}
        <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--muted)', marginTop: 10, lineHeight: 1.6 }}>
          <i className="fa-solid fa-headset" style={{ color: '#2563eb' }} />{' '}
          So'rovingiz yuborilgach operatorimiz <b>tez orada qo'ng'iroq qiladi</b> —
          mahsulotni band qilish va to'lov shartlarini birga kelishasiz.
        </p>
      </div>

      <div className="bottom-bar">
        <button className="place-btn" onClick={submit} disabled={busy}>
          {busy
            ? <><i className="fa-solid fa-spinner fa-spin" /> Yuborilmoqda...</>
            : <><i className="fa-solid fa-paper-plane" /> Buyurtma berish — {totalText}</>}
        </button>
      </div>
    </div>
  );
}
