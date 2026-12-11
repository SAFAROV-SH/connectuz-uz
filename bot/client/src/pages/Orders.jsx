/* ══════════════════════════════════════════════════════════════
   So'rovlarim.

   Do'kon tizimda buyurtma yaratmaydi — bu ro'yxat yuborilgan
   so'rovlar tarixi. Xodim guruhda "Gaplashdim" tugmasini bosgach
   holat "Bog'lanildi" ga o'tadi va mijoz buni shu yerda ko'radi.
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useShop } from '../lib/shop.jsx';
import TopBar from '../components/TopBar.jsx';
import BottomNav from '../components/BottomNav.jsx';
import Sheet from '../components/Sheet.jsx';
import { fmtPrice, thumb, onImgError, fmtDateTime, PLACEHOLDER } from '../lib/format.js';

const STATUS = {
  new:       { label: "So'rov yuborildi", color: '#f59e0b', bg: '#fef3c7' },
  contacted: { label: "Bog'lanildi",      color: '#16a34a', bg: '#dcfce7' },
};

const TABS = [
  { key: 'all',       label: 'Barchasi' },
  { key: 'new',       label: 'Kutilmoqda' },
  { key: 'contacted', label: "Bog'lanilgan" },
];

export default function Orders() {
  const nav = useNavigate();
  const { user, ready } = useShop();

  const [orders, setOrders] = useState(null);
  const [tab, setTab]       = useState('all');
  const [open, setOpen]     = useState(null);   // ochilgan so'rov

  // Kirmagan bo'lsa profilga — so'rov tarixi faqat egasiga ko'rinadi
  useEffect(() => {
    if (ready && !user) nav('/profil', { replace: true });
  }, [ready, user, nav]);

  useEffect(() => {
    if (!user) return;
    api.orders().then((d) => setOrders(d?.success ? d.data : []));
  }, [user]);

  const shown = (orders ?? []).filter((o) => tab === 'all' || o.state === tab);

  return (
    <div className="page">
      <TopBar title="So'rovlarim" back="/profil" />

      <div className="status-tabs">
        {TABS.map((t) => (
          <button key={t.key} className={`stab${tab === t.key ? ' active' : ''}`}
            onClick={() => setTab(t.key)}>{t.label}</button>
        ))}
      </div>

      <div className="orders-wrap">
        {orders === null && (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)', fontWeight: 700 }}>
            <i className="fa-solid fa-spinner fa-spin" /> Yuklanmoqda...
          </div>
        )}

        {orders?.length === 0 && (
          <div className="empty-state orders">
            <i className="fa-solid fa-bag-shopping" />
            <h3>Hali so'rov yo'q</h3>
            <p className="sub">Yoqqan mahsulotni tanlab,<br />buyurtma berib ko'ring!</p>
            <Link className="shop-link" to="/katalog">
              <i className="fa-solid fa-bag-shopping fa-sm" /> Xarid qilish
            </Link>
          </div>
        )}

        {shown.map((o) => {
          const st = STATUS[o.state];
          const preview = o.items.slice(0, 3);
          const extra = o.items.length - preview.length;

          return (
            <div key={o.id} className="order-card" onClick={() => setOpen(o)}>
              <div className="order-top">
                <div>
                  <p className="order-no">{o.order_no}</p>
                  <p className="order-date"><i className="fa-regular fa-clock fa-xs" /> {fmtDateTime(o.created_at)}</p>
                </div>
                <span className="status-badge" style={{ background: st.bg, color: st.color }}>{st.label}</span>
              </div>
              <div className="order-items-preview">
                {preview.map((pi) => (
                  <img key={pi.id} className="preview-img" src={thumb(pi.image, 200)} alt=""
                    loading="lazy" decoding="async"
                    onError={(e) => onImgError(e, 'https://placehold.co/42x52/e2e8f0/94a3b8?text=?')} />
                ))}
                {extra > 0 && <div className="more-badge">+{extra}</div>}
              </div>
              <div className="order-footer">
                <span className="order-total">{o.total_text}</span>
                <span className="order-count">{o.items.length} ta mahsulot</span>
              </div>
            </div>
          );
        })}
      </div>

      <Sheet open={Boolean(open)} onClose={() => setOpen(null)} variant="detail"
        title={open?.order_no ?? "So'rov"}>
        {open && <Detail order={open} nav={nav} />}
      </Sheet>

      <BottomNav active="/profil" />
    </div>
  );
}

function Detail({ order: o, nav }) {
  const st = STATUS[o.state];
  const hint = o.state === 'contacted'
    ? "Operatorimiz siz bilan bog'landi."
    : "Operatorimiz tez orada qo'ng'iroq qiladi.";

  const rows = [
    ["So'rov raqami", o.order_no],
    ['Sana', fmtDateTime(o.created_at)],
    ['Ism', o.full_name],
    ['Telefon', o.phone],
  ];
  if (o.note) rows.push(['Izoh', o.note]);

  const totals = [];
  if (Number(o.total_usd)) totals.push(fmtPrice(o.total_usd, 'USD'));
  if (Number(o.total_uzs)) totals.push(fmtPrice(o.total_uzs, 'UZS'));

  return (
    <div style={{ paddingBottom: 20 }}>
      <div style={{ padding: '12px 20px 0' }}>
        <span className="status-badge" style={{ background: st.bg, color: st.color }}>{st.label}</span>
        <p style={{ marginTop: 10, fontSize: 13, fontWeight: 700, color: 'var(--muted)' }}>{hint}</p>
      </div>

      <div className="dsec">
        <p className="dsec-title">Mahsulotlar</p>
        {o.items.map((it) => (
          <div key={it.id} className="ditem">
            <img className="ditem-img" src={thumb(it.image, 200)} alt="" loading="lazy" decoding="async"
              onError={(e) => onImgError(e, PLACEHOLDER)}
              onClick={() => nav(`/product/${encodeURIComponent(it.product_id)}`)} />
            <div className="ditem-info"><p className="ditem-name">{it.name}</p></div>
            <span className="ditem-price">{fmtPrice(it.price, it.currency)}</span>
          </div>
        ))}
      </div>

      <div className="dsec">
        <p className="dsec-title">Ma'lumotlar</p>
        {rows.map(([label, value]) => (
          <div key={label} className="drow">
            <span className="dlabel">{label}</span>
            <span className="dval">{value}</span>
          </div>
        ))}
        <div className="drow">
          <span className="dlabel">Jami</span>
          <span className="dval blue" style={{ fontWeight: 900 }}>{totals.join(' + ')}</span>
        </div>
      </div>
    </div>
  );
}
