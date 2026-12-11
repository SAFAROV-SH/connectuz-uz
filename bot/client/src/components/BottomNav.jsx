/** Pastki menyu — to'rt bo'lim, savatda son bilan */
import { NavLink } from 'react-router-dom';
import { useShop } from '../lib/shop.jsx';

const ITEMS = [
  { to: '/',         icon: 'fa-house',         label: 'Uy' },
  { to: '/katalog',  icon: 'fa-table-cells-large', label: 'Katalog' },
  { to: '/savatcha', icon: 'fa-cart-shopping', label: 'Savatcha', cart: true },
  { to: '/profil',   icon: 'fa-user',          label: 'Profil' },
];

export default function BottomNav({ active }) {
  const { cartCount } = useShop();

  return (
    <nav className="bottom-nav">
      {ITEMS.map((it) => (
        <NavLink key={it.to} to={it.to} end={it.to === '/'}
          className={({ isActive }) => `nav-item${(active ? active === it.to : isActive) ? ' active' : ''}`}>
          <i className={`fa-solid ${it.icon}`} />
          {it.cart && cartCount > 0 && <span className="nav-badge">{cartCount}</span>}
          {it.label}
        </NavLink>
      ))}
    </nav>
  );
}
