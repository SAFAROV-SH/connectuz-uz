/**
 * Bildirishnomalar.
 *
 * Ochilganda hammasi "o'qilgan" deb belgilanadi — pastki menyudagi
 * qizil son ham shu zahoti yo'qoladi.
 *
 * Ikonkalar bu sahifada SVG: har biri o'z rangi va foni bilan
 * keladi, Font Awesome bilan bir xil ko'rinishga keltirib
 * bo'lmagani uchun PHP davridagi chizmalar saqlandi.
 */
import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useShop } from '../lib/shop.jsx';
import TopBar from '../components/TopBar.jsx';
import BottomNav from '../components/BottomNav.jsx';
import { fmtDate, parseDate, timeAgo } from '../lib/format.js';

const ICONS = {
  check: { bg: '#dcfce7', color: '#16a34a', d: <polyline points="20 6 9 17 4 12" /> },
  tag:   { bg: '#ede9fe', color: '#7c3aed', d: (
    <>
      <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
      <line x1="7" y1="7" x2="7.01" y2="7" />
    </>
  ) },
  bell:  { bg: '#fef3c7', color: '#f59e0b', d: (
    <>
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </>
  ) },
  star:  { bg: '#fff7ed', color: '#f97316', d: (
    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  ) },
  truck: { bg: '#dbeafe', color: '#2563eb', d: (
    <>
      <rect x="1" y="3" width="15" height="13" />
      <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
      <circle cx="5.5" cy="18.5" r="2.5" />
      <circle cx="18.5" cy="18.5" r="2.5" />
    </>
  ) },
  info:  { bg: '#e0f2fe', color: '#0891b2', d: (
    <>
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </>
  ) },
};

/** "Bugun" / "Kecha" / "01.09.2026" */
function dateLabel(v) {
  const d = parseDate(v);
  const day = (x) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
  const now = new Date();
  const yst = new Date(Date.now() - 86400000);
  if (day(d) === day(now)) return 'Bugun';
  if (day(d) === day(yst)) return 'Kecha';
  return fmtDate(v);
}

export default function Notifications() {
  const { user, ready, setUnread } = useShop();
  const [items, setItems] = useState(null);

  useEffect(() => {
    if (!ready) return;
    if (!user) { setItems([]); return; }

    (async () => {
      const d = await api.notifications();
      setItems(d?.success ? d.data : []);
      // Ko'rilgach hammasi o'qilgan deb belgilanadi
      await api.markNotifsRead();
      setUnread(0);
    })();
  }, [ready, user, setUnread]);

  let prevLabel = '';

  return (
    <div className="page">
      <TopBar title="Bildirishnomalar" back="/profil" />

      <div className="notif-list">
        {!ready || items === null ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted)', fontWeight: 700 }}>
            <i className="fa-solid fa-spinner fa-spin" /> Yuklanmoqda...
          </div>
        ) : !user ? (
          <div className="empty-simple">
            <div className="emoji">🔔</div>
            <h3>Kiring</h3>
            <p>Bildirishnomalarni ko'rish uchun kirish kerak</p>
          </div>
        ) : items.length === 0 ? (
          <div className="empty-simple">
            <div className="emoji">🔔</div>
            <h3>Bildirishnoma yo'q</h3>
            <p>Yangi bildirishnomalar bu yerda ko'rinadi</p>
          </div>
        ) : items.map((n) => {
          const icon = ICONS[n.icon] ?? ICONS.bell;
          const label = dateLabel(n.created_at);
          const showDivider = label !== prevLabel;
          prevLabel = label;

          return (
            <div key={n.id}>
              {showDivider && <div className="date-divider"><span>{label}</span></div>}
              <div className={`notif-item${n.is_read ? '' : ' unread'}`}>
                <div className="notif-icon" style={{ background: icon.bg }}>
                  <svg viewBox="0 0 24 24" style={{ stroke: icon.color }}>{icon.d}</svg>
                </div>
                <div className="notif-body">
                  <p className="notif-title">{n.title}</p>
                  {n.body && <p className="notif-text">{n.body}</p>}
                  <p className="notif-time">{timeAgo(n.created_at)}</p>
                </div>
                {!n.is_read && <div className="unread-dot" />}
              </div>
            </div>
          );
        })}
      </div>

      <BottomNav active="/profil" />
    </div>
  );
}
