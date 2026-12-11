/* ══════════════════════════════════════════════════════════════
   Profil.

   Kirish parolsiz: Mini App Telegram imzosi bilan o'zi kiradi
   (`lib/shop.jsx` → `authTelegram`). Shuning uchun bu yerda
   ro'yxatdan o'tish ham, parol ham yo'q.

   Brauzerda oddiy ochilsa do'kon baribir ishlaydi — faqat
   so'rov tarixi ko'rinmaydi.
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useShop } from '../lib/shop.jsx';
import TopBar from '../components/TopBar.jsx';
import BottomNav from '../components/BottomNav.jsx';
import Sheet from '../components/Sheet.jsx';
import { fmtDate, fmtPhoneInput } from '../lib/format.js';

export default function Profile() {
  const { user, unread, ready, refreshSession, toast } = useShop();

  const [orderCount, setOrderCount] = useState(0);
  const [editOpen, setEditOpen] = useState(false);
  const [name, setName]   = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy]   = useState(false);
  const [avatarBroken, setAvatarBroken] = useState(false);

  useEffect(() => {
    if (!user) return;
    api.profile().then((d) => { if (d?.success) setOrderCount(d.data.order_count ?? 0); });
  }, [user]);

  function openEdit() {
    setName(user.name ?? '');
    setPhone(fmtPhoneInput(String(user.phone ?? '').replace(/^\+?998/, '')));
    setEditOpen(true);
  }

  async function save() {
    const digits = phone.replace(/\D/g, '');
    if (!name.trim()) { toast('Ismingizni kiriting'); return; }
    if (digits && digits.length < 9) { toast("Telefon raqamni to'liq kiriting"); return; }

    setBusy(true);
    const d = await api.saveProfile({ name: name.trim(), phone: digits ? `+998${digits}` : '' });
    setBusy(false);

    if (!d?.success) { toast(d?.message || 'Xatolik'); return; }
    await refreshSession();
    setEditOpen(false);
    toast('Saqlandi ✓');
  }

  // Kirmagan holat
  if (ready && !user) {
    return (
      <div className="page">
        <TopBar />
        <div className="auth-wrap">
          <div className="auth-header">
            <div className="auth-icon"><i className="fa-brands fa-telegram" /></div>
            <h2 className="auth-title">Telegram orqali kiring</h2>
            <p className="auth-sub">
              Do'kon Telegram bot ichida ochilganda siz avtomatik kirasiz —<br />
              parol ham, ro'yxatdan o'tish ham kerak emas.
            </p>
          </div>

          <div className="menu-group" style={{ marginTop: 20 }}>
            <MenuItem to="/katalog" color="#2563eb" icon="fa-bag-shopping"
              label="Xarid qilish" sub="Kirmasdan ham savatga qo'shish mumkin" />
            <MenuItem to="/sevimlilar" color="#dc2626" icon="fa-heart"
              label="Sevimlilar" sub="Saqlangan mahsulotlar" />
            <MenuItem to="/qollab" color="#16a34a" icon="fa-headset"
              label="Qo'llab-quvvatlash" sub="Biz bilan bog'lanish" />
          </div>
        </div>
        <BottomNav />
      </div>
    );
  }

  if (!user) return <div className="page"><TopBar /><BottomNav /></div>;

  const initial = (user.name || 'M').trim().charAt(0).toUpperCase();

  return (
    <div className="page">
      <TopBar />

      <div className="user-card">
        <div className="avatar">
          {user.avatar && !avatarBroken
            ? <img src={user.avatar} alt="" onError={() => setAvatarBroken(true)} />
            : initial}
        </div>
        <div className="user-info">
          <p className="user-name">{user.name}</p>
          <p className="user-phone">
            {user.phone || (user.username ? `@${user.username}` : 'Telegram orqali kirdingiz')}
          </p>
          {user.created_at && (
            <p className="user-since">
              <i className="fa-regular fa-calendar fa-xs" /> {fmtDate(user.created_at)} dan a'zo
            </p>
          )}
          <button className="edit-btn" onClick={openEdit}>
            <i className="fa-regular fa-pen-to-square" /> Tahrirlash
          </button>
        </div>
      </div>

      <div className="menu-group">
        <MenuItem to="/buyurtmalar" color="#2563eb" icon="fa-bag-shopping"
          label="Buyurtmalarim" sub={`${orderCount} ta buyurtma`} />
        <MenuItem to="/sevimlilar" color="#dc2626" icon="fa-heart"
          label="Sevimlilar" sub="Saqlangan mahsulotlar" />
      </div>

      <div className="menu-group">
        <MenuItem to="/bildirishnomalar" color="#f59e0b" icon="fa-bell"
          label="Bildirishnomalar" badge={unread} />
        <MenuItem to="/qollab" color="#16a34a" icon="fa-headset"
          label="Qo'llab-quvvatlash" sub="Chat, rasm, audio xabar" />
        <div className="menu-item">
          <div className="menu-icon" style={{ background: '#0891b2' }}><i className="fa-solid fa-circle-info" /></div>
          <div className="menu-text">
            <p className="menu-label">Ilova haqida</p>
            <p className="menu-sub">Connect Mobile v3.0.0</p>
          </div>
        </div>
      </div>

      {user.is_admin && (
        <div className="menu-group admin">
          <MenuItem to="/admin" color="#f59e0b" icon="fa-sliders"
            label="Banner boshqaruvi" sub="Qo'shish, tahrirlash, o'chirish" />
        </div>
      )}

      <Sheet open={editOpen} onClose={() => setEditOpen(false)} title="Profilni tahrirlash">
        <div className="sheet-body">
          <div className="form-group">
            <label className="form-label">Ism familiya</label>
            <input type="text" className="form-input" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="form-group">
            <label className="form-label">Telefon</label>
            <div className="phone-wrap">
              <span className="phone-prefix">+998</span>
              <input type="tel" className="phone-num" placeholder="95 975 20 08" maxLength={12}
                value={phone} onChange={(e) => setPhone(fmtPhoneInput(e.target.value))} />
            </div>
          </div>
          <button className="save-btn" onClick={save} disabled={busy}>
            {busy ? 'Saqlanmoqda...' : 'Saqlash'}
          </button>
        </div>
      </Sheet>

      <BottomNav />
    </div>
  );
}

function MenuItem({ to, color, icon, label, sub, badge }) {
  return (
    <Link className="menu-item" to={to}>
      <div className="menu-icon" style={{ background: color }}><i className={`fa-solid ${icon}`} /></div>
      <div className="menu-text">
        <p className="menu-label">{label}</p>
        {sub && <p className="menu-sub">{sub}</p>}
      </div>
      <div className="menu-right">
        {badge > 0 && <span className="menu-badge">{badge}</span>}
        <span className="menu-arrow"><i className="fa-solid fa-chevron-right" /></span>
      </div>
    </Link>
  );
}
