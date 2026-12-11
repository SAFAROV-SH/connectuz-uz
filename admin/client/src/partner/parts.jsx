import { Check, Undo2, Lock, Store } from 'lucide-react';
import { Spinner, StatusOverlay, ImageScrim } from '../components/ui';
import { cn, money } from '../lib/utils';

/** Sanoq kartochkasi — mahsulotlar soni kabi ko'rsatkichlar uchun */
export function StatCard({ icon: Icon, label, value, tone = 'slate' }) {
  const tones = {
    slate: 'bg-slate-500/10 text-slate-500',
    brand: 'bg-brand-500/10 text-brand-500',
    amber: 'bg-amber-500/10 text-amber-500',
    emerald: 'bg-emerald-500/10 text-emerald-500',
  };
  return (
    <div className="card flex items-center gap-3 p-4">
      <span className={cn('grid h-11 w-11 shrink-0 place-items-center rounded-xl', tones[tone])}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs font-semibold uppercase tracking-wide muted">{label}</p>
        <p className="text-xl font-bold tabular">{value}</p>
      </div>
    </div>
  );
}

/**
 * Pul kartochkasi. `accent` — "olishim kerak" kabi asosiy ko'rsatkich uchun:
 * hamkor kabinetga aynan shu raqamni ko'rish uchun kiradi.
 */
export function MoneyCard({ icon: Icon, label, value, hint, accent = false, done = false }) {
  return (
    <div className={cn(
      'card p-4',
      accent && !done && 'border-brand-500/40 bg-brand-500/5',
      accent && done && 'border-emerald-500/40 bg-emerald-500/5',
    )}
    >
      <div className="flex items-center gap-2">
        <Icon className={cn('h-4 w-4', accent ? (done ? 'text-emerald-500' : 'text-brand-500') : 'muted')} />
        <p className="text-xs font-semibold uppercase tracking-wide muted">{label}</p>
      </div>
      <p className={cn(
        'mt-2 text-2xl font-bold tabular',
        accent && (done ? 'text-emerald-500' : 'text-brand-500'),
      )}
      >
        {money(value)}
      </p>
      {hint && <p className="mt-1 text-xs muted">{hint}</p>}
    </div>
  );
}

export const prodMeta = (p) =>
  [p.id, p.condition, p.battery ? `${p.battery}%` : null, p.region].filter(Boolean).join(' · ');

/**
 * Mahsulot kartochkasi.
 * `payout` — hamkorning shu qurilma uchun oladigan summasi. Sotuv narxi
 * server tomonidan umuman yuborilmaydi.
 */
export function ProductCard({ product: p, onSold, onUnsold, busy = false }) {
  const selfSold = Boolean(p.self_sold);

  return (
    <div className="card flex flex-col overflow-hidden transition hover:shadow-lift">
      {/* Rasm maydoni qat'iy 4:3 — balandlik kartochkadan olinadi, rasmdan emas.
          `absolute` bo'lmasa uzun rasm flex-item'ning min-height'ini kerib
          yuboradi va kartochka cho'zilib ketadi. */}
      <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden surface-2">
        {p.image ? (
          <img src={p.image} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <span className="absolute inset-0 grid place-items-center text-5xl">{p.emoji ?? '📱'}</span>
        )}
        {/* Yorliqlar rasm ustida — o'qilishi uchun to'q fon va yengil qorayish */}
        <ImageScrim />
        <span className="absolute left-2 top-2">
          <StatusOverlay status={p.status} />
        </span>
        {selfSold && (
          <span className="badge absolute right-2 top-2 bg-slate-900/85 text-white shadow-md ring-1 ring-black/15">
            <Store className="h-3 w-3" /> O‘zim sotdim
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-3">
        <p className="truncate text-sm font-semibold" title={p.name}>{p.name}</p>
        <p className="mt-0.5 truncate text-xs muted">{prodMeta(p)}</p>

        <div className="mt-2.5 flex items-end justify-between gap-2 border-t pt-2.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide muted">
            Narxi
          </span>
          <span className="font-bold tabular text-brand-500">{money(p.payout, p.currency)}</span>
        </div>

        {p.sold_uz && <p className="mt-1.5 text-[11px] muted">Sotilgan: {p.sold_uz}</p>}

        {/* Hamkor mahsulotni o'z kanali orqali sotsa shu yerdan belgilaydi */}
        {(onSold || onUnsold) && (
          <div className="mt-auto pt-3">
            {p.status === 'Sotuvda' && (
              <button className="btn-ghost btn-sm w-full" disabled={busy} onClick={() => onSold?.(p)}>
                {busy ? <Spinner /> : <Check className="h-3.5 w-3.5" />} Sotildi deb belgilash
              </button>
            )}
            {p.status === 'Sotildi' && selfSold && (
              <button className="btn-ghost btn-sm w-full" disabled={busy} onClick={() => onUnsold?.(p)}>
                {busy ? <Spinner /> : <Undo2 className="h-3.5 w-3.5" />} Sotuvga qaytarish
              </button>
            )}
            {p.status === 'Sotildi' && !selfSold && (
              <p className="flex items-center justify-center gap-1.5 rounded-xl surface-2 py-1.5 text-[11px] muted">
                <Lock className="h-3 w-3" /> Connect Mobile orqali sotilgan
              </p>
            )}
            {p.status === 'Band qilingan' && (
              <p className="flex items-center justify-center gap-1.5 rounded-xl surface-2 py-1.5 text-[11px] muted">
                <Lock className="h-3 w-3" /> Kompaniyada band qilingan
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
