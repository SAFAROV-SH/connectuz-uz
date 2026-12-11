/**
 * Mijozning buyurtmalar tarixi — CRM buyurtma oynasida.
 *
 * Operator qo'ng'iroqdan oldin bilishi kerak: bu mijoz avval zakaz
 * olganmi, yoki har safar bekor qiladimi. Support yozishmasidagi
 * buyurtmalar qatori bilan bir xil ma'no, lekin to'liqroq: tarkib,
 * sana va bekor qilish sababi ham ko'rinadi.
 *
 * 4 tadan ochiladi — odatda oxirgi bir-ikkitasi kerak, qolgani "Yana".
 */
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faChevronDown, faCircleCheck, faClockRotateLeft, faSpinner, faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import { HISTORY_PAGE, useCustomerOrders } from '../hooks/useBoard';
import { DELIVERY_TYPES, orderStatus } from '../config/board';
import { dateTime, money } from '../lib/format';

const YASHIL = 'oklch(0.55 0.13 155)';

/** Tarkib: `JBL Tune 310 ×2, AirPods +1 ta`. */
function tarkib(products) {
  const [birinchi, ikkinchi, ...qolgan] = products;
  return [birinchi, ikkinchi]
    .filter(Boolean)
    .map((p) => `${p.title}${p.count > 1 ? ` ×${p.count}` : ''}`)
    .join(', ') + (qolgan.length ? ` +${qolgan.length} ta` : '');
}

function Buyurtma({ o, joriy }) {
  const s = orderStatus(o.status);
  const delivery = DELIVERY_TYPES[o.deliveryType];
  const rasmlar = o.products.filter((p) => p.image).slice(0, 3);

  return (
    <div
      className="rounded-lg border p-2.5"
      style={{
        borderColor: joriy ? 'var(--col, var(--border))' : 'var(--border)',
        background: 'var(--surface)',
      }}
    >
      <div className="flex items-center gap-2">
        <span className="font-mono text-[12px] font-bold">{o.orderNumber}</span>
        {joriy && (
          <span
            className="rounded px-1.5 py-px text-[9.5px] font-semibold"
            style={{ background: 'var(--surface-2)', color: 'var(--text-dim)' }}
          >
            shu buyurtma
          </span>
        )}
        <span
          className="ml-auto shrink-0 rounded px-1.5 py-0.5 text-[10.5px] font-semibold"
          style={{ background: `color-mix(in oklch, ${s.color} 14%, transparent)`, color: s.color }}
        >
          {s.label}
        </span>
      </div>

      {o.products.length > 0 && (
        <div className="mt-1.5 flex items-center gap-2">
          {rasmlar.length > 0 && (
            <div className="flex shrink-0 -space-x-2">
              {rasmlar.map((p, i) => (
                <img
                  key={i}
                  src={p.image}
                  alt=""
                  loading="lazy"
                  className="h-7 w-7 rounded-md border object-cover"
                  style={{ borderColor: 'var(--surface)', background: 'var(--surface-2)' }}
                />
              ))}
            </div>
          )}
          <p className="min-w-0 truncate text-[12px]">{tarkib(o.products)}</p>
        </div>
      )}

      <div className="mt-1.5 flex items-center gap-1.5 text-[10.5px]" style={{ color: 'var(--text-dim)' }}>
        <span>{dateTime(o.createdAt)}</span>
        {delivery && (
          <>
            <span>·</span>
            <span style={{ color: delivery.color }}>{delivery.label}</span>
          </>
        )}
        <span className="ml-auto text-[12px] font-bold" style={{ color: 'var(--text)' }}>
          {money(o.finalAmount)}
        </span>
      </div>

      {o.status === 'canceled' && o.cancelReason && (
        <p className="mt-1 text-[10.5px] leading-snug" style={{ color: 'oklch(0.55 0.19 25)' }}>
          {o.cancelReason}
        </p>
      )}
    </div>
  );
}

export default function CustomerOrders({ userId, currentId }) {
  const q = useCustomerOrders(userId);

  // Mijozi o'chirilgan buyurtma — tarixni bog'laydigan narsa yo'q.
  if (!userId) return null;

  const sahifalar = q.data?.pages || [];
  const royxat = sahifalar.flatMap((p) => p.data);
  const meta = sahifalar[0]?.meta;
  const qolgan = meta ? meta.total - royxat.length : 0;

  return (
    <div className="mb-4 rounded-xl border p-3" style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}>
      <div className="mb-2 flex items-center gap-2">
        <FontAwesomeIcon icon={faClockRotateLeft} className="text-[11px]" style={{ color: 'var(--text-dim)' }} />
        <p className="text-[11px] font-semibold" style={{ color: 'var(--text-dim)' }}>
          Buyurtmalar tarixi{meta ? ` (${meta.total})` : ''}
        </p>
        {meta && (
          <span
            className="ml-auto flex items-center gap-1 rounded px-1.5 py-0.5 text-[10.5px] font-semibold"
            style={{ background: `color-mix(in oklch, ${YASHIL} 14%, transparent)`, color: YASHIL }}
          >
            <FontAwesomeIcon icon={faCircleCheck} className="text-[9px]" />
            Muvaffaqiyatli: {meta.success} ta
          </span>
        )}
      </div>

      {q.isLoading && (
        <p className="flex items-center justify-center gap-2 py-4 text-[12px]" style={{ color: 'var(--text-dim)' }}>
          <FontAwesomeIcon icon={faSpinner} spin /> Yuklanmoqda…
        </p>
      )}

      {q.isError && !royxat.length && (
        <p className="flex items-center gap-2 py-2 text-[12px]" style={{ color: 'oklch(0.55 0.19 25)' }}>
          <FontAwesomeIcon icon={faTriangleExclamation} /> {q.error.message}
        </p>
      )}

      {royxat.length > 0 && (
        <div className="space-y-1.5">
          {royxat.map((o) => <Buyurtma key={o._id} o={o} joriy={o._id === currentId} />)}
        </div>
      )}

      {q.hasNextPage && (
        <button
          onClick={() => q.fetchNextPage()}
          disabled={q.isFetchingNextPage}
          className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border py-2 text-[12px] font-medium disabled:opacity-60"
          style={{ borderColor: 'var(--border)', background: 'var(--surface)', color: 'var(--text)' }}
        >
          <FontAwesomeIcon
            icon={q.isFetchingNextPage ? faSpinner : faChevronDown}
            spin={q.isFetchingNextPage}
            className="text-[10px]"
          />
          Yana {Math.min(HISTORY_PAGE, qolgan)} ta
          <span style={{ color: 'var(--text-dim)' }}>· qolgan {qolgan}</span>
        </button>
      )}
    </div>
  );
}
