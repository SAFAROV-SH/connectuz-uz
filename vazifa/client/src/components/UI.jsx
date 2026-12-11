import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Loader2, Inbox, ChevronDown, ChevronLeft, ChevronRight, Search, Check, Crown, UserRound,
} from 'lucide-react';
import {
  initials, avatarColor, fmtNum, deptLabel, ledLabel,
  periodLabel, shiftPeriod, thisPeriod,
} from '../lib/utils.js';
import { media } from '../lib/api.js';

const SIZES = { xs: 'h-7 w-7 text-[10px]', sm: 'h-9 w-9 text-xs', md: 'h-11 w-11 text-sm', lg: 'h-16 w-16 text-lg', xl: 'h-24 w-24 text-2xl' };

export function Avatar({ name = '', src, size = 'md', ring = false, className = '' }) {
  const base = `${SIZES[size]} shrink-0 rounded-full object-cover ${ring ? 'ring-2 ring-white dark:ring-ink-900' : ''} ${className}`;
  if (src) return <img src={media(src)} alt={name} className={base} loading="lazy" />;
  return (
    <div className={`${base} grid place-items-center bg-gradient-to-br ${avatarColor(name)} font-bold text-white`}>
      {initials(name)}
    </div>
  );
}

export function Modal({ open, onClose, title, subtitle, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  const w = { sm: 'sm:max-w-md', md: 'sm:max-w-xl', lg: 'sm:max-w-3xl' }[size];
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-ink-950/50 backdrop-blur-sm animate-pop" onClick={onClose} />
      <div className={`relative flex max-h-[92vh] w-full ${w} animate-slide-up flex-col overflow-hidden rounded-t-3xl border border-ink-200/70 bg-white shadow-lift dark:border-white/10 dark:bg-ink-900 sm:animate-pop sm:rounded-3xl`}>
        <div className="flex items-start gap-3 border-b border-ink-100 px-5 py-4 dark:border-white/10">
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-[17px] font-bold tracking-tight">{title}</h3>
            {subtitle && <p className="mt-0.5 truncate text-[13px] text-ink-500 dark:text-ink-400">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-ink-400 transition hover:bg-ink-100 hover:text-ink-700 dark:hover:bg-white/10 dark:hover:text-ink-100">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-ink-100 bg-ink-50/60 px-5 py-3.5 dark:border-white/10 dark:bg-white/[.03]">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function Confirm({ open, onClose, onConfirm, title = 'Ishonchingiz komilmi?', text, danger = true, loading }) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm"
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Bekor qilish</button>
        <button className={danger ? 'btn bg-rose-600 text-white hover:bg-rose-700' : 'btn-primary'} onClick={onConfirm} disabled={loading}>
          {loading && <Loader2 size={15} className="animate-spin" />} Ha, tasdiqlayman
        </button>
      </>}>
      <p className="text-sm leading-relaxed text-ink-600 dark:text-ink-300">{text}</p>
    </Modal>
  );
}

export const Spinner = ({ className = '' }) => <Loader2 size={18} className={`animate-spin ${className}`} />;

export function Loading({ label = 'Yuklanmoqda…' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-20 text-ink-400">
      <Loader2 size={26} className="animate-spin text-brand-500" />
      <p className="text-sm">{label}</p>
    </div>
  );
}

export function Empty({ icon: Icon = Inbox, title = 'Hozircha bo‘sh', text, action }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-ink-100 text-ink-400 dark:bg-white/5 dark:text-ink-500">
        <Icon size={24} />
      </div>
      <div>
        <p className="font-semibold text-ink-700 dark:text-ink-200">{title}</p>
        {text && <p className="mt-1 max-w-sm text-sm text-ink-500 dark:text-ink-400">{text}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-[28px]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-500 dark:text-ink-400">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export const Chip = ({ className = '', children }) => <span className={`chip ${className}`}>{children}</span>;

export function Field({ label, hint, children, className = '' }) {
  return (
    <div className={className}>
      {label && <label className="label">{label}</label>}
      {children}
      {hint && <p className="mt-1 text-[12px] text-ink-400">{hint}</p>}
    </div>
  );
}

export const Skeleton = ({ n = 3, h = 'h-24' }) => (
  <div className="space-y-3">{Array.from({ length: n }).map((_, i) => <div key={i} className={`skeleton ${h}`} />)}</div>
);

/**
 * Yig'iladigan bo'lim: sarlavhani bosganda ichidagi maydonlar ochiladi.
 * `id` berilsa — ochiq/yopiq holati brauzer xotirasida saqlanadi.
 */
export function Collapse({ id, icon: Icon, title, subtitle, tone = 'brand', badge, defaultOpen = false, children }) {
  const key = id ? `cm-open-${id}` : null;
  const [open, setOpen] = useState(() => {
    if (!key) return defaultOpen;
    const saved = localStorage.getItem(key);
    return saved === null ? defaultOpen : saved === '1';
  });
  const toggle = () => setOpen((o) => { if (key) localStorage.setItem(key, o ? '0' : '1'); return !o; });

  const tones = {
    brand: 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
    rose: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
    ink: 'bg-ink-100 text-ink-500 dark:bg-white/5 dark:text-ink-300',
  };

  return (
    <section className="card overflow-hidden">
      <button type="button" onClick={toggle} aria-expanded={open}
        className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-ink-50/70 dark:hover:bg-white/[.03] sm:p-5">
        {Icon && <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${tones[tone] || tones.brand}`}><Icon size={17} /></div>}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15px] font-bold tracking-tight">{title}</h2>
          {subtitle && <p className="truncate text-[12px] text-ink-400">{subtitle}</p>}
        </div>
        {badge}
        <ChevronDown size={18} className={`shrink-0 text-ink-400 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="animate-fade-up border-t border-ink-100 p-4 dark:border-white/10 sm:p-5">{children}</div>
      )}
    </section>
  );
}

/**
 * Xodim tanlash — rasmi, lavozimi va bo'limi bilan.
 *
 * Oddiy `<select>` o'rniga shu ishlatiladi, chunki brauzerning `<option>` elementiga
 * rasm sig'maydi — vazifa berayotganda esa kim tanlanganini YUZIDAN bilish eng tez yo'l.
 *
 * Ro'yxat ATAYLAB "pastga tushadigan" qilib emas, joyida ochiladigan qilib yasalgan:
 * bu komponent asosan modal ichida turadi, modal esa o'zi aylanadi (`overflow-y-auto`)
 * va tushadigan ro'yxatning pastki qismini qirqib tashlagan bo'lardi.
 */
export function UserPicker({
  value, onChange, users = [], allowEmpty = true,
  emptyLabel = 'Biriktirilmagan', placeholder = 'Xodimni tanlang',
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');

  const selected = users.find((u) => String(u.id) === String(value)) || null;

  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return users;
    return users.filter((u) => `${u.full_name} ${u.position || ''} ${deptLabel(u)}`.toLowerCase().includes(n));
  }, [users, q]);

  const pick = (id) => { onChange(id); setOpen(false); setQ(''); };

  // Ro'yxat qisqa bo'lsa qidiruv shunchaki joy egallaydi
  const searchable = users.length > 6;

  return (
    <div className={`rounded-xl border transition ${open
      ? 'border-brand-400 ring-4 ring-brand-500/10 dark:border-brand-500'
      : 'border-ink-200 dark:border-white/10'}`}>

      {/* Tanlangan xodim — yopiq holatda shu ko'rinadi */}
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left">
        {selected ? (
          <Avatar name={selected.full_name} src={selected.avatar} size="sm" />
        ) : (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink-100 text-ink-400 dark:bg-white/10">
            <UserRound size={17} />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className={`truncate text-[14px] font-semibold ${selected ? '' : 'text-ink-400'}`}>
              {selected ? selected.full_name : placeholder}
            </span>
            {selected?.is_director && <Crown size={12} className="shrink-0 text-violet-500" />}
          </span>
          {selected && (selected.position || deptLabel(selected)) && (
            <span className="block truncate text-[11.5px] text-ink-400">
              {[selected.position, deptLabel(selected)].filter(Boolean).join(' • ')}
            </span>
          )}
        </span>
        <ChevronDown size={17} className={`shrink-0 text-ink-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="animate-fade-up border-t border-ink-100 p-2 dark:border-white/10">
          {searchable && (
            <div className="relative mb-2">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
              <input autoFocus className="field !py-2 pl-9 !text-[13px]" placeholder="Ism yoki lavozim…"
                value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          )}

          <div className="max-h-[240px] space-y-1 overflow-y-auto">
            {allowEmpty && !q && (
              <button type="button" onClick={() => pick('')}
                className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition
                  ${!value ? 'bg-brand-50 dark:bg-brand-500/10' : 'hover:bg-ink-50 dark:hover:bg-white/5'}`}>
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink-100 text-ink-400 dark:bg-white/10">
                  <UserRound size={15} />
                </span>
                <span className="flex-1 text-[13px] font-medium text-ink-500 dark:text-ink-400">{emptyLabel}</span>
                {!value && <Check size={15} className="shrink-0 text-brand-600 dark:text-brand-400" />}
              </button>
            )}

            {list.map((u) => {
              const on = String(u.id) === String(value);
              return (
                <button type="button" key={u.id} onClick={() => pick(u.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition
                    ${on ? 'bg-brand-50 dark:bg-brand-500/10' : 'hover:bg-ink-50 dark:hover:bg-white/5'}`}>
                  <Avatar name={u.full_name} src={u.avatar} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-[13.5px] font-semibold">{u.full_name}</span>
                      {u.is_director && (
                        <Crown size={11} className="shrink-0 text-violet-500"
                          title={ledLabel(u) ? `${ledLabel(u)} boshlig‘i` : 'Bo‘lim boshlig‘i'} />
                      )}
                    </span>
                    <span className="block truncate text-[11.5px] text-ink-400">
                      {[u.position, deptLabel(u)].filter(Boolean).join(' • ') || 'Lavozim ko‘rsatilmagan'}
                    </span>
                  </span>
                  {on && <Check size={16} className="shrink-0 text-brand-600 dark:text-brand-400" />}
                </button>
              );
            })}

            {list.length === 0 && (
              <p className="px-2 py-6 text-center text-[12.5px] text-ink-400">
                {users.length ? 'Xodim topilmadi' : 'Biriktirish mumkin bo‘lgan xodim yo‘q'}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Oy tanlagich — maosh va chiqimlar sahifalari uchun umumiy.
 * Kelajakdagi oyga o'tib bo'lmaydi: hali kelmagan oyning hisoboti bo'lmaydi.
 */
export function MonthPicker({ period, onChange }) {
  const now = thisPeriod();
  return (
    <div className="flex items-center gap-1.5">
      <button onClick={() => onChange(shiftPeriod(period, -1))} title="Oldingi oy"
        className="grid h-9 w-9 place-items-center rounded-xl border border-ink-200 text-ink-500 transition hover:bg-ink-50 dark:border-white/10 dark:hover:bg-white/5">
        <ChevronLeft size={17} />
      </button>
      <div className="min-w-[132px] rounded-xl bg-ink-100 px-3 py-2 text-center text-[13.5px] font-bold dark:bg-white/5">
        {periodLabel(period)}
      </div>
      <button onClick={() => onChange(shiftPeriod(period, 1))} disabled={period >= now} title="Keyingi oy"
        className="grid h-9 w-9 place-items-center rounded-xl border border-ink-200 text-ink-500 transition hover:bg-ink-50 disabled:opacity-40 dark:border-white/10 dark:hover:bg-white/5">
        <ChevronRight size={17} />
      </button>
      {period !== now && <button onClick={() => onChange(now)} className="btn-ghost !px-3 !py-2 !text-[12.5px]">Bu oy</button>}
    </div>
  );
}

/** Belgi + sarlavha + qiymat — hisobot kartalari uchun */
export function Stat({ icon: Icon, label, value, tone = 'ink', hint }) {
  const tones = {
    brand: 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
    rose: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
    violet: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
    ink: 'bg-ink-100 text-ink-500 dark:bg-white/5 dark:text-ink-300',
  };
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-ink-100 p-3.5 dark:border-white/10">
      <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tones[tone] || tones.ink}`}><Icon size={18} /></div>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">{label}</p>
        <p className="truncate text-[15px] font-extrabold tracking-tight">{value}</p>
        {hint && <p className="truncate text-[11px] text-ink-400">{hint}</p>}
      </div>
    </div>
  );
}

/** Summa maydoni — yozayotganda mingliklar avtomatik ajratiladi */
export function MoneyInput({ value, onChange, placeholder = '0', autoFocus, className = '' }) {
  return (
    <div className="relative">
      <input inputMode="numeric" autoFocus={autoFocus} placeholder={placeholder}
        className={`field pr-14 font-bold tracking-tight ${className}`}
        value={value ? fmtNum(value) : ''}
        onChange={(e) => onChange(Number(String(e.target.value).replace(/\D/g, '')) || 0)} />
      <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[12px] font-semibold text-ink-400">so‘m</span>
    </div>
  );
}
