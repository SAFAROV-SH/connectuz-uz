/**
 * Pastdan chiqadigan oyna (bottom sheet).
 *
 * Ochilish/yopilish animatsiyasi CSS da: element doim DOM da turadi,
 * `show` klassi qo'shilganda ko'tariladi. Shuning uchun yopilayotgan
 * paytdagi siljish ham ko'rinadi.
 */
import { useEffect, useState } from 'react';

export default function Sheet({ open, onClose, title, icon, children, actions, variant }) {
  // Birinchi chizishda `show` bo'lmasin — aks holda animatsiya
  // ko'rinmay, oyna joyida paydo bo'ladi
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!open) { setShown(false); return undefined; }
    const t = setTimeout(() => setShown(true), 10);
    return () => clearTimeout(t);
  }, [open]);

  // Oyna ochiq turganda orqadagi sahifa siljimasin
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  if (!open) return null;

  const cls = variant === 'detail' ? 'detail-sheet' : 'bsheet';

  return (
    <>
      <div className="overlay" onClick={onClose} />
      <div className={`${cls}${shown ? ' show' : ''}`}>
        <div className="sheet-handle" />
        <div className="sheet-header">
          <h3 className="sheet-title">
            {icon && <i className={icon} style={{ color: 'var(--blue)', marginRight: 8 }} />}
            {title}
          </h3>
          <button className="sheet-close" onClick={onClose} aria-label="Yopish">
            <i className="fa-solid fa-xmark" />
          </button>
        </div>
        {children}
        {actions && <div className="sheet-actions">{actions}</div>}
      </div>
    </>
  );
}
