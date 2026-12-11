/**
 * Yulduzcha bahosi — ko'rsatish va TANLASH uchun bitta komponent.
 *
 * Nega bitta: sharh kartasidagi baho bilan forma ichida tanlanadigan baho
 * bir xil ko'rinishi kerak. Ikki alohida komponentda ular vaqt o'tib
 * bir-biridan uzoqlashardi (o'lcham, rang, oraliq).
 *
 * TANLASH rejimi haqiqiy `radio` guruhidan qurilgan, `div` lardan emas:
 * shu tufayli klaviatura (← →), `Tab` va ekran o'quvchi hech qanday
 * qo'shimcha kodsiz ishlaydi. Sichqoncha bilan olib borilganda ko'rinish
 * o'zgaradi, lekin qiymat faqat BOSILGANDA yoziladi.
 */
import { useState } from 'react';
import { Star } from 'lucide-react';

const LABELS = {
  1: 'Juda yomon',
  2: 'Yomon',
  3: "O'rtacha",
  4: 'Yaxshi',
  5: 'Ajoyib',
};

/** Faqat ko'rsatish uchun. */
export function Stars({ value = 0, size = 14, showValue = false }) {
  const n = Math.round(Number(value) || 0);
  return (
    <span className="stars" role="img" aria-label={`5 dan ${n}`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          size={size}
          className={i <= n ? 'st on' : 'st'}
          fill={i <= n ? 'currentColor' : 'none'}
          strokeWidth={2}
        />
      ))}
      {showValue && <span className="stars-v">{Number(value).toFixed(1)}</span>}
    </span>
  );
}

/** Tanlash uchun. `value` 0 bo'lsa hech narsa tanlanmagan. */
export function StarPicker({ value = 0, onChange, name = 'rating' }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;

  return (
    <div className="star-pick">
      <div className="star-pick-row" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((i) => (
          <label key={i} className={`star-btn ${i <= shown ? 'on' : ''}`} onMouseEnter={() => setHover(i)}>
            <input
              type="radio" name={name} value={i} checked={value === i}
              onChange={() => onChange(i)} className="sr-only"
            />
            <Star size={30} fill={i <= shown ? 'currentColor' : 'none'} strokeWidth={1.8} />
            <span className="sr-only">{LABELS[i]}</span>
          </label>
        ))}
      </div>
      {/* Matnli izoh: "4 yulduzcha" nimani anglatishini aytadi va
          tanlanmagan holat ochiq ko'rinadi. */}
      <span className={`star-pick-label ${shown ? 'on' : ''}`}>
        {shown ? `${shown} — ${LABELS[shown]}` : 'Baho tanlanmagan'}
      </span>
    </div>
  );
}
