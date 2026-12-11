import { useCallback, useEffect, useState } from 'react';
import { Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { TrendingUp, Loader2 } from 'lucide-react';
import Sidebar from './components/Sidebar.jsx';
import Topbar from './components/Topbar.jsx';
import SearchPage from './pages/SearchPage.jsx';
import AnalyticsPage from './pages/AnalyticsPage.jsx';
import ReviewsPage from './pages/ReviewsPage.jsx';
import ModerationPage from './pages/ModerationPage.jsx';
import KeywordsPage from './pages/KeywordsPage.jsx';
import BenefitsPage from './pages/BenefitsPage.jsx';
import LinksPage from './pages/LinksPage.jsx';
import SuppliersPage from './pages/SuppliersPage.jsx';
import CalculatorPage from './pages/CalculatorPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import { SettingsProvider } from './hooks/useSettings.jsx';
import { useAuth } from './hooks/useAuth.jsx';
import { getHealth } from './lib/api.js';

const META = {
  '/':            { title: 'Narx qidiruvi', subtitle: 'Uzum · Yandex Market · Asaxiy' },
  '/analitika':   { title: 'Analitika',     subtitle: "Do'kon mahsulotlari: sotuv, tashrif va savat ko'rsatkichlari" },
  '/izohlar':     { title: 'Izohlar',       subtitle: 'Mijoz izohlari — tasdiqlash, javob berish va rad etish' },
  '/sharhlar':    { title: 'Sharhlar',      subtitle: "Mijoz sharhlari — ko'rish va yangisini qo'shish" },
  '/kalit-sozlar': { title: "Kalit so'zlar", subtitle: "Do'kon qidiruvi uchun mahsulot kalit so'zlari" },
  '/afzalliklar': { title: 'Afzalliklar',   subtitle: "Mahsulot kartasidagi afzalliklar ro'yxati" },
  '/yetkazib-beruvchilar': { title: 'Yetkazib beruvchilarimiz', subtitle: 'Hamkorlar: brendlar, joylashuv, aloqa va mahsulotlar' },
  '/linklar':     { title: 'Linklar',       subtitle: "Kuzatuv havolalari: qaysi manbadan necha marta kirilgan" },
  '/kalkulyator': { title: 'Kalkulyator',   subtitle: 'Tan narxdan minimal sotish narxigacha' },
  '/sozlamalar':  { title: 'Sozlamalar',    subtitle: 'Kurs, komissiyalar va xizmat holati' },
};

/**
 * Kirish qorovuli.
 *
 * Uch holat uchta ekran beradi va ular ARALASHMAYDI:
 *   · `checking` — qisqa yuklanish ekrani. Kirish oynasi bu paytda
 *     ko'rsatilmaydi, aks holda kirgan odam ham har yangilashda uni bir
 *     lahza ko'rib qolardi ("chaqnash").
 *   · `anon` — kirish oynasi. Panel komponentlari umuman chizilmaydi,
 *     ya'ni ular serverga bironta so'rov yubormaydi.
 *   · `authed` — panelning o'zi.
 *
 * `SettingsProvider` shu yerda — faqat kirgandan keyin. U serverdan
 * sozlamalarni so'raydi va kirilmagan holatda 401 olardi.
 */
export default function App() {
  const { state } = useAuth();

  if (state === 'checking') {
    return (
      <div className="auth-boot">
        <div className="auth-boot-in">
          <span className="login-mark"><TrendingUp size={22} strokeWidth={2.4} /></span>
          <Loader2 size={18} className="spin" />
          <span>Yuklanmoqda…</span>
        </div>
      </div>
    );
  }

  if (state === 'anon') return <LoginPage />;

  return (
    <SettingsProvider>
      <Shell />
    </SettingsProvider>
  );
}

/** Panelning o'zi — qobiq, yon panel va marshrutlar. */
function Shell() {
  const { pathname } = useLocation();
  const [navOpen, setNavOpen] = useState(false);
  const [health, setHealth] = useState(null);

  const refreshHealth = useCallback(() => {
    getHealth().then(setHealth).catch((e) => setHealth({ error: e.message }));
  }, []);

  useEffect(() => { refreshHealth(); }, [refreshHealth]);

  // Sahifa almashganda mobil menyu yopiladi va sarlavha yangilanadi
  useEffect(() => {
    setNavOpen(false);
    const meta = META[pathname];
    document.title = meta ? `${meta.title} — Narx Radar` : 'Narx Radar';
  }, [pathname]);

  useEffect(() => {
    document.body.classList.toggle('nav-open', navOpen);
    return () => document.body.classList.remove('nav-open');
  }, [navOpen]);

  const meta = META[pathname] || { title: 'Narx Radar' };

  return (
    <div className="shell">
      <Sidebar health={health} onNavigate={() => setNavOpen(false)} />
      {navOpen && <div className="side-scrim" onClick={() => setNavOpen(false)} />}

      <div className="main">
        <Topbar title={meta.title} subtitle={meta.subtitle} onMenu={() => setNavOpen((v) => !v)} />
        <main className="workspace">
          <Routes>
            <Route path="/" element={<SearchPage />} />
            <Route path="/analitika" element={<AnalyticsPage />} />
            <Route path="/izohlar" element={<ModerationPage />} />
            <Route path="/sharhlar" element={<ReviewsPage />} />
            <Route path="/kalit-sozlar" element={<KeywordsPage />} />
            <Route path="/afzalliklar" element={<BenefitsPage />} />
            <Route path="/yetkazib-beruvchilar" element={<SuppliersPage />} />
            <Route path="/linklar" element={<LinksPage />} />
            <Route path="/kalkulyator" element={<CalculatorPage />} />
            <Route path="/sozlamalar" element={<SettingsPage health={health} onRefreshHealth={refreshHealth} />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
