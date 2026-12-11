/**
 * Ko'chirish oynasi — sudramasdan ustun tanlash.
 *
 * TELEFONDA BU YAGONA YO'L: HTML5 drag & drop sensorli ekranda umuman
 * ishlamaydi (`dragstart` hodisasi tug'ilmaydi). Kompyuterda ham qoladi —
 * sudrash noqulay bo'lgan holatlar uchun (uzun ro'yxat, tor ekran).
 */
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faCheck } from '@fortawesome/free-solid-svg-icons';
import Sheet from './Sheet';
import { COLUMNS, columnOf, kochishNishonlari } from '../config/board';

export default function MoveSheet({ order, onClose, onPick }) {
  if (!order) return null;

  const hozirgi = columnOf(order);
  const nishon = kochishNishonlari(order);

  return (
    <Sheet open title={`${order.orderNumber} — qayerga ko‘chirilsin?`} onClose={onClose}>
      <div className="space-y-1.5">
        {COLUMNS.map((col) => {
          const shuYerda = col.key === hozirgi;
          const taqiq = shuYerda ? null : nishon[col.key];
          return (
            <button
              key={col.key}
              disabled={shuYerda || Boolean(taqiq)}
              onClick={() => onPick(col.key)}
              className="flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors disabled:opacity-50"
              style={{
                borderColor: shuYerda ? col.color : 'var(--border)',
                background: shuYerda
                  ? `color-mix(in oklch, ${col.color} 10%, transparent)`
                  : 'var(--surface-2)',
              }}
            >
              {/* Ustun rangi — taxtadagi bilan bir xil, ya'ni operator
                  ro'yxatdagi qatorni taxtadagi ustun bilan rang orqali
                  bog'laydi. */}
              <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: col.color }} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{col.title}</span>
                <span className="block truncate text-[11px]" style={{ color: 'var(--text-dim)' }}>
                  {/* Taqiqlangan bo'lsa — NEGA ekanini aytamiz, aks holda
                      operator o'chiq tugmaga qarab nima qilishni bilmasdi. */}
                  {taqiq || (hozirgi === 'canceled' ? `Tiklash · ${col.hint}` : col.hint)}
                </span>
              </span>
              {shuYerda && (
                <span className="shrink-0 text-xs font-medium" style={{ color: col.color }}>
                  <FontAwesomeIcon icon={faCheck} /> Hozir shu yerda
                </span>
              )}
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}
