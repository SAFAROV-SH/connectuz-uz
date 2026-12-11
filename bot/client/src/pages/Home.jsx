/* ══════════════════════════════════════════════════════════════
   Bosh sahifa.

   Birinchi ekran BITTA so'rovda keladi (`/api/home`): har bir
   kategoriya va undagi so'nggi mahsulotlar. PHP davrida avval
   kategoriyalar, keyin har biriga alohida so'rov ketardi va
   telefonda bo'sh ekran ko'rinib turardi.

   Kategoriya tugmasi bosilganda esa o'sha kategoriyaning to'liq
   ro'yxati olinadi va keshlanadi — tabga qaytganda so'rov ketmaydi.
   ══════════════════════════════════════════════════════════════ */
import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import TopBar from '../components/TopBar.jsx';
import SearchBox from '../components/SearchBox.jsx';
import BottomNav from '../components/BottomNav.jsx';
import ProductCard from '../components/ProductCard.jsx';
import { GridSkeleton } from '../components/Skeleton.jsx';
import Banner from '../components/Banner.jsx';

export default function Home() {
  const [sections, setSections] = useState(null);   // null — yuklanmoqda
  const [banners, setBanners]   = useState([]);
  const [active, setActive]     = useState('all');
  const [catItems, setCatItems] = useState(null);   // tanlangan kategoriya ro'yxati
  const [loading, setLoading]   = useState(false);

  // Bir marta olingan kategoriya qayta so'ralmaydi
  const cache = useRef({});

  useEffect(() => {
    (async () => {
      const [h, b] = await Promise.all([api.home(), api.banners()]);
      setSections(h?.success ? h.data : []);
      setBanners(b?.success ? b.data : []);
    })();
  }, []);

  async function pickCat(slug) {
    setActive(slug);
    if (slug === 'all') { setCatItems(null); return; }

    if (cache.current[slug]) { setCatItems(cache.current[slug]); return; }

    setLoading(true);
    setCatItems(null);
    const d = await api.products({ category: slug, limit: 24 });
    const items = d?.success ? d.data : [];
    cache.current[slug] = items;
    setCatItems(items);
    setLoading(false);
  }

  const activeCat = sections?.find((s) => s.slug === active);

  return (
    <div className="page">
      <TopBar />
      <SearchBox />
      <Banner items={banners} />

      {sections && sections.length > 0 && (
        <div className="cat-pills">
          <button className={`cat-pill${active === 'all' ? ' active' : ''}`}
            onClick={() => pickCat('all')}>Hammasi</button>
          {sections.map((s) => (
            <button key={s.slug} className={`cat-pill${active === s.slug ? ' active' : ''}`}
              onClick={() => pickCat(s.slug)}>{s.name} · {s.count}</button>
          ))}
        </div>
      )}

      {sections === null && <GridSkeleton count={4} className="products-grid" />}

      {sections?.length === 0 && (
        <div className="empty-state">
          <i className="fa-solid fa-box-open" />
          <p>Hozircha sotuvda mahsulot yo'q</p>
        </div>
      )}

      {loading && <GridSkeleton count={4} className="products-grid" />}

      {/* Tanlangan kategoriya */}
      {!loading && catItems && (
        catItems.length ? (
          <Section slug={active} name={activeCat?.name ?? active} items={catItems} />
        ) : (
          <div className="empty-state">
            <i className="fa-solid fa-box-open" />
            <p>Mahsulot topilmadi</p>
          </div>
        )
      )}

      {/* "Hammasi" — har kategoriyadan bir bo'lak */}
      {!loading && !catItems && sections?.map((s) => (
        <Section key={s.slug} slug={s.slug} name={s.name} items={s.items} />
      ))}

      <BottomNav />
    </div>
  );
}

function Section({ slug, name, items }) {
  return (
    <div className="cat-section">
      <div className="sec-header">
        <h2 className="sec-title">{name}</h2>
        <Link to={`/katalog?cat=${encodeURIComponent(slug)}`} className="see-all">
          Barchasi <i className="fa-solid fa-chevron-right fa-xs" />
        </Link>
      </div>
      <div className="products-grid">
        {items.map((p) => <ProductCard key={p.id} product={p} />)}
      </div>
    </div>
  );
}
