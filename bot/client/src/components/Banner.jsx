/**
 * Bosh sahifadagi banner karuseli.
 *
 * Bannerlar do'konning O'Z jadvalida (`bot_banners`), admin
 * bo'limidan boshqariladi. Bittasi bo'lsa strelka va nuqtalar
 * ko'rinmaydi, avtomatik aylanish ham to'xtaydi.
 */
import { useEffect, useRef, useState } from 'react';

export default function Banner({ items }) {
  const [idx, setIdx] = useState(0);
  const [hidden, setHidden] = useState({});   // yuklanmagan rasmlar
  const touchX = useRef(0);

  const slides = (items ?? []).filter((b) => !hidden[b.id]);
  const total  = slides.length;

  // Avtomatik aylanish — har 4 soniyada
  useEffect(() => {
    if (total <= 1) return undefined;
    const t = setInterval(() => setIdx((i) => (i + 1) % total), 4000);
    return () => clearInterval(t);
  }, [total, idx]);

  // Banner o'chib ketsa indeks chegaradan chiqib qolmasin
  useEffect(() => { if (idx >= total) setIdx(0); }, [total, idx]);

  if (!total) return null;

  const move = (dir) => setIdx((i) => (i + dir + total) % total);

  return (
    <div className="banner-wrap"
      onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 40) move(dx < 0 ? 1 : -1);
      }}>
      <div className="banner-track">
        <div className="banner-slider" style={{ transform: `translateX(-${idx * 100}%)` }}>
          {slides.map((b) => (
            <div key={b.id} className="banner-slide"
              onClick={() => { if (b.link) window.location.href = b.link; }}>
              <img src={b.image_url} alt="Banner" loading="lazy"
                onError={() => setHidden((h) => ({ ...h, [b.id]: true }))} />
            </div>
          ))}
        </div>

        {total > 1 && (
          <>
            <button className="banner-prev" onClick={() => move(-1)}>
              <i className="fa-solid fa-chevron-left" />
            </button>
            <button className="banner-next" onClick={() => move(1)}>
              <i className="fa-solid fa-chevron-right" />
            </button>
          </>
        )}
      </div>

      {total > 1 && (
        <div className="banner-dots">
          {slides.map((b, i) => (
            <button key={b.id} className={`bdot${i === idx ? ' active' : ''}`}
              onClick={() => setIdx(i)} aria-label={`Banner ${i + 1}`} />
          ))}
        </div>
      )}
    </div>
  );
}
