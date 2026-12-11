import { ChevronDown } from 'lucide-react';

/* ── Karta ─────────────────────────────────────────────────────── */
export function Card({ children, className = '', ...rest }) {
  return <section className={`card ${className}`} {...rest}>{children}</section>;
}

export function CardHead({ icon, tone = 'p', title, sub, action }) {
  return (
    <header className="card-head">
      {icon && <span className={`tile tile-${tone}`}>{icon}</span>}
      <div className="card-head-txt">
        <div className="card-title">{title}</div>
        {sub && <div className="card-sub">{sub}</div>}
      </div>
      {action}
    </header>
  );
}

/* ── Tugma ─────────────────────────────────────────────────────── */
export function Button({ variant = 'default', size, icon, children, className = '', ...rest }) {
  const cls = ['btn', `btn-${variant}`, size && `btn-${size}`, !children && 'btn-icon', className]
    .filter(Boolean).join(' ');
  return <button className={cls} {...rest}>{icon}{children}</button>;
}

/* ── Kiritish maydoni ──────────────────────────────────────────── */
export function Field({ label, hint, error, children }) {
  return (
    <div className="field">
      {label && <label className="field-label">{label}</label>}
      {children}
      {error ? <span className="field-err">{error}</span> : hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}

export function Input({ lead, unit, size, invalid, ...rest }) {
  return (
    <div className={`input-shell ${size || ''} ${invalid ? 'invalid' : ''}`}>
      {lead && <span className="lead">{lead}</span>}
      <input {...rest} />
      {unit && <span className="unit">{unit}</span>}
    </div>
  );
}

export function Select({ children, ...rest }) {
  return (
    <div className="select-shell">
      <select {...rest}>{children}</select>
      <ChevronDown size={14} className="chev" />
    </div>
  );
}

/* ── Nishon / statistika ───────────────────────────────────────── */
export const Badge = ({ tone = 'mut', children }) => <span className={`badge badge-${tone}`}>{children}</span>;

/**
 * Ko'rsatkich kartasi.
 *
 * `tone` berilsa ikonka rangli kvadratchaga (tile) o'raladi va o'ng chetda
 * turadi — kartalar uzoqdan bir-biridan ajraladi. Berilmasa ikonka eski
 * ko'rinishda, yorliq yonida qoladi (mavjud chaqiruvlar buzilmaydi).
 *
 * `valueTone` — raqamning o'zini bo'yaydi: konversiya past bo'lsa qizil,
 * yaxshi bo'lsa yashil. Faqat ma'no bo'lganda ishlatiladi, bezak uchun emas.
 */
export function Stat({ icon, label, value, note, accent, tone, valueTone }) {
  return (
    <div className={`stat ${accent ? 'accent' : ''}`}>
      {tone ? (
        <div className="stat-top">
          <div className="stat-k">{label}</div>
          <span className={`tile tile-${tone} sm`}>{icon}</span>
        </div>
      ) : (
        <div className="stat-k">{icon}{label}</div>
      )}
      <div className={`stat-v ${valueTone || ''}`}>{value}</div>
      {note && <div className="stat-n">{note}</div>}
    </div>
  );
}

/* ── Holat ─────────────────────────────────────────────────────── */
export const Spinner = ({ className = '' }) => <span className={`spinner ${className}`} />;

export function EmptyState({ icon, title, children, action }) {
  return (
    <div className="empty-state">
      {icon && <div className="ico">{icon}</div>}
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Notice({ tone = 'mut', icon, children, action }) {
  return (
    <div className={`notice notice-${tone}`}>
      {icon}
      <div className="notice-txt">{children}</div>
      {action}
    </div>
  );
}
