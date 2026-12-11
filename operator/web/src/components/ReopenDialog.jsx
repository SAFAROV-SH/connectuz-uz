/**
 * Bekor qilingan buyurtmani tiklash — tasdiq oynasi.
 *
 * Tiklash oddiy ko'chirish emas: bekor qilish qaytargan ombor qoldig'i
 * QAYTA YECHILADI va promokod qayta band qilinadi. Karta sudrab
 * tashlanganda bu tasodifan ham bo'lishi mumkin, shuning uchun operator
 * nima bo'lishini ko'rib, tasdiqlaydi.
 */
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faRotateLeft, faSpinner } from '@fortawesome/free-solid-svg-icons';
import Sheet from './Sheet';
import { COLUMN_BY_KEY } from '../config/board';
import { money } from '../lib/format';

export default function ReopenDialog({ order, targetKey, onClose, onConfirm, yuborilmoqda, xato }) {
  if (!order || !targetKey) return null;
  const col = COLUMN_BY_KEY[targetKey];

  return (
    <Sheet open title={`${order.orderNumber} — tiklash`} onClose={onClose}>
      <p className="mb-3 text-sm">
        Buyurtma <b style={{ color: col.color }}>«{col.title}»</b> ustuniga tiklanadi.
      </p>

      <ul className="mb-3 space-y-1.5 rounded-lg px-3 py-2.5 text-xs" style={{ background: 'var(--surface-2)' }}>
        <li>• Ombordan mahsulot qayta yechiladi — yetmasa tiklanmaydi.</li>
        {order.promoCode && <li>• «{order.promoCode}» promokodi qayta band qilinadi.</li>}
        <li>• {targetKey === 'confirmed'
          ? 'Buyurtma tasdiqlangan holda yig‘ishga ketadi.'
          : 'Buyurtma qo‘ng‘iroq navbatiga tushadi — mijozga qo‘ng‘iroq qiling.'}</li>
        <li>• Mijozga avtomatik xabar bormaydi (do‘konda bunday xabar turi yo‘q).</li>
      </ul>

      {order.cancelReason && (
        <p className="mb-3 text-xs" style={{ color: 'var(--text-dim)' }}>
          Bekor qilish sababi edi: «{order.cancelReason}» · {money(order.finalAmount)}
        </p>
      )}

      {xato && (
        <p className="mb-3 rounded-lg px-3 py-2 text-xs" style={{ background: 'oklch(0.55 0.19 25 / 0.10)', color: 'oklch(0.55 0.19 25)' }}>
          {xato}
        </p>
      )}

      <div className="flex gap-2">
        <button
          onClick={onClose}
          disabled={yuborilmoqda}
          className="flex-1 rounded-lg border py-2.5 text-sm font-medium"
          style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
        >
          Bekor
        </button>
        <button
          onClick={onConfirm}
          disabled={yuborilmoqda}
          className="flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          style={{ background: col.color }}
        >
          <FontAwesomeIcon icon={yuborilmoqda ? faSpinner : faRotateLeft} spin={yuborilmoqda} />
          Tiklash
        </button>
      </div>
    </Sheet>
  );
}
