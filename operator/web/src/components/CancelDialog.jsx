/**
 * Bekor qilish sababini so'raydigan oyna.
 *
 * ── SABABSIZ O'TMAYDI ────────────────────────────────────────────
 *
 * Sabab majburiy — buni backend ham talab qiladi. Bu qat'iylik ataylab:
 * sababsiz bekor qilingan buyurtma keyinchalik hech kimga hech narsa
 * demaydi. "Nega bu mijoz ketdi?" degan savolga javob aynan shu maydonda
 * qoladi, shuning uchun uni bo'sh qoldirib bo'lmaydi.
 *
 * Tayyor sabablar ro'yxati bor: operator har safar qo'lda yozmasin va
 * hisobotda bir xil sabab turlicha yozilmasin.
 */
import { useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBan, faSpinner } from '@fortawesome/free-solid-svg-icons';
import Sheet from './Sheet';
import { CANCEL_REASONS, NO_ANSWER_REASON, bekorgaTayyor, urinishlar } from '../config/board';

export default function CancelDialog({ order, onClose, onConfirm, yuborilmoqda, xato }) {
  /**
   * Uchala urinish ham natijasiz tugagan bo'lsa, sabab OLDINDAN
   * tanlangan bo'ladi.
   *
   * Bu eng ko'p uchraydigan bekor qilish va uning sababi allaqachon
   * ma'lum — tizimning o'zi uchta urinishni sanab turgan edi. Operatorni
   * uni qayta tanlashga majburlash ortiqcha ish, va u har safar boshqa
   * matn yozsa hisobotda bitta holat bir nechta sabab bo'lib ko'rinardi.
   *
   * Komponent `key` bilan qayta yaratiladi (`Board`), shuning uchun
   * boshlang'ich qiymat har buyurtma uchun qaytadan hisoblanadi.
   */
  const [sabab, setSabab] = useState(() => (bekorgaTayyor(order) ? NO_ANSWER_REASON : ''));
  const [boshqa, setBoshqa] = useState('');

  // Tanlangan tayyor sabab yoki qo'lda yozilgani.
  const yakuniy = (sabab === '__other__' ? boshqa : sabab).trim();

  if (!order) return null;

  // Rejaga oid sabab ro'yxatning BOSHIDA turadi — u eng ko'p
  // bosiladigani, ya'ni qidirib o'tirilmasin.
  const sabablar = bekorgaTayyor(order)
    ? [NO_ANSWER_REASON, ...CANCEL_REASONS]
    : CANCEL_REASONS;

  return (
    <Sheet open title={`${order.orderNumber} — bekor qilish`} onClose={onClose}>
      <p className="mb-3 text-xs" style={{ color: 'var(--text-dim)' }}>
        Sababni tanlang. U mijozning bildirishnomasiga va hisobotga tushadi.
      </p>

      {bekorgaTayyor(order) && (
        <p
          className="mb-3 rounded-lg px-3 py-2 text-xs"
          style={{ background: 'oklch(0.55 0.19 25 / 0.10)', color: 'oklch(0.55 0.19 25)' }}
        >
          Bu buyurtmaga {urinishlar(order)} marta qo‘ng‘iroq qilingan va javob bo‘lmagan.
          Bekor qilinsa ombor qoldig‘i qaytadi, promokod tiklanadi va mijozga bildirishnoma ketadi.
        </p>
      )}

      {/* Tasdiqlangan yoki yo'lga chiqqan buyurtma — bekor qilish uning
          holatini yopadi, lekin jismonan jo'natilgan posilkani qaytarmaydi. */}
      {order.confirmationStatus === 'confirmed' && (
        <p
          className="mb-3 rounded-lg px-3 py-2 text-xs"
          style={{ background: 'oklch(0.70 0.13 70 / 0.12)', color: 'oklch(0.50 0.12 70)' }}
        >
          {order.harakatda
            ? 'Bu buyurtma yig‘ishga yoki yo‘lga chiqqan. Bekor qilinsa qoldiq qaytadi va mijozga xabar ketadi — lekin posilkani ombor/tashuvchidan alohida qaytarib olish kerak.'
            : 'Bu buyurtma tasdiqlangan edi. Bekor qilinsa ombor qoldig‘i qaytadi, promokod tiklanadi va mijozga bildirishnoma ketadi.'}
        </p>
      )}

      <div className="mb-3 space-y-1.5">
        {sabablar.map((r) => (
          <label
            key={r}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 text-sm"
            style={{
              borderColor: sabab === r ? 'oklch(0.55 0.19 25)' : 'var(--border)',
              background: sabab === r ? 'oklch(0.55 0.19 25 / 0.08)' : 'var(--surface-2)',
            }}
          >
            <input
              type="radio"
              name="sabab"
              checked={sabab === r}
              onChange={() => setSabab(r)}
              className="accent-red-600"
            />
            {r}
          </label>
        ))}

        <label
          className="flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 text-sm"
          style={{
            borderColor: sabab === '__other__' ? 'oklch(0.55 0.19 25)' : 'var(--border)',
            background: sabab === '__other__' ? 'oklch(0.55 0.19 25 / 0.08)' : 'var(--surface-2)',
          }}
        >
          <input
            type="radio"
            name="sabab"
            checked={sabab === '__other__'}
            onChange={() => setSabab('__other__')}
            className="accent-red-600"
          />
          Boshqa sabab
        </label>

        {sabab === '__other__' && (
          <textarea
            value={boshqa}
            onChange={(e) => setBoshqa(e.target.value)}
            rows={2}
            autoFocus
            placeholder="Sababni yozing"
            className="w-full rounded-lg border p-2.5 text-sm outline-none"
            style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text)' }}
          />
        )}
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
          Bekor qilish
        </button>
        <button
          disabled={!yakuniy || yuborilmoqda}
          onClick={() => onConfirm(yakuniy)}
          className="flex-1 rounded-lg py-2.5 text-sm font-medium text-white disabled:opacity-50"
          style={{ background: 'oklch(0.55 0.19 25)' }}
        >
          {yuborilmoqda
            ? <FontAwesomeIcon icon={faSpinner} spin />
            : <><FontAwesomeIcon icon={faBan} className="mr-1.5" />Tasdiqlash</>}
        </button>
      </div>
    </Sheet>
  );
}
