/**
 * Mahsulot tanlash oynasi.
 *
 * ── VARIANT ALOHIDA QATOR ────────────────────────────────────────
 *
 * Mahsulot emas, VARIANT tanlanadi: narx ham, qoldiq ham variantda
 * turadi ("Oq / N300" — 88 dona, "Qora / R03" — 98 dona). Avval
 * mahsulotni tanlab, keyin variantni so'rash ikkinchi qadam bo'lardi
 * va operator ko'pincha birinchi variantni bosib ketardi.
 *
 * ── QOLDIQ RO'YXATDA KO'RINADI ───────────────────────────────────
 *
 * Qoldiq yo'q variant tanlanmaydi. Uni yashirib bo'lmaydi: operator
 * mijozga "yo'q ekan" deb ayta olishi uchun mahsulot ro'yxatda
 * turishi, lekin bosilmasligi kerak.
 */
import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBoxOpen, faMagnifyingGlass, faSpinner, faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import Sheet from './Sheet';
import { useProductSearch } from '../hooks/useNewOrder';
import { money, number } from '../lib/format';

/** Variantning nomi: rang va model bo'lmasa — mahsulotning o'zi. */
export const variantNomi = (v) =>
  [v.colorLabel, v.modelLabel].filter(Boolean).join(' · ') || 'Yagona variant';

function VariantQatori({ p, v, onPick }) {
  const yoq = (v.stock ?? 0) <= 0;
  const kam = !yoq && v.stock <= 3;

  return (
    <button
      disabled={yoq}
      onClick={() => onPick(p, v)}
      className="flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors disabled:cursor-not-allowed"
      style={{
        borderColor: 'var(--border)',
        opacity: yoq ? 0.45 : 1,
      }}
    >
      <span className="min-w-0 flex-1 truncate text-[12px]">{variantNomi(v)}</span>
      <span className="shrink-0 text-[12px] font-semibold">{money(v.price)}</span>
      <span
        className="shrink-0 text-[11px]"
        style={{ color: yoq || kam ? 'oklch(0.55 0.19 25)' : 'var(--text-dim)' }}
      >
        {yoq ? 'qoldiq yo‘q' : `${number(v.stock)} dona`}
      </span>
    </button>
  );
}

export default function ProductPicker({ open, onClose, onPick }) {
  const [q, setQ] = useState('');
  const { data, isLoading, isFetching, error } = useProductSearch(q, open);
  const royxat = data?.data || [];

  return (
    <Sheet open={open} title="Mahsulot qo‘shish" onClose={onClose}>
      {/* Qidiruv — Enter kutilmaydi, yozgan sari qidiradi. */}
      <div
        className="mb-3 flex items-center gap-2 rounded-lg border px-2.5 py-1.5"
        style={{ borderColor: 'var(--border)' }}
      >
        <FontAwesomeIcon
          icon={isFetching ? faSpinner : faMagnifyingGlass}
          spin={isFetching}
          className="text-xs"
          style={{ color: 'var(--text-dim)' }}
        />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Nomi bo‘yicha qidirish"
          className="w-full bg-transparent text-sm outline-none"
        />
      </div>

      {error ? (
        <p className="py-6 text-center text-sm" style={{ color: 'oklch(0.55 0.19 25)' }}>
          <FontAwesomeIcon icon={faTriangleExclamation} className="mr-1.5" />
          {error.message}
        </p>
      ) : isLoading ? (
        <p className="py-6 text-center">
          <FontAwesomeIcon icon={faSpinner} spin style={{ color: 'var(--text-dim)' }} />
        </p>
      ) : !royxat.length ? (
        <p className="py-6 text-center text-sm" style={{ color: 'var(--text-dim)' }}>
          <FontAwesomeIcon icon={faBoxOpen} className="mr-1.5" />
          {q.trim() ? 'Bunday mahsulot topilmadi' : 'Mahsulot yo‘q'}
        </p>
      ) : (
        <div className="space-y-3">
          {royxat.map((p) => (
            <div key={p._id}>
              <div className="mb-1.5 flex items-start gap-2.5">
                {p.image ? (
                  <img
                    src={p.image} alt=""
                    className="h-10 w-10 shrink-0 rounded-lg object-cover"
                    style={{ background: 'var(--surface-2)' }}
                    loading="lazy"
                  />
                ) : (
                  <div className="h-10 w-10 shrink-0 rounded-lg" style={{ background: 'var(--surface-2)' }} />
                )}
                <p className="min-w-0 flex-1 text-[13px] leading-tight">{p.title}</p>
              </div>
              <div className="ml-[50px] space-y-1">
                {p.variants.map((v, i) => (
                  <VariantQatori key={`${v.colorLabel}-${v.modelLabel}-${i}`} p={p} v={v} onPick={onPick} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}
