import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, Search, Inbox, Loader2, ChevronLeft, ChevronRight, AlertTriangle } from 'lucide-react';
import { cn, statusClass, initials, colorFromString, CURRENCIES } from '../lib/utils';

export const Spinner = ({ className }) => (
  <Loader2 className={cn('h-4 w-4 animate-spin', className)} />
);

export function PageHeader({ title, subtitle, icon: Icon, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        {Icon && (
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-500/10 text-brand-500">
            <Icon className="h-5 w-5" />
          </span>
        )}
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm muted">{subtitle}</p>}
        </div>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export const Badge = ({ status, children, className }) => (
  <span className={cn('badge', statusClass(status), className)}>{children ?? status}</span>
);

/**
 * Rasm ustida turadigan holat yorlig'i.
 *
 * Oddiy `Badge` shaffof fonli (12% opacity) — kartochka ichida chiroyli,
 * lekin surat ustida matn fonga singib ketadi. Bu variant to'q rangli va
 * oq matnli, shuning uchun har qanday rasmda o'qiladi.
 */
const OVERLAY_TONES = {
  Sotuvda: 'bg-emerald-600',
  'Band qilingan': 'bg-amber-600',
  Sotildi: 'bg-brand-600',
  'Bekor qilindi': 'bg-rose-600',
};

export const StatusOverlay = ({ status, children, className }) => (
  <span
    className={cn(
      'badge text-white shadow-md ring-1 ring-black/15',
      OVERLAY_TONES[status] ?? 'bg-slate-700',
      className,
    )}
  >
    {children ?? status}
  </span>
);

/** Rasm tepasidagi yorliqlar o'qilishi uchun yengil qorayish */
export const ImageScrim = () => (
  <div className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-black/35 to-transparent" />
);

export function Avatar({ name, src, size = 40, color }) {
  const bg = color || colorFromString(name || '');
  return src ? (
    <img
      src={src}
      alt={name}
      style={{ width: size, height: size }}
      className="shrink-0 rounded-xl object-cover"
    />
  ) : (
    <span
      style={{ width: size, height: size, background: `${bg}22`, color: bg, fontSize: size * 0.36 }}
      className="grid shrink-0 place-items-center rounded-xl font-bold"
    >
      {initials(name)}
    </span>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Qidirish...', className }) {
  return (
    <div className={cn('relative', className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 muted" />
      <input
        className="input pl-9"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

/** `labelClass` — uzun savol shaklidagi yorliqlar uchun (masalan `normal-case`) */
export function Field({ label, required, error, hint, labelClass, children }) {
  return (
    <div>
      {label && (
        <label className={cn('label', labelClass)}>
          {label} {required && <span className="text-rose-500">*</span>}
        </label>
      )}
      {children}
      {hint && !error && <p className="mt-1 text-xs muted">{hint}</p>}
      {error && <p className="mt-1 text-xs font-medium text-rose-500">{error}</p>}
    </div>
  );
}

/**
 * Narx maydoni — o'ng tomonida valyuta tanlovi bilan yopishib turadi.
 *
 * Har bir yozuv o'z valyutasini olib yuradi: telefonlar odatda USD da,
 * aksessuarlarning bir qismi esa so'mda sotiladi. Standart qiymat — USD,
 * shuning uchun avvalgi yozuvlar uchun hech narsa o'zgarmaydi.
 */
export function PriceInput({
  value, onValue, currency = 'USD', onCurrency, required, placeholder = '0.00',
}) {
  return (
    <div className="flex">
      <input
        type="number"
        step="0.01"
        min="0"
        required={required}
        className="input rounded-r-none"
        value={value ?? ''}
        placeholder={placeholder}
        onChange={(e) => onValue(e.target.value)}
      />
      <select
        className="input w-auto shrink-0 rounded-l-none border-l-0 px-2 text-xs font-bold"
        value={currency}
        onChange={(e) => onCurrency(e.target.value)}
        aria-label="Valyuta"
      >
        {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md' }) {
  const ref = useRef(null);

  // Escape bilan yopish va fon skrollini to'xtatish
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  const widths = { sm: 'max-w-md', md: 'max-w-2xl', lg: 'max-w-4xl', xl: 'max-w-6xl' };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div
        className="absolute inset-0"
        onClick={onClose}
        aria-hidden
      />
      <div
        ref={ref}
        className={cn(
          'card relative z-10 my-0 w-full animate-scale-in overflow-hidden rounded-b-none sm:my-8 sm:rounded-2xl',
          widths[size],
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b px-5 py-4">
          <div>
            <h3 className="text-base font-bold">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs muted">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="btn-icon shrink-0" aria-label="Yopish">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-5 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t px-5 py-4 surface-2">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({ open, onClose, onConfirm, title, message, loading, danger = true }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={title}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose} disabled={loading}>Bekor qilish</button>
          <button className={danger ? 'btn-danger' : 'btn-primary'} onClick={onConfirm} disabled={loading}>
            {loading && <Spinner />} Tasdiqlash
          </button>
        </>
      }
    >
      <div className="flex gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-rose-500/10 text-rose-500">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <p className="pt-2 text-sm muted">{message}</p>
      </div>
    </Modal>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, message, action }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
      <span className="mb-4 grid h-14 w-14 place-items-center rounded-2xl surface-2 muted">
        <Icon className="h-6 w-6" />
      </span>
      <h3 className="text-sm font-semibold">{title}</h3>
      {message && <p className="mt-1 max-w-sm text-sm muted">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <EmptyState
      icon={AlertTriangle}
      title="Ma'lumotni yuklab bo'lmadi"
      message={error?.message}
      action={onRetry && <button className="btn-ghost" onClick={onRetry}>Qayta urinish</button>}
    />
  );
}

/** Jadval yuklanayotganda joy egallab turadigan skelet */
export const TableSkeleton = ({ rows = 6, cols = 5 }) => (
  <div className="space-y-2 p-4">
    {Array.from({ length: rows }).map((_, r) => (
      <div key={r} className="flex gap-3">
        {Array.from({ length: cols }).map((_, c) => (
          <div key={c} className="skeleton h-9 flex-1" style={{ maxWidth: c === 0 ? 60 : undefined }} />
        ))}
      </div>
    ))}
  </div>
);

/** Kichik ekranlarda gorizontal skroll qiladigan jadval qobig'i */
export const TableWrap = ({ children }) => (
  <div className="card overflow-hidden">
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse">{children}</table>
    </div>
  </div>
);

export function Pagination({ page, total, limit, onPage }) {
  const pages = Math.max(1, Math.ceil(total / limit));
  if (pages <= 1) return null;

  // Joriy sahifa atrofidagi oynani ko'rsatamiz
  const window = 2;
  const items = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= window) items.push(i);
    else if (items[items.length - 1] !== '…') items.push('…');
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
      <span className="text-xs muted">
        Jami <b className="tabular">{total.toLocaleString('ru-RU')}</b> ta yozuv
      </span>
      <div className="flex items-center gap-1">
        <button className="btn-icon" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeft className="h-4 w-4" />
        </button>
        {items.map((it, i) =>
          it === '…' ? (
            <span key={`gap-${i}`} className="px-1 text-xs muted">…</span>
          ) : (
            <button
              key={it}
              onClick={() => onPage(it)}
              className={cn(
                'h-9 min-w-9 rounded-xl px-3 text-sm font-semibold transition',
                it === page ? 'bg-brand-500 text-white' : 'border hover:bg-black/5 dark:hover:bg-white/5',
              )}
            >
              {it}
            </button>
          ),
        )}
        <button className="btn-icon" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
