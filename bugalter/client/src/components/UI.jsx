import { Children, createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Loader2, X, AlertTriangle, ChevronRight, ChevronLeft, CheckCircle2, Info } from 'lucide-react';
import { api, qs } from '../lib/api.js';
import { fmt, dateLabel, monthLabel, thisPeriod, shiftPeriod } from '../lib/fmt.js';
import { usePeriod } from '../lib/period.jsx';
import { currentNav } from '../lib/nav.js';

/* ————— Ma'lumotnoma (hisoblar, bo'limlar, xodimlar...) ————— */
const MetaCtx = createContext(null);
export const useMeta = () => useContext(MetaCtx);
export function MetaProvider({ children }) {
  const [meta, setMeta] = useState(null);
  const reload = useCallback(() => api.get('/meta').then(setMeta).catch(() => {}), []);
  useEffect(() => { reload(); }, [reload]);
  return <MetaCtx.Provider value={{ meta, reload }}>{children}</MetaCtx.Provider>;
}

/* ————— Bildirishnoma (toast) ————— */
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }) {
  const [list, setList] = useState([]);
  const push = useCallback((text, tone = 'ok') => {
    const id = Math.random();
    setList((l) => [...l, { id, text, tone }]);
    setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), tone === 'err' ? 6000 : 3500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2">
        {list.map((t) => (
          <div key={t.id} className="card flex max-w-sm animate-fade-up items-start gap-2 px-4 py-3 text-[12px] shadow-lift" role="status">
            {t.tone === 'err' ? <AlertTriangle size={15} className="mt-px shrink-0 text-bad" /> : <CheckCircle2 size={15} className="mt-px shrink-0 text-good" />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

/* ————— Asosiy bloklar ————— */
export function Loading({ label = 'Yuklanmoqda…' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-sub">
      <Loader2 size={22} className="animate-spin text-brand-600" />
      <p className="text-[12px]">{label}</p>
    </div>
  );
}

export function ErrorBox({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="panel mt-6 flex items-center gap-3 text-[12px]">
      <AlertTriangle size={16} className="shrink-0 text-bad" />
      <span className="flex-1">{error}</span>
      {onRetry && <button type="button" className="btn" onClick={onRetry}>Qayta urinish</button>}
    </div>
  );
}

export function Empty({ text = 'Ma’lumot yo‘q' }) {
  return <div className="p-5 text-[12px] text-sub">{text}</div>;
}

/** Davr tanlovi — dizayndagi `.period` belgisi */
export function PeriodPill() {
  const P = usePeriod();
  const [custom, setCustom] = useState(false);
  const [r, setR] = useState({ from: P?.from || '', to: P?.to || '' });
  if (!P) return null;
  const p = P.period || thisPeriod();
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  if (custom || P.from) {
    return (
      <span className="period">
        <input type="date" value={r.from} onChange={(e) => setR({ ...r, from: e.target.value })} aria-label="Boshlanish sanasi" />
        <span className="text-sub">—</span>
        <input type="date" value={r.to} onChange={(e) => setR({ ...r, to: e.target.value })} aria-label="Tugash sanasi" />
        <button type="button" className="icon-btn w-auto px-2 text-[12px]" disabled={!r.from || !r.to || r.from > r.to} onClick={() => P.setRange(r.from, r.to)}>OK</button>
        <button type="button" className="icon-btn w-auto px-2 text-[12px]" onClick={() => { setCustom(false); P.setPeriod(thisPeriod()); }}>Oy</button>
      </span>
    );
  }
  const full = p === thisPeriod() ? 'joriy oy' : 'to‘liq oy';
  return (
    <span className="period">
      <button type="button" className="icon-btn" title="Oldingi oy" onClick={() => P.setPeriod(shiftPeriod(p, -1))}><ChevronLeft size={15} /></button>
      <label className="relative cursor-pointer px-1">
        {cap(monthLabel(p))} · <span className="text-sub">{full}</span>
        <input type="month" className="absolute inset-0 cursor-pointer opacity-0" value={p} aria-label="Oy"
          onClick={(e) => e.currentTarget.showPicker?.()} onChange={(e) => e.target.value && P.setPeriod(e.target.value)} />
      </label>
      <button type="button" className="icon-btn" title="Keyingi oy" disabled={p >= thisPeriod()} onClick={() => P.setPeriod(shiftPeriod(p, 1))}><ChevronRight size={15} /></button>
      <button type="button" className="icon-btn w-auto px-2 text-[12px]" title="Ixtiyoriy oraliq" onClick={() => setCustom(true)}>Oraliq</button>
    </span>
  );
}

/** Sahifa sarlavhasi — dizayndagi `.heading`: nom, izoh va o'ngda davr */
export function PageHeader({ title, sub, children, period = true }) {
  const loc = useLocation();
  const nav = currentNav(loc.pathname);
  return (
    <div className="heading">
      <div className="min-w-0">
        <h2>{nav?.label || title}</h2>
        <div className="subtitle">{nav?.sub || sub}</div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {period && <PeriodPill />}
      </div>
    </div>
  );
}

/** Panel — dizayndagi `.panel` */
export function Card({ title, sub, right, children, className = '', pad = true }) {
  return (
    <section className={`card p-[18px] max-[440px]:p-[13px] ${className}`}>
      {(title || right) && (
        <div className="mb-[15px] flex flex-wrap items-start gap-2">
          <div className="min-w-0 flex-1">
            {title && <div className="panel-title">{title}</div>}
            {sub && <div className="panel-sub">{sub}</div>}
          </div>
          {right}
        </div>
      )}
      <div className={pad ? '' : 'min-w-0'}>{children}</div>
    </section>
  );
}

const TONES = {
  brand: 'bg-soft text-brand-600',
  emerald: 'bg-good/10 text-good',
  rose: 'bg-[rgb(var(--cm-bad)/.1)] text-bad',
  amber: 'bg-[rgb(var(--cm-warn)/.12)] text-warn',
  violet: 'bg-violet-500/10 text-violet-600 dark:text-violet-300',
  ink: 'bg-page text-sub',
};
export const Badge = ({ tone = 'brand', children, title }) => <span title={title} className={`chip ${TONES[tone] || TONES.brand}`}>{children}</span>;

/** Pul: musbat/manfiy rang bilan (ixtiyoriy) */
export function Money({ v, sign = false, muted = false, className = '' }) {
  if (v === null || v === undefined) return <span className="text-sub">—</span>;
  const tone = sign ? (v > 0 ? 'text-good' : v < 0 ? 'text-bad' : '') : '';
  return <span className={`tabular-nums ${tone} ${muted ? 'text-sub' : ''} ${className}`}>{sign && v > 0 ? '+' : ''}{fmt(v)}</span>;
}

/** Ko'rsatkichlar to'ri — dizayndagi `.metrics` (birinchi karta ajratilgan) */
export function Metrics({ children, className = '' }) {
  const n = Children.toArray(children).filter(Boolean).length;
  return <div className={`metrics ${n === 4 ? 'm4' : n === 5 ? 'm5' : ''} ${className}`}>{children}</div>;
}

/**
 * Bosiladigan ko'rsatkich (`.metric`): bosilganda tarkibi (jurnal qatorlari) ochiladi.
 * `drill` — { accounts: 'rev:sales', mode?: 'balance', title }
 */
export function Stat({ label, value, sub, tone, drill, onClick, warn, primary }) {
  const [open, setOpen] = useState(false);
  const click = onClick || (drill ? () => setOpen(true) : null);
  const color = tone === 'pos' ? 'text-good' : tone === 'neg' ? 'text-bad' : '';
  return (
    <>
      <button type="button" disabled={!click} onClick={click} className={`metric group ${primary ? 'primary' : ''} ${click ? 'clickable' : 'cursor-default'}`}>
        <div className="metric-label">
          <span className="flex-1 truncate">{label}</span>
          {click && <ChevronRight size={13} className="opacity-0 transition group-hover:opacity-100" />}
        </div>
        <div className={`metric-value ${color}`}>{typeof value === 'number' ? fmt(value) : value}</div>
        <div className="metric-note">{sub || (typeof value === 'number' ? 'so‘m' : '')}</div>
        {warn && <div className="mt-2"><Badge tone="amber">{warn}</Badge></div>}
      </button>
      {open && drill && <DrillModal {...drill} title={drill.title || label} onClose={() => setOpen(false)} />}
    </>
  );
}

/** "Pul qayerda turibdi?" uslubidagi chiziqli ro'yxat */
export function Bars({ rows, max }) {
  const top = max || Math.max(1, ...rows.map((r) => Math.abs(r.value)));
  return rows.map((r) => (
    <div key={r.label} className={`bar-row ${r.onClick ? 'cursor-pointer' : ''}`} onClick={r.onClick}>
      <div className="bar-caption"><span>{r.label}</span><span>{fmt(r.value)}</span></div>
      <div className="track"><div className="fill" style={{ width: `${Math.max(0, Math.min(100, (Math.abs(r.value) / top) * 100))}%` }} /></div>
    </div>
  ));
}

export function Modal({ title, sub, onClose, children, wide = false, footer }) {
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgb(11_18_39/.45)] p-0 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div className={`card flex max-h-[92vh] w-full animate-pop flex-col rounded-b-none shadow-lift sm:rounded-[11px] ${wide ? 'sm:max-w-5xl' : 'sm:max-w-lg'}`}>
        <div className="flex items-start gap-3 px-[18px] pb-2 pt-[18px]">
          <div className="min-w-0 flex-1">
            <h3 className="text-[16px] font-bold">{title}</h3>
            {sub && <p className="mt-1 text-[12px] text-sub">{sub}</p>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Yopish"><X size={16} /></button>
        </div>
        <div className="overflow-y-auto px-[18px] pb-[18px] pt-2">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-[10px] border-t border-line px-[18px] py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, hint, children, className = '' }) {
  return (
    <label className={`block ${className}`}>
      {label && <span className="label">{label}</span>}
      {children}
      {hint && <span className="mt-1.5 block text-[11px] text-sub">{hint}</span>}
    </label>
  );
}

export function Tabs({ value, onChange, items }) {
  return (
    <div className="tabs no-scrollbar" role="tablist">
      {items.map((t) => (
        <button key={t.key} type="button" role="tab" aria-selected={value === t.key} onClick={() => onChange(t.key)} className={`tab ${value === t.key ? 'active' : ''}`}>
          {t.label}{t.count !== undefined && <span className="n">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function AccountSelect({ value, onChange, allowEmpty = false, emptyLabel = '— tanlang —', className = '' }) {
  const { meta } = useMeta() || {};
  const list = (meta?.accounts || []).filter((a) => a.active);
  return (
    <select className={`field ${className}`} value={value || ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
      {(allowEmpty || !value) && <option value="">{emptyLabel}</option>}
      {list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
    </select>
  );
}

export function Note({ children, tone = 'info' }) {
  return (
    <div className={`notice flex items-start gap-2 ${tone === 'warn' ? 'bg-[rgb(var(--cm-warn)/.1)]' : ''}`}>
      {tone === 'warn' ? <AlertTriangle size={14} className="mt-px shrink-0 text-warn" /> : <Info size={14} className="mt-px shrink-0 text-brand-600" />}
      <div>{children}</div>
    </div>
  );
}

/* ————— Raqam tarkibi ————— */
const SRC_LABEL = {
  mongo_order: 'Buyurtma', mongo_payment: 'To‘lov', vazifa_courier: 'Kuryer', vazifa_expense: 'Chiqim',
  vazifa_salary: 'Maosh', bugalter: 'Buxgalteriya',
};
export function DrillModal({ accounts, mode, exact, dept, title, onClose }) {
  const P = usePeriod();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [entry, setEntry] = useState(null);
  useEffect(() => {
    api.get(`/drill${qs({ accounts, mode, exact: exact ? 1 : '', dept, ...P.query })}`).then(setData).catch((e) => setErr(e.message));
  }, [accounts, mode, exact, dept, P.query]);
  return (
    <Modal wide title={title} sub={`${mode === 'balance' ? 'Qoldiq tarkibi' : 'Davr harakati'} · ${P.label}`} onClose={onClose}>
      {err && <ErrorBox error={err} />}
      {!data && !err && <Loading />}
      {data && (
        <>
          <div className="mb-3 flex flex-wrap gap-4 text-[12px]">
            <span>Jami: <b className="tabular-nums">{fmt(data.total)}</b></span>
            <span className="text-ink-400">{data.count} ta qator{data.count > data.lines.length ? ` (birinchi ${data.lines.length} tasi)` : ''}</span>
          </div>
          {!data.lines.length ? <Empty /> : (
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>Sana</th><th>Manba</th><th>Izoh</th><th>Hisob</th><th className="num">Summa</th></tr></thead>
                <tbody>
                  {data.lines.map((l) => (
                    <tr key={l.id} className="cursor-pointer" onClick={() => setEntry(l.entry_id)}>
                      <td className="whitespace-nowrap">{dateLabel(l.accounting_date)}</td>
                      <td><Badge tone={l.reversal_of ? 'rose' : 'ink'}>{SRC_LABEL[l.source_system] || l.source_system}</Badge></td>
                      <td className="max-w-[340px]"><span className="line-clamp-2">{l.memo}</span>{l.order_number && <span className="text-[11px] text-ink-400"> {l.order_number}</span>}</td>
                      <td className="text-ink-500">{l.label}{l.dept && <span className="text-[11px] text-ink-400"> · {l.dept}</span>}</td>
                      <td className="num"><Money v={l.amount} sign /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {entry && <EntryModal id={entry} onClose={() => setEntry(null)} />}
    </Modal>
  );
}

/** Jurnal yozuvi: qatorlar, manba va tuzatishlar tarixi */
export function EntryModal({ id, onClose, onChanged }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [reason, setReason] = useState('');
  const toast = useToast();
  const load = useCallback(() => api.get(`/journal/${id}`).then(setD).catch((e) => setErr(e.message)), [id]);
  useEffect(() => { load(); }, [load]);
  const reverse = async () => {
    try { await api.post(`/journal/${id}/reverse`, { reason }); toast('Yozuv bekor qilindi (teskari yozuv)'); load(); onChanged?.(); } catch (e) { toast(e.message, 'err'); }
  };
  const e = d?.entry;
  return (
    <Modal wide title={`Jurnal yozuvi #${id}`} sub={e ? `${dateLabel(e.accounting_date)} · ${SRC_LABEL[e.source_system] || e.source_system} · ${e.event_type} v${e.version}` : ''} onClose={onClose}>
      {err && <ErrorBox error={err} />}
      {!d && !err && <Loading />}
      {d && (
        <div className="space-y-4">
          <div className="text-[12px]">
            <p className="font-semibold">{e.memo}</p>
            <p className="text-ink-400">
              Manba ID: {e.source_id}{e.order_number ? ` · ${e.order_number}` : ''}{e.paid_date ? ` · To‘langan: ${dateLabel(e.paid_date)}` : ''}
              {e.created_by_name ? ` · ${e.created_by_name}` : ''}
            </p>
            {e.reason && <p className="mt-1 text-warn">Sabab: {e.reason}</p>}
            {e.reversed_by && <Badge tone="rose">Bekor qilingan → #{e.reversed_by}</Badge>}
            {e.reversal_of && <Badge tone="violet">#{e.reversal_of} ning teskari yozuvi</Badge>}
          </div>
          <table className="tbl">
            <thead><tr><th>Hisob</th><th>Bo‘lim</th><th className="num">Debet</th><th className="num">Kredit</th></tr></thead>
            <tbody>
              {d.lines.map((l) => (
                <tr key={l.id}>
                  <td>{l.label}<span className="ml-1 text-[11px] text-ink-400">{l.account}</span></td>
                  <td className="text-ink-500">{l.dept || '—'}</td>
                  <td className="num">{l.amount > 0 ? fmt(l.amount) : ''}</td>
                  <td className="num">{l.amount < 0 ? fmt(-l.amount) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {d.history.length > 1 && (
            <div>
              <p className="mb-1 text-[12px] font-bold text-ink-900 dark:text-ink-100">Manba tarixi (asl yozuv va tuzatishlar)</p>
              <ul className="space-y-1 text-[12px]">
                {d.history.map((h) => (
                  <li key={h.id} className={h.id === e.id ? 'font-semibold' : ''}>
                    #{h.id} · {dateLabel(h.accounting_date)} · {h.event_type} v{h.version} — {h.memo}
                    {h.reason && <span className="text-ink-400"> ({h.reason})</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {e.source_system === 'bugalter' && e.event_type !== 'opening' && !e.reversed_by && !e.reversal_of && (
            <div className="flex flex-wrap items-end gap-2 rounded-lg bg-page p-3">
              <Field label="Bekor qilish sababi" className="min-w-[220px] flex-1">
                <input className="field" value={reason} onChange={(x) => setReason(x.target.value)} placeholder="Masalan: summa xato kiritilgan" />
              </Field>
              <button type="button" className="btn-danger" disabled={reason.trim().length < 3} onClick={reverse}>Teskari yozuv</button>
            </div>
          )}
          {e.source_system !== 'bugalter' && (
            <Note>Bu yozuv manbadan keladi. Xato bo‘lsa manbaning o‘zida tuzating — sinxron eski versiyani teskari yozuv bilan yopib, yangisini yozadi.</Note>
          )}
        </div>
      )}
    </Modal>
  );
}
