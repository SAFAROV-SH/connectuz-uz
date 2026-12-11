import { Bell, BellOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { cn } from '../lib/utils';
import { notify } from '../lib/notify';

/** Bildirishnomani yoqish/o'chirish tugmasi (headerda turadi) */
export function NotifyBell({ on, onToggle }) {
  return (
    <button
      className={cn('btn-icon relative', on && 'text-brand-500')}
      onClick={onToggle}
      title={on ? 'Bildirishnomalar yoqilgan' : 'Bildirishnomalarni yoqish'}
      aria-label={on ? 'Bildirishnomalarni o‘chirish' : 'Bildirishnomalarni yoqish'}
    >
      {on ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
      {on && (
        <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-emerald-500" />
      )}
    </button>
  );
}

/** Faqat shu holatlar bildiriladi — qolganlari shovqin bo'lardi */
export const NOTIFIED = new Set(['Sotildi', 'Band qilingan', 'Tasdiqlandi', 'Rad etildi']);

const WORDING = {
  Sotildi: { title: 'Mahsulot sotildi', verb: 'sotildi', icon: '✅' },
  'Band qilingan': { title: 'Mahsulot band qilindi', verb: 'band qilindi', icon: '⏳' },
  // Hamkor arizasi moderatsiyadan o'tganda
  Tasdiqlandi: { title: 'Mahsulot tasdiqlandi', verb: 'tasdiqlandi va sotuvga qo‘shildi', icon: '🎉' },
  'Rad etildi': { title: 'Ariza rad etildi', verb: 'rad etildi', icon: '⛔' },
};

/**
 * Voqeani ovoz + brauzer bildirishnomasi + ilova ichidagi toast bilan
 * e'lon qiladi. `suffix` — adminlar uchun hamkor nomi kabi qo'shimcha.
 */
export function announce(event, suffix = '') {
  const w = WORDING[event.status];
  if (!w) return;

  const name = event.prod_name || event.detail || 'Mahsulot';
  const body = suffix ? `${name} — ${suffix}` : name;

  notify(w.title, body, `product-${event.product_id}-${event.id}`);
  toast(`${w.icon}  ${name} ${w.verb}`, { duration: 6000 });
}
