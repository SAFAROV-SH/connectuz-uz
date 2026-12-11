/**
 * Pastdan chiqadigan oyna — sana filtri, ko'chirish va bekor qilish
 * uchun umumiy asos.
 *
 * ── NEGA PASTDAN ─────────────────────────────────────────────────
 *
 * Operator ko'pincha telefonda ishlaydi. Ekranning yuqori qismi bosh
 * barmoqqa yetmaydi, shuning uchun tanlov ro'yxati pastda turadi.
 * Kompyuterda ham xuddi shu oyna ishlatiladi: ikkita alohida
 * ko'rinishni saqlab yurishdan ko'ra, bitta yaxshi ishlagani afzal.
 */
import { useEffect } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faXmark } from '@fortawesome/free-solid-svg-icons';

export default function Sheet({ open, title, onClose, children }) {
  // Escape bilan yopilsin va oyna ochiq turganda orqa fon aylanmasin:
  // aks holda telefonda oynani aylantirmoqchi bo'lgan barmoq ostidagi
  // taxtani surib yuborardi.
  useEffect(() => {
    if (!open) return undefined;

    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);

    const oldingi = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', esc);
      document.body.style.overflow = oldingi;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      {/* Orqa fon — bosilsa yopiladi. */}
      <div
        className="fade-in absolute inset-0"
        style={{ background: 'oklch(0 0 0 / 0.45)' }}
        onClick={onClose}
      />

      <div
        className="sheet-up no-scrollbar relative max-h-[85vh] w-full overflow-y-auto rounded-t-2xl border sm:max-w-lg sm:rounded-2xl"
        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div
          className="sticky top-0 z-10 flex items-center justify-between border-b px-4 py-3"
          style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <h2 className="text-sm font-semibold">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Yopish"
            className="flex h-8 w-8 items-center justify-center rounded-lg"
            style={{ color: 'var(--text-dim)' }}
          >
            <FontAwesomeIcon icon={faXmark} />
          </button>
        </div>

        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}
