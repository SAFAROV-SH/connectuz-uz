/**
 * Hamkorlar bo'limi — operator uchun kontaktlar ma'lumotnomasi.
 *
 *   · Pochta (va boshqa xizmat) hamkorlari — call-center, mas'ul menejer,
 *     Telegram. Operatorlar o'zi qo'shadi va tahrirlaydi.
 *   · Doimiy ma'lumotlar — operator uchun qoidalar («jo'natma kechiksa —
 *     menejerga yozing»), hamkorga bog'lanadi yoki umumiy bo'ladi.
 *   · Mahsulot hamkorlari — product manager sahifasidan, faqat ko'rish:
 *     brendlar, telefon, filiallar.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faAddressBook, faArrowUpRightFromSquare, faBars, faBox, faBuilding, faChevronRight, faCircleInfo,
  faClock, faCopy, faEllipsis, faHandshake, faLocationDot, faMagnifyingGlass, faPen, faPhone, faPlus,
  faRotate, faSpinner, faTrash, faTriangleExclamation, faUser, faXmark, faCheck,
} from '@fortawesome/free-solid-svg-icons';
import { faTelegram } from '@fortawesome/free-brands-svg-icons';
import { usePartnerAction, usePartners, useProductPartners } from '../hooks/usePartners';
import { relative } from '../lib/format';
import Sheet from './Sheet';

const BRAND = 'oklch(0.52 0.13 256)';
const BAD = 'oklch(0.55 0.19 25)';
const OK = 'oklch(0.55 0.13 155)';
const GOLD = 'oklch(0.72 0.14 80)';
const soft = (c, p = 12) => `color-mix(in oklch, ${c} ${p}%, transparent)`;
const PALETTE = [GOLD, 'oklch(0.58 0.17 25)', 'oklch(0.55 0.13 155)', 'oklch(0.55 0.15 295)', 'oklch(0.56 0.12 220)'];
const colorOf = (s) => PALETTE[[...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % PALETTE.length];

const telHref = (n) => `tel:${String(n || '').replace(/[^\d+]/g, '')}`;
const tgHref = (t) => `https://t.me/${String(t || '').replace(/^@/, '')}`;
const inputCls = 'w-full rounded-lg border px-3 py-2 text-[13px] outline-none';
const inputStyle = { background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text)' };

const norm = (s) => String(s || '').toLowerCase().replace(/[‘’ʻʼ`']/g, "'");
const digits = (s) => String(s || '').replace(/\D/g, '');

function matches(q, parts) {
  if (!q) return true;
  const words = norm(q).split(/\s+/).filter(Boolean);
  const hay = norm(parts.filter(Boolean).join(' '));
  const d = digits(q);
  if (d.length >= 3 && digits(parts.join(' ')).includes(d)) return true;
  return words.every((w) => hay.includes(w));
}

function useToast() {
  const [t, setT] = useState(null);
  useEffect(() => { if (!t) return undefined; const x = setTimeout(() => setT(null), 3000); return () => clearTimeout(x); }, [t]);
  return [t, setT];
}

function IconBtn({ icon, label, onClick, href, color }) {
  const cls = 'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-[12px]';
  const st = { borderColor: 'var(--border)', color: color || 'var(--text)' };
  return href
    ? <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" aria-label={label} title={label} className={cls} style={st}><FontAwesomeIcon icon={icon} /></a>
    : <button type="button" onClick={onClick} aria-label={label} title={label} className={cls} style={st}><FontAwesomeIcon icon={icon} /></button>;
}

function Menu({ items }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const h = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((x) => !x)} aria-label="Boshqa amallar"
              className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ color: 'var(--text-dim)' }}>
        <FontAwesomeIcon icon={faEllipsis} />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-20 mt-1 w-44 overflow-hidden rounded-xl border shadow-lg"
             style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
          {items.map((it) => (
            <button key={it.label} onClick={() => { setOpen(false); it.onClick(); }}
                    className="block w-full px-3 py-2 text-left text-[13px]" style={{ color: it.danger ? BAD : 'var(--text)' }}>
              <FontAwesomeIcon icon={it.icon} className="mr-2 w-3 text-[11px]" />{it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Pochta / xizmat hamkori kartasi ───────────────────────────── */
function PartnerCard({ p, categories, onEdit, onRemove, onToast }) {
  const c = colorOf(p.name);
  const tg = p.contacts.find((x) => x.telegram);
  const copy = (n) => navigator.clipboard?.writeText(n).then(() => onToast(`Nusxa olindi: ${n}`), () => {});
  return (
    <article className="flex flex-col gap-3 rounded-2xl border p-4" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
      <header className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg"
              style={{ background: soft(c, 18), color: c, border: `1px solid ${soft(c, 35)}` }}>
          <FontAwesomeIcon icon={p.category === 'pochta' ? faBox : faHandshake} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[16px] font-bold">{p.name}</h3>
          <span className="mt-0.5 inline-block rounded-md px-1.5 py-0.5 text-[11px] font-medium" style={{ background: soft(GOLD, 16), color: GOLD }}>
            {p.category === 'pochta' ? 'Pochta' : (categories?.[p.category] || 'Hamkor')}
          </span>
        </div>
        <button onClick={onEdit} aria-label="Tahrirlash" title="Tahrirlash" className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ color: 'var(--text-dim)' }}>
          <FontAwesomeIcon icon={faPen} className="text-[13px]" />
        </button>
        <Menu items={[
          { label: 'Tahrirlash', icon: faPen, onClick: onEdit },
          { label: 'O‘chirish', icon: faTrash, onClick: onRemove, danger: true },
        ]} />
      </header>

      {p.phones.map((ph, i) => (
        <div key={i} className="flex items-center gap-3 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
          <FontAwesomeIcon icon={faPhone} className="w-4 text-[13px]" style={{ color: 'var(--text-dim)' }} />
          <div className="min-w-0 flex-1">
            <p className="text-[11.5px]" style={{ color: 'var(--text-dim)' }}>{ph.label || 'Telefon'}</p>
            <p className="whitespace-nowrap text-[15px] font-bold tracking-wide sm:text-[17px]">{ph.number}</p>
          </div>
          <IconBtn icon={faCopy} label="Nusxa olish" onClick={() => copy(ph.number)} />
          <IconBtn icon={faPhone} label="Qo‘ng‘iroq qilish" href={telHref(ph.number)} />
        </div>
      ))}

      {p.contacts.map((ct) => (
        <div key={ct.id} className="space-y-1 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
          {ct.name && (
            <p className="flex items-start gap-3">
              <FontAwesomeIcon icon={faUser} className="mt-1 w-4 text-[12px]" style={{ color: 'var(--text-dim)' }} />
              <span className="min-w-0">
                <span className="block text-[14px] font-semibold">{ct.name}</span>
                {ct.role && <span className="block text-[11.5px]" style={{ color: 'var(--text-dim)' }}>{ct.role}</span>}
              </span>
            </p>
          )}
          {ct.phone && (
            <a href={telHref(ct.phone)} className="flex items-center gap-3 text-[13px]">
              <FontAwesomeIcon icon={faPhone} className="w-4 text-[12px]" style={{ color: 'var(--text-dim)' }} />{ct.phone}
            </a>
          )}
          {ct.telegram && (
            <a href={tgHref(ct.telegram)} target="_blank" rel="noreferrer" className="flex items-center gap-3 text-[13px]" style={{ color: BRAND }}>
              <FontAwesomeIcon icon={faTelegram} className="w-4 text-[13px]" />{ct.telegram}
              <FontAwesomeIcon icon={faArrowUpRightFromSquare} className="text-[10px]" />
            </a>
          )}
          {ct.note && <p className="whitespace-pre-wrap pl-7 text-[12.5px] leading-relaxed">{ct.note}</p>}
        </div>
      ))}

      {p.note && <p className="whitespace-pre-wrap border-t pt-3 text-[12.5px] leading-relaxed" style={{ borderColor: 'var(--border)' }}>{p.note}</p>}

      {!p.contacts.length && !p.note && (
        <p className="flex items-center gap-2 border-t pt-3 text-[12.5px]" style={{ borderColor: 'var(--border)', color: 'var(--text-dim)' }}>
          <FontAwesomeIcon icon={faCircleInfo} />Qo‘shimcha kontakt yoki izoh kiritilmagan
        </p>
      )}

      <div className="mt-auto">
        {tg ? (
          <a href={tgHref(tg.telegram)} target="_blank" rel="noreferrer"
             className="flex w-full items-center justify-center gap-2 rounded-xl border py-2 text-[13px] font-semibold"
             style={{ borderColor: 'var(--border)' }}>
            <FontAwesomeIcon icon={faTelegram} />Telegramda yozish
          </a>
        ) : (
          <button onClick={onEdit} className="flex w-full items-center justify-center gap-2 rounded-xl border py-2 text-[13px] font-semibold"
                  style={{ borderColor: 'var(--border)' }}>
            <FontAwesomeIcon icon={faPlus} />Kontakt yoki izoh qo‘shish
          </button>
        )}
      </div>
    </article>
  );
}

/* ── Hamkor qo'shish / tahrirlash ──────────────────────────────── */
const emptyContact = () => ({ id: null, name: '', role: '', phone: '', telegram: '', note: '' });

function PartnerEditor({ open, partner, defaultCategory, categories, onClose, onSaved }) {
  const act = usePartnerAction();
  const [f, setF] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    if (!open) return;
    setErr(null);
    setF(partner ? {
      name: partner.name, category: partner.category, note: partner.note || '',
      phones: partner.phones.length ? partner.phones.map((x) => ({ ...x, label: x.label || '' })) : [{ label: 'Call Center', number: '' }],
      contacts: partner.contacts.map((x) => ({ ...emptyContact(), ...Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v ?? ''])) })),
    } : { name: '', category: defaultCategory || 'pochta', note: '', phones: [{ label: 'Call Center', number: '' }], contacts: [] });
  }, [open, partner, defaultCategory]);

  if (!f) return null;
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const setPhone = (i, k, v) => set('phones', f.phones.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
  const setContact = (i, k, v) => set('contacts', f.contacts.map((p, j) => (j === i ? { ...p, [k]: v } : p)));

  const save = (e) => {
    e.preventDefault();
    setErr(null);
    act.mutate(partner ? { kind: 'update', id: partner.id, data: f } : { kind: 'add', data: f }, {
      onSuccess: (res) => { onSaved(partner ? 'Hamkor saqlandi' : `«${res.data.name}» qo‘shildi`); onClose(); },
      onError: (e2) => setErr(e2.message),
    });
  };

  return (
    <Sheet open={open} title={partner ? `${partner.name} — tahrirlash` : 'Yangi hamkor'} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <div>
            <p className="mb-1.5 text-[12px] font-semibold">Nomi</p>
            <input value={f.name} onChange={(e) => set('name', e.target.value)} maxLength={80} placeholder="Masalan: Yandex Dostavka"
                   className={inputCls} style={inputStyle} autoFocus={!partner} />
          </div>
          <div>
            <p className="mb-1.5 text-[12px] font-semibold">Turi</p>
            <select value={f.category} onChange={(e) => set('category', e.target.value)} className={inputCls} style={inputStyle}>
              {Object.entries(categories || {}).map(([k, v]) => <option key={k} value={k}>{v.replace(' hamkorlari', '').replace(' hamkorlar', '')}</option>)}
            </select>
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-[12px] font-semibold">Telefonlar</p>
          <div className="space-y-2">
            {f.phones.map((p, i) => (
              <div key={i} className="flex gap-2">
                <input value={p.label} onChange={(e) => setPhone(i, 'label', e.target.value)} placeholder="Call Center" maxLength={40}
                       className="w-28 shrink-0 rounded-lg border px-3 py-2 text-[13px] outline-none sm:w-36" style={inputStyle} />
                <input value={p.number} onChange={(e) => setPhone(i, 'number', e.target.value)} placeholder="1165 yoki 71 207 08 09" inputMode="tel"
                       className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-[13px] outline-none" style={inputStyle} />
                <IconBtn icon={faXmark} label="Olib tashlash" onClick={() => set('phones', f.phones.filter((_, j) => j !== i))} />
              </div>
            ))}
          </div>
          {f.phones.length < 6 && (
            <button type="button" onClick={() => set('phones', [...f.phones, { label: '', number: '' }])}
                    className="mt-2 text-[12.5px] font-medium" style={{ color: BRAND }}>
              <FontAwesomeIcon icon={faPlus} className="mr-1" />Telefon qo‘shish
            </button>
          )}
        </div>

        <div>
          <p className="mb-1.5 text-[12px] font-semibold">Mas’ul kontaktlar</p>
          <div className="space-y-2">
            {f.contacts.map((c, i) => (
              <div key={i} className="space-y-2 rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
                <div className="flex gap-2">
                  <input value={c.name} onChange={(e) => setContact(i, 'name', e.target.value)} placeholder="Ism familiya" maxLength={80}
                         className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-[13px] outline-none" style={inputStyle} />
                  <IconBtn icon={faXmark} label="Kontaktni olib tashlash" onClick={() => set('contacts', f.contacts.filter((_, j) => j !== i))} />
                </div>
                <input value={c.role} onChange={(e) => setContact(i, 'role', e.target.value)} placeholder="Lavozimi: muammolar bo‘yicha menejer" maxLength={120}
                       className={inputCls} style={inputStyle} />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input value={c.phone} onChange={(e) => setContact(i, 'phone', e.target.value)} placeholder="Telefon" inputMode="tel"
                         className={inputCls} style={inputStyle} />
                  <input value={c.telegram} onChange={(e) => setContact(i, 'telegram', e.target.value)} placeholder="Telegram: @nom yoki t.me/nom"
                         className={inputCls} style={inputStyle} />
                </div>
                <textarea value={c.note} onChange={(e) => setContact(i, 'note', e.target.value)} rows={2} maxLength={600}
                          placeholder="Qachon murojaat qilinadi: jo‘natma kechiksa…" className={`${inputCls} resize-y`} style={inputStyle} />
              </div>
            ))}
          </div>
          {f.contacts.length < 8 && (
            <button type="button" onClick={() => set('contacts', [...f.contacts, emptyContact()])}
                    className="mt-2 text-[12.5px] font-medium" style={{ color: BRAND }}>
              <FontAwesomeIcon icon={faPlus} className="mr-1" />Kontakt qo‘shish
            </button>
          )}
        </div>

        <div>
          <p className="mb-1.5 text-[12px] font-semibold">Izoh</p>
          <textarea value={f.note} onChange={(e) => set('note', e.target.value)} rows={2} maxLength={1000}
                    placeholder="Ish vaqti, shartnoma, boshqa ma’lumot" className={`${inputCls} resize-y`} style={inputStyle} />
        </div>

        {err && <p className="rounded-lg px-3 py-2 text-[12px]" style={{ background: soft(BAD, 10), color: BAD }}><FontAwesomeIcon icon={faTriangleExclamation} className="mr-1.5" />{err}</p>}

        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl border py-2.5 text-[13px] font-medium" style={{ borderColor: 'var(--border)' }}>Bekor qilish</button>
          <button type="submit" disabled={act.isPending} className="flex-[2] rounded-xl py-2.5 text-[13px] font-semibold text-white disabled:opacity-60" style={{ background: BRAND }}>
            {act.isPending ? <FontAwesomeIcon icon={faSpinner} spin /> : partner ? 'Saqlash' : 'Hamkor qo‘shish'}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

/* ── Qoida qo'shish / tahrirlash ───────────────────────────────── */
function NoteEditor({ open, note, partners, defaultPartner, onClose, onSaved }) {
  const act = usePartnerAction();
  const [f, setF] = useState({ partnerId: '', title: '', text: '' });
  const [err, setErr] = useState(null);
  useEffect(() => {
    if (open) {
      setErr(null);
      setF({ partnerId: note ? (note.partnerId || '') : (defaultPartner || ''), title: note?.title || '', text: note?.text || '' });
    }
  }, [open, note, defaultPartner]);

  const save = (e) => {
    e.preventDefault();
    setErr(null);
    const data = { ...f, partnerId: f.partnerId || null };
    act.mutate(note ? { kind: 'updateNote', id: note.id, data } : { kind: 'addNote', data }, {
      onSuccess: () => { onSaved(note ? 'Qoida saqlandi' : 'Qoida qo‘shildi'); onClose(); },
      onError: (e2) => setErr(e2.message),
    });
  };

  return (
    <Sheet open={open} title={note ? 'Qoidani tahrirlash' : 'Qoida yoki eslatma'} onClose={onClose}>
      <form onSubmit={save} className="space-y-3">
        <div>
          <p className="mb-1.5 text-[12px] font-semibold">Qaysi hamkorga tegishli</p>
          <select value={f.partnerId} onChange={(e) => setF({ ...f, partnerId: e.target.value })} className={inputCls} style={inputStyle}>
            <option value="">Umumiy — hamma hamkorga</option>
            {partners.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div>
          <p className="mb-1.5 text-[12px] font-semibold">Sarlavha</p>
          <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={120} placeholder="Muammo yuzaga kelsa"
                 className={inputCls} style={inputStyle} autoFocus />
        </div>
        <div>
          <p className="mb-1.5 text-[12px] font-semibold">Nima qilish kerak</p>
          <textarea value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} rows={4} maxLength={1500}
                    placeholder="Kechikkan jo‘natma bo‘yicha menejerga Telegram orqali yozing…" className={`${inputCls} resize-y`} style={inputStyle} />
        </div>
        {err && <p className="text-[12px]" style={{ color: BAD }}>{err}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl border py-2.5 text-[13px] font-medium" style={{ borderColor: 'var(--border)' }}>Bekor qilish</button>
          <button type="submit" disabled={act.isPending} className="flex-[2] rounded-xl py-2.5 text-[13px] font-semibold text-white disabled:opacity-60" style={{ background: BRAND }}>
            {act.isPending ? <FontAwesomeIcon icon={faSpinner} spin /> : 'Saqlash'}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

/* ── Doimiy ma'lumotlar paneli ─────────────────────────────────── */
function NotesPanel({ notes, partners, onAdd, onEdit, onRemove }) {
  const byId = new Map(partners.map((p) => [p.id, p]));
  return (
    <section className="rounded-2xl border p-4" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
      <header className="mb-3 border-b pb-3" style={{ borderColor: 'var(--border)' }}>
        <h2 className="text-[16px] font-bold">Doimiy ma’lumotlar</h2>
        <p className="text-[12px]" style={{ color: 'var(--text-dim)' }}>Operator uchun qoidalar va eslatmalar</p>
      </header>
      <div className="space-y-3">
        {notes.length === 0 && (
          <p className="text-[12.5px]" style={{ color: 'var(--text-dim)' }}>Hali qoida yozilmagan.</p>
        )}
        {notes.map((n) => {
          const p = n.partnerId ? byId.get(n.partnerId) : null;
          const c = p ? colorOf(p.name) : 'var(--text-dim)';
          return (
            <div key={n.id} className="group border-b pb-3" style={{ borderColor: 'var(--border)' }}>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11.5px] font-semibold"
                      style={{ background: soft(p ? c : BRAND, 14), color: p ? c : BRAND, border: `1px solid ${soft(p ? c : BRAND, 35)}` }}>
                  <FontAwesomeIcon icon={p ? faBox : faCircleInfo} className="text-[10px]" />
                  {p ? p.name : (n.partnerName ? `${n.partnerName} (o‘chirilgan)` : 'Umumiy')}
                </span>
                <span className="flex-1" />
                <Menu items={[
                  { label: 'Tahrirlash', icon: faPen, onClick: () => onEdit(n) },
                  { label: 'O‘chirish', icon: faTrash, onClick: () => onRemove(n), danger: true },
                ]} />
              </div>
              {n.title && <p className="mt-1.5 text-[14.5px] font-bold">{n.title}</p>}
              {n.text && <p className="mt-0.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed">{n.text}</p>}
              <p className="mt-1 text-[10.5px]" style={{ color: 'var(--text-dim)' }}>{n.updatedBy} · {relative(n.updatedAt)}</p>
            </div>
          );
        })}
        <button onClick={onAdd} className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed py-3 text-[13px] font-medium"
                style={{ borderColor: 'var(--text-dim)' }}>
          <FontAwesomeIcon icon={faPlus} />Qoida yoki eslatma qo‘shish
        </button>
      </div>
    </section>
  );
}

/* ── Mahsulot hamkorlari ───────────────────────────────────────── */
function BrandChips({ brands, max = 3 }) {
  if (!brands.length) return <span className="text-[12px]" style={{ color: 'var(--text-dim)' }}>—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {brands.slice(0, max).map((b) => (
        <span key={b.title} className="rounded-md px-1.5 py-0.5 text-[11px] font-medium" style={{ background: soft(BRAND, 14), color: 'var(--text)' }}>{b.title}</span>
      ))}
      {brands.length > max && <span className="px-1 text-[11px]" style={{ color: 'var(--text-dim)' }}>+{brands.length - max}</span>}
    </span>
  );
}

function PhoneCell({ phones }) {
  if (!phones.length) return <span className="text-[12px] italic" style={{ color: 'var(--text-dim)' }}>kiritilmagan</span>;
  return <a href={telHref(phones[0])} onClick={(e) => e.stopPropagation()} className="whitespace-nowrap text-[12.5px]">{phones[0]}{phones.length > 1 ? ` +${phones.length - 1}` : ''}</a>;
}

function ProductPartners({ rows, meta, isLoading, error, refetch, onOpen }) {
  return (
    <section className="rounded-2xl border p-4" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
      <header className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="text-[17px] font-bold">Mahsulot hamkorlari</h2>
        <span className="text-[12px]" style={{ color: 'var(--text-dim)' }}>
          <FontAwesomeIcon icon={faRotate} className="mr-1.5" />Product manager sahifasidan olinadi
        </span>
      </header>
      {isLoading ? (
        <div className="flex h-24 items-center justify-center"><FontAwesomeIcon icon={faSpinner} spin style={{ color: 'var(--text-dim)' }} /></div>
      ) : error ? (
        <p className="text-[12.5px]" style={{ color: BAD }}>
          <FontAwesomeIcon icon={faTriangleExclamation} className="mr-1.5" />{error.message}
          <button onClick={() => refetch()} className="ml-2 underline">Qayta urinish</button>
        </p>
      ) : rows.length === 0 ? (
        <p className="text-[12.5px]" style={{ color: 'var(--text-dim)' }}>Mos hamkor topilmadi</p>
      ) : (
        <>
          {/* Kompyuter: jadval */}
          <div className="hidden overflow-hidden rounded-xl border md:block" style={{ borderColor: 'var(--border)' }}>
            <table className="w-full text-left text-[13px]">
              <thead style={{ background: 'var(--surface-2)', color: 'var(--text-dim)' }}>
                <tr className="text-[12px]">
                  <th className="px-3 py-2 font-medium">Hamkor</th>
                  <th className="px-3 py-2 font-medium">Brendlar</th>
                  <th className="px-3 py-2 font-medium">Telefon raqami</th>
                  <th className="px-3 py-2 font-medium">Filiallari</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} onClick={() => onOpen(r)} className="cursor-pointer border-t" style={{ borderColor: 'var(--border)' }}>
                    <td className="px-3 py-2.5">
                      <span className="flex items-center gap-2.5 font-semibold">
                        <FontAwesomeIcon icon={faBuilding} className="text-[12px]" style={{ color: 'var(--text-dim)' }} />
                        <span className="min-w-0">
                          <span className="block truncate">{r.name}</span>
                          {r.status === 'paused' && <span className="text-[10.5px] font-normal" style={{ color: GOLD }}>to‘xtatilgan</span>}
                        </span>
                      </span>
                    </td>
                    <td className="px-3 py-2.5"><BrandChips brands={r.brands} /></td>
                    <td className="px-3 py-2.5"><PhoneCell phones={r.phones} /></td>
                    <td className="whitespace-nowrap px-3 py-2.5">{r.branches.length} ta filial</td>
                    <td className="pr-3"><FontAwesomeIcon icon={faChevronRight} className="text-[11px]" style={{ color: 'var(--text-dim)' }} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Telefon: kartalar */}
          <div className="space-y-2 md:hidden">
            {rows.map((r) => (
              <button key={r.id} onClick={() => onOpen(r)} className="block w-full rounded-xl border p-3 text-left" style={{ borderColor: 'var(--border)' }}>
                <span className="flex items-center gap-2 text-[13.5px] font-semibold">
                  <FontAwesomeIcon icon={faBuilding} className="text-[12px]" style={{ color: 'var(--text-dim)' }} />
                  <span className="min-w-0 flex-1 truncate">{r.name}</span>
                  <span className="text-[11.5px] font-normal" style={{ color: 'var(--text-dim)' }}>{r.branches.length} ta filial</span>
                </span>
                <span className="mt-1.5 block"><BrandChips brands={r.brands} /></span>
                <span className="mt-1.5 block"><PhoneCell phones={r.phones} /></span>
              </button>
            ))}
          </div>
        </>
      )}
      <p className="mt-3 flex items-start gap-2 text-[12px]" style={{ color: 'var(--text-dim)' }}>
        <FontAwesomeIcon icon={faCircleInfo} className="mt-0.5" />
        <span>
          Mahsulot hamkorlari ma’lumotlari product manager sahifasida tahrirlanadi.
          {meta && meta.withPhone < rows.length && ` Telefon kiritilgan: ${meta.withPhone} / ${rows.length}.`}
        </span>
      </p>
    </section>
  );
}

function ProductPartnerSheet({ r, onClose }) {
  return (
    <Sheet open={Boolean(r)} title={r?.name || ''} onClose={onClose}>
      {r && (
        <div className="space-y-4 text-[13px]">
          <div className="space-y-2">
            {r.phones.length ? r.phones.map((ph) => (
              <a key={ph} href={telHref(ph)} className="flex items-center gap-3 font-semibold">
                <FontAwesomeIcon icon={faPhone} className="w-4 text-[12px]" style={{ color: 'var(--text-dim)' }} />{ph}
              </a>
            )) : (
              <p className="flex items-center gap-3" style={{ color: 'var(--text-dim)' }}>
                <FontAwesomeIcon icon={faPhone} className="w-4 text-[12px]" />Telefon kiritilmagan — product managerdan so‘rang
              </p>
            )}
            {r.telegram && (
              <a href={tgHref(r.telegram)} target="_blank" rel="noreferrer" className="flex items-center gap-3" style={{ color: BRAND }}>
                <FontAwesomeIcon icon={faTelegram} className="w-4" />{r.telegram}
              </a>
            )}
            {r.contactName && <p className="flex items-center gap-3"><FontAwesomeIcon icon={faUser} className="w-4 text-[12px]" style={{ color: 'var(--text-dim)' }} />{r.contactName}</p>}
            {r.workHours && <p className="flex items-center gap-3"><FontAwesomeIcon icon={faClock} className="w-4 text-[12px]" style={{ color: 'var(--text-dim)' }} />{r.workHours}</p>}
          </div>

          <div>
            <p className="mb-1.5 text-[12px] font-semibold" style={{ color: 'var(--text-dim)' }}>Filiallar · {r.branches.length}</p>
            <div className="divide-y rounded-xl border" style={{ borderColor: 'var(--border)' }}>
              {r.branches.map((b) => (
                <div key={b.id} className="flex items-start gap-3 px-3 py-2" style={{ borderColor: 'var(--border)' }}>
                  <FontAwesomeIcon icon={faLocationDot} className="mt-1 w-3 text-[12px]" style={{ color: b.main ? BRAND : 'var(--text-dim)' }} />
                  <div className="min-w-0">
                    <p className="font-medium">{b.name}{b.main && <span className="ml-2 text-[10.5px] font-normal" style={{ color: 'var(--text-dim)' }}>asosiy</span>}</p>
                    {(b.address || b.landmark) && <p className="text-[12px]" style={{ color: 'var(--text-dim)' }}>{[b.address, b.landmark].filter(Boolean).join(' · ')}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-[12px] font-semibold" style={{ color: 'var(--text-dim)' }}>
              Brendlar · {r.activeProducts} ta faol mahsulot{r.products !== r.activeProducts ? ` (jami ${r.products})` : ''}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {r.brands.length ? r.brands.map((b) => (
                <span key={b.title} className="rounded-md px-2 py-0.5 text-[12px]" style={{ background: soft(BRAND, 12) }}>
                  {b.title} <span style={{ color: 'var(--text-dim)' }}>{b.count}</span>
                </span>
              )) : <span style={{ color: 'var(--text-dim)' }}>Brend belgilanmagan</span>}
            </div>
          </div>

          {r.terms && <div><p className="mb-1 text-[12px] font-semibold" style={{ color: 'var(--text-dim)' }}>Hamkorlik shartlari</p><p className="whitespace-pre-wrap">{r.terms}</p></div>}
          {r.note && <div><p className="mb-1 text-[12px] font-semibold" style={{ color: 'var(--text-dim)' }}>Izoh</p><p className="whitespace-pre-wrap">{r.note}</p></div>}
        </div>
      )}
    </Sheet>
  );
}

/* ── Sahifa ────────────────────────────────────────────────────── */
export default function Partners({ onMenu }) {
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [editor, setEditor] = useState(null);       // null | {partner?}
  const [noteEd, setNoteEd] = useState(null);       // null | {note?, partnerId?}
  const [confirm, setConfirm] = useState(null);     // {kind, item}
  const [prodOpen, setProdOpen] = useState(null);
  const [toast, setToast] = useToast();

  const list = usePartners();
  const prod = useProductPartners();
  const act = usePartnerAction();

  const partners = list.data?.data?.partners || [];
  const notes = list.data?.data?.notes || [];
  const categories = list.data?.data?.categories || {};
  const prodRows = prod.data?.data || [];

  const fp = useMemo(() => partners.filter((p) => matches(q, [
    p.name, p.note, ...p.phones.map((x) => `${x.label} ${x.number}`),
    ...p.contacts.map((c) => [c.name, c.role, c.phone, c.telegram, c.note].join(' ')),
  ])), [partners, q]);
  const fprod = useMemo(() => prodRows.filter((r) => matches(q, [
    r.name, r.contactName, r.address, ...r.phones, ...r.brands.map((b) => b.title), ...r.branches.map((b) => `${b.name} ${b.address || ''}`),
  ])), [prodRows, q]);
  const fnotes = useMemo(() => notes.filter((n) => {
    const p = partners.find((x) => x.id === n.partnerId);
    return matches(q, [n.title, n.text, p?.name]);
  }), [notes, partners, q]);

  const cats = Object.keys(categories).filter((k) => partners.some((p) => p.category === k));
  const TABS = [
    { key: 'all', label: 'Barchasi' },
    ...cats.map((k) => ({ key: k, label: categories[k] })),
    { key: 'products', label: 'Mahsulot hamkorlari' },
  ];
  const showCats = tab === 'all' ? cats : cats.includes(tab) ? [tab] : [];
  const showProducts = tab === 'all' || tab === 'products';

  const doRemove = () => {
    const { kind, item } = confirm;
    act.mutate({ kind: kind === 'partner' ? 'remove' : 'removeNote', id: item.id }, {
      onSuccess: () => { setToast(kind === 'partner' ? `«${item.name}» o‘chirildi` : 'Qoida o‘chirildi'); setConfirm(null); },
      onError: (e) => setToast(`Xato: ${e.message}`),
    });
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-3 border-b px-4 py-3" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
        <button onClick={onMenu} aria-label="Menyu" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border lg:hidden"
                style={{ borderColor: 'var(--border)', color: 'var(--text-dim)' }}>
          <FontAwesomeIcon icon={faBars} className="text-xs" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 text-[17px] font-bold">
            Hamkorlar
            {(list.isFetching || prod.isFetching) && <FontAwesomeIcon icon={faSpinner} spin className="text-[11px]" style={{ color: 'var(--text-dim)' }} />}
          </h1>
          <p className="truncate text-[12px]" style={{ color: 'var(--text-dim)' }}>Kontaktlar, filiallar va hamkorlik bo‘yicha ma’lumotlar</p>
        </div>
        <button onClick={() => setEditor({})} className="flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-[13px] font-semibold text-white" style={{ background: BRAND }}>
          <FontAwesomeIcon icon={faPlus} /><span className="hidden sm:inline">Hamkor qo‘shish</span>
        </button>
      </header>

      <div className="no-scrollbar flex-1 overflow-y-auto">
        <div className="space-y-3 px-4 pt-3">
          <div className="relative">
            <FontAwesomeIcon icon={faMagnifyingGlass} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[12px]" style={{ color: 'var(--text-dim)' }} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Hamkor, brend yoki telefon bo‘yicha qidirish"
                   className="w-full rounded-xl border py-2.5 pl-9 pr-9 text-[13px] outline-none"
                   style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }} />
            {q && (
              <button onClick={() => setQ('')} aria-label="Tozalash" className="absolute right-3 top-1/2 -translate-y-1/2 text-[12px]" style={{ color: 'var(--text-dim)' }}>
                <FontAwesomeIcon icon={faXmark} />
              </button>
            )}
          </div>
          <div className="no-scrollbar flex gap-2 overflow-x-auto">
            {TABS.map((t) => {
              const faol = t.key === tab;
              return (
                <button key={t.key} onClick={() => setTab(t.key)}
                        className="shrink-0 rounded-xl border px-4 py-2 text-[12.5px] font-semibold"
                        style={{ borderColor: faol ? BRAND : 'var(--border)', background: faol ? soft(BRAND, 14) : 'var(--surface)', color: faol ? BRAND : 'var(--text)' }}>
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {list.error ? (
          <div className="p-8 text-center">
            <FontAwesomeIcon icon={faTriangleExclamation} className="mb-2 text-2xl" style={{ color: BAD }} />
            <p className="mb-3 text-xs" style={{ color: 'var(--text-dim)' }}>{list.error.message}</p>
            <button onClick={() => list.refetch()} className="rounded-lg px-3 py-1.5 text-xs font-medium text-white" style={{ background: BRAND }}>Qayta urinish</button>
          </div>
        ) : (
          <div className="grid gap-4 p-4 xl:grid-cols-[minmax(0,1fr)_330px]">
            <div className="min-w-0 space-y-4">
              {list.isLoading && <div className="flex h-24 items-center justify-center"><FontAwesomeIcon icon={faSpinner} spin style={{ color: 'var(--text-dim)' }} /></div>}
              {showCats.map((k) => {
                const items = fp.filter((p) => p.category === k);
                if (q && !items.length) return null;
                return (
                  <section key={k} className="rounded-2xl border p-4" style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}>
                    <header className="mb-3 flex items-center gap-2">
                      <h2 className="flex-1 text-[17px] font-bold">{categories[k]}</h2>
                      <button onClick={() => setEditor({ category: k })} className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold text-white" style={{ background: BRAND }}>
                        <FontAwesomeIcon icon={faPlus} />Qo‘shish
                      </button>
                    </header>
                    <div className="grid gap-3 md:grid-cols-2">
                      {items.map((p) => (
                        <PartnerCard key={p.id} p={p} categories={categories} onToast={setToast}
                                     onEdit={() => setEditor({ partner: p })}
                                     onRemove={() => setConfirm({ kind: 'partner', item: p })} />
                      ))}
                    </div>
                  </section>
                );
              })}
              {showProducts && (
                <ProductPartners rows={fprod} meta={prod.data?.meta} isLoading={prod.isLoading} error={prod.error}
                                 refetch={prod.refetch} onOpen={setProdOpen} />
              )}
            </div>

            <aside className="space-y-4">
              <NotesPanel notes={fnotes} partners={partners}
                          onAdd={() => setNoteEd({})} onEdit={(n) => setNoteEd({ note: n })}
                          onRemove={(n) => setConfirm({ kind: 'note', item: n })} />
              <div className="flex gap-3 rounded-2xl border p-4" style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
                <FontAwesomeIcon icon={faAddressBook} className="mt-0.5 text-[15px]" style={{ color: 'var(--text-dim)' }} />
                <div>
                  <p className="text-[14px] font-bold">Yangi hamkor qo‘shish</p>
                  <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--text-dim)' }}>
                    Pochta yoki boshqa xizmat hamkori: telefon, mas’ul kontakt, Telegram va izoh. Mahsulot hamkorlari esa product manager sahifasida qo‘shiladi.
                  </p>
                  <button onClick={() => setEditor({})} className="mt-2 text-[12.5px] font-semibold" style={{ color: BRAND }}>
                    <FontAwesomeIcon icon={faPlus} className="mr-1" />Hamkor qo‘shish
                  </button>
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>

      <PartnerEditor open={Boolean(editor)} partner={editor?.partner || null} defaultCategory={editor?.category} categories={categories}
                     onClose={() => setEditor(null)} onSaved={setToast} key={editor?.partner?.id || editor?.category || 'new'} />
      <NoteEditor open={Boolean(noteEd)} note={noteEd?.note || null} partners={partners} defaultPartner={noteEd?.partnerId}
                  onClose={() => setNoteEd(null)} onSaved={setToast} />
      <ProductPartnerSheet r={prodOpen} onClose={() => setProdOpen(null)} />

      <Sheet open={Boolean(confirm)} title="O‘chirishni tasdiqlang" onClose={() => setConfirm(null)}>
        {confirm && (
          <div className="space-y-3 text-[13px]">
            <p>
              {confirm.kind === 'partner'
                ? <>«<b>{confirm.item.name}</b>» va uning barcha telefon/kontaktlari o‘chiriladi. Unga tegishli qoidalar «Umumiy» bo‘lib qoladi.</>
                : <>Qoida o‘chiriladi: «<b>{confirm.item.title || confirm.item.text?.slice(0, 60)}</b>».</>}
            </p>
            <div className="flex gap-2">
              <button onClick={() => setConfirm(null)} className="flex-1 rounded-xl border py-2.5 font-medium" style={{ borderColor: 'var(--border)' }}>Yo‘q</button>
              <button onClick={doRemove} disabled={act.isPending} className="flex-1 rounded-xl py-2.5 font-semibold text-white disabled:opacity-60" style={{ background: BAD }}>
                {act.isPending ? <FontAwesomeIcon icon={faSpinner} spin /> : 'O‘chirish'}
              </button>
            </div>
          </div>
        )}
      </Sheet>

      {toast && (
        <div className="fade-in pointer-events-none fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-xl px-4 py-2.5 text-[13px] font-medium text-white shadow-lg"
             style={{ background: toast.startsWith('Xato') ? BAD : 'oklch(0.3 0.02 260)' }}>
          {toast.startsWith('Xato') ? null : <FontAwesomeIcon icon={faCheck} className="mr-2" style={{ color: OK }} />}{toast}
        </div>
      )}
    </div>
  );
}
