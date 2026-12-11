/**
 * Qidiruv maydoni va tushuvchi ro'yxat.
 *
 * Har bosilgan harfda so'rov ketmasin — 300 ms kutiladi. Sahifadan
 * boshqa joyga bosilsa ro'yxat yopiladi.
 */
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { fmtPrice, thumbs, onImgError, PLACEHOLDER } from '../lib/format.js';

export default function SearchBox() {
  const nav = useNavigate();
  const [q, setQ]         = useState('');
  const [items, setItems] = useState(null);   // null — hali qidirilmagan
  const wrap = useRef(null);

  // Kechikish bilan qidiruv
  useEffect(() => {
    const term = q.trim();
    if (!term) { setItems(null); return undefined; }

    const t = setTimeout(async () => {
      const d = await api.search(term);
      setItems(d?.success ? d.data.slice(0, 6) : []);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  // Tashqariga bosilsa yopamiz
  useEffect(() => {
    function onDoc(e) {
      if (wrap.current && !wrap.current.contains(e.target)) setItems(null);
    }
    document.addEventListener('click', onDoc);
    return () => document.removeEventListener('click', onDoc);
  }, []);

  return (
    <div className="search-wrap" ref={wrap}>
      <div className="search-box">
        <i className="fa-solid fa-magnifying-glass" />
        <input type="text" placeholder="Qidirish..." autoComplete="off"
          value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {items !== null && (
        <div className="search-dropdown">
          {items.length ? items.map((p) => (
            <div key={p.id} className="sdrop-item"
              onClick={() => nav(`/product/${encodeURIComponent(p.id)}`)}>
              <img src={thumbs(p)[0]} alt="" loading="lazy" decoding="async"
                onError={(e) => onImgError(e, PLACEHOLDER)} />
              <div className="sdrop-info">
                <p>{p.name.length > 35 ? `${p.name.slice(0, 35)}...` : p.name}</p>
                <span>{p.price_fmt || fmtPrice(p.price, p.currency)}</span>
              </div>
            </div>
          )) : (
            <div className="sdrop-item">
              <div className="sdrop-info"><p style={{ color: 'var(--muted)' }}>Hech narsa topilmadi</p></div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
