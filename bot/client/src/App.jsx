/* ══════════════════════════════════════════════════════════════
   Yo'nalishlar.

   Eski PHP manzillari (`katalog.php`, `product.php?id=...`)
   Telegram xabarlarida va bannerlarda uchraydi — ular yangi
   yo'llarga yo'naltiriladi, eski havolalar buzilmasin.
   ══════════════════════════════════════════════════════════════ */
import { Routes, Route, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import Toast from './components/Toast.jsx';

import Home          from './pages/Home.jsx';
import Catalog       from './pages/Catalog.jsx';
import Product       from './pages/Product.jsx';
import Cart          from './pages/Cart.jsx';
import Checkout      from './pages/Checkout.jsx';
import Wishlist      from './pages/Wishlist.jsx';
import Orders        from './pages/Orders.jsx';
import Notifications from './pages/Notifications.jsx';
import Profile       from './pages/Profile.jsx';
import Support       from './pages/Support.jsx';
import AdminBanners  from './pages/AdminBanners.jsx';

/** `product.php?id=IPH-1` → `/product/IPH-1` */
function LegacyProduct() {
  const [params] = useSearchParams();
  const id = params.get('id');
  return <Navigate to={id ? `/product/${encodeURIComponent(id)}` : '/katalog'} replace />;
}

/** `katalog.php?cat=iphone` → `/katalog?cat=iphone` */
function LegacyCatalog() {
  const { search } = useLocation();
  return <Navigate to={`/katalog${search}`} replace />;
}

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/"                 element={<Home />} />
        <Route path="/katalog"          element={<Catalog />} />
        <Route path="/product/:id"      element={<Product />} />
        <Route path="/savatcha"         element={<Cart />} />
        <Route path="/checkout"         element={<Checkout />} />
        <Route path="/sevimlilar"       element={<Wishlist />} />
        <Route path="/buyurtmalar"      element={<Orders />} />
        <Route path="/bildirishnomalar" element={<Notifications />} />
        <Route path="/profil"           element={<Profile />} />
        <Route path="/qollab"           element={<Support />} />
        <Route path="/admin"            element={<AdminBanners />} />

        {/* Eski PHP manzillari */}
        <Route path="/index.php"         element={<Navigate to="/" replace />} />
        <Route path="/katalog.php"       element={<LegacyCatalog />} />
        <Route path="/product.php"       element={<LegacyProduct />} />
        <Route path="/savatcha.php"      element={<Navigate to="/savatcha" replace />} />
        <Route path="/checkout.php"      element={<Navigate to="/checkout" replace />} />
        <Route path="/sevimlilar.php"    element={<Navigate to="/sevimlilar" replace />} />
        <Route path="/buyurtmalar.php"   element={<Navigate to="/buyurtmalar" replace />} />
        <Route path="/notifications.php" element={<Navigate to="/bildirishnomalar" replace />} />
        <Route path="/profil.php"        element={<Navigate to="/profil" replace />} />
        <Route path="/qollab.php"        element={<Navigate to="/qollab" replace />} />
        <Route path="/admin.php"         element={<Navigate to="/admin" replace />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toast />
    </>
  );
}
