/**
 * "Javob bermadi" — urinishni yozib qo'yadigan oyna.
 *
 * ── BIR BOSISHDA TUGAYDI ─────────────────────────────────────────
 *
 * Tayyor izohga bosilishi bilan urinish yoziladi — alohida "Tasdiqlash"
 * tugmasi YO'Q. Bu ataylab: operator kuniga o'nlab qo'ng'iroq qiladi va
 * har birida ikkita tugma bosish ishni ikki barobar sekinlashtirardi.
 * Natijada u izohni umuman yozmay, kartani sudrab qo'ya boshlardi va
 * tarix bo'sh qolardi.
 *
 * ── KEYINGI BOSQICHNI OYNА AYTMAYDI ──────────────────────────────
 *
 * Qaysi ustunga o'tishi va keyingi qo'ng'iroq qachon bo'lishi SERVERDA
 * hisoblanadi (`CALLBACK_PLAN`). Bu yerda u faqat eslatma sifatida
 * ko'rsatiladi — ustun izohidan o'qib, ya'ni reja ikki joyda
 * yozilmaydi.
 */
import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCommentDots, faPhoneSlash, faSpinner } from '@fortawesome/free-solid-svg-icons';
import Sheet from './Sheet';
import {
  COLUMNS, COLUMN_BY_KEY, MAX_ATTEMPTS, NO_ANSWER_NOTES, columnOf, urinishlar,
} from '../config/board';
import { customerName, phone as fmtPhone, customerPhone } from '../lib/format';

export default function NoAnswerDialog({ order, onClose, onConfirm, yuborilmoqda, xato }) {
  const [matn, setMatn] = useState('');

  if (!order) return null;

  const urinish = urinishlar(order);
  const keyingi = Math.min(urinish + 1, MAX_ATTEMPTS);

  // Keyingi ustun — ro'yxatdagi tartib bo'yicha. Server ham aynan shu
  // rejaga amal qiladi, bu yerda esa u FAQAT ko'rsatiladi.
  const keyingiCol = COLUMNS.find((c) => c.attempt === keyingi);
  const hozirgi = COLUMN_BY_KEY[columnOf(order)];
  const tel = customerPhone(order);

  const yubor = (note) => {
    if (yuborilmoqda) return;
    onConfirm(note || null);
  };

  return (
    <Sheet open title={`${order.orderNumber} — javob bo‘lmadi`} onClose={onClose}>
      <div
        className="mb-3 rounded-xl border p-3"
        style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}
      >
        <p className="text-sm font-medium">{customerName(order)}</p>
        {tel && (
          <p className="text-[12px]" style={{ color: 'var(--text-dim)' }}>{fmtPhone(tel)}</p>
        )}
        <p className="mt-2 text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
          {keyingi}-urinish yoziladi
          {keyingiCol && hozirgi?.key !== keyingiCol.key && (
            <>
              {' · karta '}
              <b style={{ color: keyingiCol.color }}>{keyingiCol.title}</b>
              {' ga o‘tadi'}
            </>
          )}
        </p>
        {keyingiCol && (
          <p className="mt-0.5 text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
            {keyingiCol.hint}
          </p>
        )}
      </div>

      <p className="mb-2 text-xs font-semibold" style={{ color: 'var(--text-dim)' }}>
        Nima bo‘ldi? — bosing, urinish darhol yoziladi
      </p>

      <div className="mb-3 space-y-1.5">
        {NO_ANSWER_NOTES.map((n) => (
          <button
            key={n}
            disabled={yuborilmoqda}
            onClick={() => yubor(n)}
            className="flex w-full items-center gap-2.5 rounded-xl border p-2.5 text-left text-sm disabled:opacity-50"
            style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}
          >
            <FontAwesomeIcon icon={faPhoneSlash} className="text-[11px]" style={{ color: 'var(--text-dim)' }} />
            {n}
          </button>
        ))}
      </div>

      {/* Erkin izoh — tayyor variantlar yetmaganda. Enter bilan ham
          yuboriladi: matn yozilgach sichqonchaga uzanish ortiqcha. */}
      <div className="mb-3 flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <FontAwesomeIcon
            icon={faCommentDots}
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px]"
            style={{ color: 'var(--text-dim)' }}
          />
          <input
            value={matn}
            onChange={(e) => setMatn(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && matn.trim()) yubor(matn.trim()); }}
            placeholder="Boshqa izoh…"
            maxLength={500}
            className="w-full rounded-lg border py-2 pl-8 pr-3 text-sm outline-none"
            style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text)' }}
          />
        </div>
        <button
          disabled={!matn.trim() || yuborilmoqda}
          onClick={() => yubor(matn.trim())}
          className="shrink-0 rounded-lg px-3 py-2 text-sm font-medium text-white disabled:opacity-40"
          style={{ background: 'oklch(0.52 0.13 256)' }}
        >
          Yozish
        </button>
      </div>

      {xato && (
        <p
          className="mb-3 rounded-lg px-3 py-2 text-xs"
          style={{ background: 'oklch(0.55 0.19 25 / 0.12)', color: 'oklch(0.55 0.19 25)' }}
        >
          {xato}
        </p>
      )}

      <div className="flex gap-2">
        <button
          onClick={onClose}
          className="flex-1 rounded-lg border py-2.5 text-sm font-medium"
          style={{ borderColor: 'var(--border)' }}
        >
          Yopish
        </button>
        {/* Izohsiz yozish ham qoldirilgan: shoshilinch paytda operator
            izoh tanlab o'tirmasin — urinishning O'ZI yozilgani bo'sh
            qolgandan yaxshiroq. */}
        <button
          disabled={yuborilmoqda}
          onClick={() => yubor(null)}
          className="flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium text-white disabled:opacity-60"
          style={{ background: 'oklch(0.52 0.13 256)' }}
        >
          <FontAwesomeIcon icon={yuborilmoqda ? faSpinner : faPhoneSlash} spin={yuborilmoqda} className="text-xs" />
          Izohsiz yozish
        </button>
      </div>
    </Sheet>
  );
}
