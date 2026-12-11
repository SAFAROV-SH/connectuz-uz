/**
 * Yuqori panel. Ikki ko'rinishi bor:
 *   - logo + qo'ng'iroqcha (bosh sahifa, katalog, savat, profil);
 *   - orqaga tugmasi + sarlavha (ichki sahifalar).
 */
import { Link, useNavigate } from 'react-router-dom';
import { useShop } from '../lib/shop.jsx';
import logo from '../assets/logom.png';

export default function TopBar({ title, back, right, big, compact }) {
  const nav = useNavigate();
  const { unread } = useShop();

  // Orqaga: tarixda joy bo'lsa qaytamiz, bo'lmasa berilgan manzilga
  // (do'kon Telegram ichida to'g'ridan mahsulot havolasi bilan ham ochiladi)
  function goBack() {
    if (typeof back === 'string') nav(back);
    else if (window.history.length > 1) nav(-1);
    else nav('/');
  }

  if (title !== undefined) {
    return (
      <header className={`topbar${compact === false ? '' : ' compact'}`}>
        {back !== false && (
          <button className="back-btn" onClick={goBack} aria-label="Orqaga">
            <i className="fa-solid fa-chevron-left" />
          </button>
        )}
        <h1 className={`page-title${big ? ' big' : ''}`}>{title}</h1>
        {right}
      </header>
    );
  }

  // Logotipli ko'rinish — to'rtala asosiy bo'limda AYNAN bir xil.
  // Bo'limdan bo'limga o'tganda o'ng tomondagi qo'ng'iroqcha
  // joyidan qimirlamasligi uchun bu yerda hech qanday farq yo'q.
  return (
    <header className="topbar">
      <div className="logo"><img src={logo} alt="Connect Mobile" /></div>
      <Link className="icon-btn" to="/bildirishnomalar" aria-label="Bildirishnomalar">
        <i className="fa-regular fa-bell" />
        {unread > 0 && <span className="badge">{unread}</span>}
      </Link>
    </header>
  );
}
