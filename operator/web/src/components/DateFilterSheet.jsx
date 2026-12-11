/**
 * Sana filtri.
 *
 * ── TAYYOR TUGMA DARHOL, QO'LDA TANLASH — "QO'LLASH" BILAN ───────
 *
 * Tayyor tugma ("Bugun", "Kecha") bosilishi bilan qo'llanadi: tanlov
 * to'liq, kutadigan narsa yo'q.
 *
 * Qo'lda tanlash esa ATAYLAB darhol qo'llanmaydi. Ikkita maydon bor;
 * birinchisi to'ldirilganda oraliq hali yarim bo'ladi. Har bosishda
 * so'rov ketsa, operator ikkinchi sanani terayotganda taxta bir necha
 * marta yangilanib, ekran miltillardi.
 */
import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck } from '@fortawesome/free-solid-svg-icons';
import Sheet from './Sheet';
import { DATE_PRESETS, fromDateInput, toDateInput } from '../config/board';

export default function DateFilterSheet({ open, filter, onClose, onApply }) {
  const [dan, setDan] = useState(toDateInput(filter.from));
  const [gacha, setGacha] = useState(toDateInput(filter.to));

  return (
    <Sheet open={open} title="Sana bo‘yicha filtr" onClose={onClose}>
      <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {DATE_PRESETS.map((p) => {
          const r = p.range();
          // Faol tugmani aniqlash: "Hammasi" — chegara umuman yo'q.
          const faol = (!r.from && !filter.from) || (
            r.from && filter.from
            && toDateInput(r.from) === toDateInput(filter.from)
            && toDateInput(r.to) === toDateInput(filter.to)
          );

          return (
            <button
              key={p.key}
              onClick={() => { onApply(r); onClose(); }}
              className="rounded-lg border py-2 text-sm font-medium"
              style={{
                borderColor: faol ? 'oklch(0.52 0.13 256)' : 'var(--border)',
                background: faol ? 'oklch(0.52 0.13 256 / 0.10)' : 'var(--surface-2)',
                color: faol ? 'oklch(0.52 0.13 256)' : 'var(--text)',
              }}
            >
              {faol && <FontAwesomeIcon icon={faCheck} className="mr-1.5 text-[10px]" />}
              {p.label}
            </button>
          );
        })}
      </div>

      <div className="border-t pt-4" style={{ borderColor: 'var(--border)' }}>
        <p className="mb-2 text-xs font-medium" style={{ color: 'var(--text-dim)' }}>
          Yoki o‘zingiz tanlang
        </p>
        <div className="mb-3 grid grid-cols-2 gap-2">
          <label className="block">
            <span className="mb-1 block text-[11px]" style={{ color: 'var(--text-dim)' }}>Dan</span>
            <input
              type="date"
              value={dan}
              onChange={(e) => setDan(e.target.value)}
              className="w-full rounded-lg border px-2 py-2 text-sm outline-none"
              style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text)' }}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[11px]" style={{ color: 'var(--text-dim)' }}>Gacha</span>
            <input
              type="date"
              value={gacha}
              onChange={(e) => setGacha(e.target.value)}
              className="w-full rounded-lg border px-2 py-2 text-sm outline-none"
              style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text)' }}
            />
          </label>
        </div>

        <button
          disabled={!dan && !gacha}
          onClick={() => {
            // Chegaralar MAHALLIY yarim tundan hisoblanadi — `fromDateInput`
            // ichida. Bu yerda `new Date(dan)` yozilsa, brauzer uni UTC
            // yarim tuni deb o'qib, O'zbekistonda kun besh soatga siljirdi.
            onApply({ from: fromDateInput(dan), to: fromDateInput(gacha, true) });
            onClose();
          }}
          className="w-full rounded-lg py-2.5 text-sm font-medium text-white disabled:opacity-50"
          style={{ background: 'oklch(0.52 0.13 256)' }}
        >
          Qo‘llash
        </button>
      </div>
    </Sheet>
  );
}
