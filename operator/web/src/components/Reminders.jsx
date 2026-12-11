/**
 * Eslatmalar bo'limi — operatorlarning ichki vazifalari.
 *
 * Mijoz bilan gaplashilgan, lekin masala darhol yopilmagan («ertaga ish
 * vaqtida hal qilamiz») yoki qayerdadir muammo topilgan — operator shu
 * zahoti eslatma yozadi, muddat va mas'ulni belgilaydi. Eslatma
 * bajarilmaguncha faol qoladi; muddati kelganda mas'ulning yon
 * menyusida qizil belgi chiqadi.
 *
 * Ro'yxat uch guruhda: Kechikkan → Bugun → Keyingi. Kompyuterda o'ngda
 * tafsilot paneli, telefonda tanlangan eslatma butun ekranni egallaydi
 * (Support bo'limi bilan bir xil yondashuv).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faArrowLeft, faArrowUpRightFromSquare, faBars, faBell, faCalendarDays, faCheck, faCircleCheck,
  faCircleInfo, faClock, faClockRotateLeft, faEllipsis, faFileLines, faMagnifyingGlass, faPen,
  faPhone, faPlus, faRotate, faRotateLeft, faSpinner, faTrash, faTriangleExclamation, faUser,
  faUserGroup, faXmark, faReceipt, faCopy,
} from '@fortawesome/free-solid-svg-icons';
import { useReminderAction, useReminderOperators, useReminderOrder, useReminders } from '../hooks/useReminders';
import { useNow } from '../hooks/useNow';
import { dateTime, money, phone as fmtPhone, relative, telHref } from '../lib/format';
import { orderStatus } from '../config/board';
import Sheet from './Sheet';
import ReminderEditor from './ReminderEditor';
import {
  BAD, BRAND, GROUPS, OK, WARN, fromInput, fullWhen, groupOf, initials, lateText, quickTimes, soft,
  toInput, whenLabel,
} from './reminderTime';

function useDebounced(v, ms) {
  const [d, setD] = useState(v);
  useEffect(() => { const t = setTimeout(() => setD(v), ms); return () => clearTimeout(t); }, [v, ms]);
  return d;
}

function Avatar({ name, size = 7 }) {
  const px = size * 4;
  return (
    <span className="flex shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
          style={{ width: px, height: px, background: name ? BRAND : 'var(--text-dim)' }}>
      {name ? initials(name) : <FontAwesomeIcon icon={faUserGroup} className="text-[10px]" />}
    </span>
  );
}

function TimePill({ r, now }) {
  if (r.status === 'done') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11.5px] font-medium"
            style={{ background: soft(OK, 12), color: OK }}>
        <FontAwesomeIcon icon={faCircleCheck} className="text-[10px]" />
        {whenLabel(r.doneAt, now)}
      </span>
    );
  }
  const late = Date.parse(r.dueAt) < now;
  const kun = groupOf(r.dueAt, now) === 'next';
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1 text-[11.5px] font-medium"
          style={{
            background: late ? soft(BAD, 12) : 'var(--surface-2)',
            color: late ? BAD : 'var(--text)',
            border: `1px solid ${late ? soft(BAD, 30) : 'var(--border)'}`,
          }}>
      <FontAwesomeIcon icon={kun ? faCalendarDays : faClock} className="text-[10px]" style={{ opacity: 0.8 }} />
      {whenLabel(r.dueAt, now)}
      {late && <span className="hidden sm:inline">· {lateText(r.dueAt, now)}</span>}
    </span>
  );
}

/* ── Ro'yxat qatori ─────────────────────────────────────────────── */
function Row({ r, now, active, onOpen, onToggle, busy }) {
  const done = r.status === 'done';
  const sub = [r.customer?.name || (r.customer?.phone && fmtPhone(r.customer.phone)), r.order?.number]
    .filter(Boolean).join(' · ');
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => { if (e.key === 'Enter') onOpen(); }}
      className="flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors"
      style={{
        background: active ? soft(BRAND, 8) : 'var(--surface)',
        borderColor: active ? BRAND : 'var(--border)',
      }}
    >
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); onToggle(); }}
        disabled={busy}
        aria-label={done ? 'Qayta ochish' : 'Bajarildi deb belgilash'}
        title={done ? 'Qayta ochish' : 'Bajarildi'}
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors"
        style={{
          borderColor: done ? OK : 'var(--text-dim)',
          background: done ? OK : 'transparent',
          color: 'white',
        }}
      >
        {busy ? <FontAwesomeIcon icon={faSpinner} spin className="text-[9px]" style={{ color: 'var(--text-dim)' }} />
          : done && <FontAwesomeIcon icon={faCheck} className="text-[9px]" />}
      </button>

      <div className="min-w-0 flex-1">
        <p className={`truncate text-[13.5px] font-semibold ${done ? 'line-through opacity-60' : ''}`}>{r.title}</p>
        <p className="truncate text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
          {sub || <span className="italic">{r.note ? r.note.slice(0, 80) : 'Mijozga bog‘lanmagan'}</span>}
        </p>
      </div>

      <TimePill r={r} now={now} />

      <span className="hidden h-7 w-px sm:block" style={{ background: 'var(--border)' }} />
      <span className="hidden w-28 items-center gap-2 sm:flex">
        <Avatar name={r.assignee?.name} />
        <span className="truncate text-[12px]">{r.assignee?.name?.split(' ')[0] || 'Jamoa'}</span>
      </span>
    </div>
  );
}

/* ── «Keyinga surish» ───────────────────────────────────────────── */
function SnoozeSheet({ r, onClose, onDone }) {
  const act = useReminderAction();
  const [custom, setCustom] = useState('');
  const [err, setErr] = useState(null);
  const variants = useMemo(() => quickTimes(Date.now()), []);

  useEffect(() => {
    if (r) { setCustom(toInput(variants.find((v) => v.key === 'tomorrow9').at)); setErr(null); }
  }, [r, variants]);

  const go = (iso) => {
    setErr(null);
    act.mutate({ kind: 'snooze', id: r.id, data: { dueAt: iso } }, {
      onSuccess: () => { onDone(`Surildi — ${fullWhen(iso)}`); onClose(); },
      onError: (e) => setErr(e.message),
    });
  };

  return (
    <Sheet open={Boolean(r)} title="Keyinga surish" onClose={onClose}>
      {r && (
        <div className="space-y-3">
          <p className="truncate text-[12.5px]" style={{ color: 'var(--text-dim)' }}>
            «{r.title}» · hozir: {fullWhen(r.dueAt)}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {variants.map((v) => (
              <button key={v.key} type="button" disabled={act.isPending} onClick={() => go(v.at.toISOString())}
                      className="rounded-xl border px-3 py-2.5 text-left text-[13px] font-medium disabled:opacity-60"
                      style={{ borderColor: 'var(--border)' }}>
                {v.label}
                <span className="block text-[11px] font-normal" style={{ color: 'var(--text-dim)' }}>{fullWhen(v.at)}</span>
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input type="datetime-local" value={custom} onChange={(e) => setCustom(e.target.value)}
                   className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-[13px] outline-none"
                   style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text)' }} />
            <button type="button" disabled={act.isPending || !fromInput(custom)} onClick={() => go(fromInput(custom))}
                    className="rounded-lg px-4 text-[13px] font-semibold text-white disabled:opacity-60"
                    style={{ background: BRAND }}>
              {act.isPending ? <FontAwesomeIcon icon={faSpinner} spin /> : 'Surish'}
            </button>
          </div>
          {err && <p className="text-[12px]" style={{ color: BAD }}>{err}</p>}
        </div>
      )}
    </Sheet>
  );
}

/* ── «Buyurtmani ochish» — faqat ko'rish ────────────────────────── */
function OrderSheet({ orderKey, onClose }) {
  const { data, isLoading, error } = useReminderOrder(orderKey);
  const o = data?.data;
  const st = o ? (o.confirmationStatus === 'pending' && o.status !== 'canceled'
    ? { label: 'Qo‘ng‘iroq navbatida (CRM)', color: WARN }
    : orderStatus(o.status)) : null;

  return (
    <Sheet open={Boolean(orderKey)} title={o?.orderNumber || 'Buyurtma'} onClose={onClose}>
      {isLoading ? (
        <div className="flex h-24 items-center justify-center"><FontAwesomeIcon icon={faSpinner} spin style={{ color: 'var(--text-dim)' }} /></div>
      ) : error ? (
        <p className="text-[13px]" style={{ color: BAD }}><FontAwesomeIcon icon={faTriangleExclamation} className="mr-1.5" />{error.message}</p>
      ) : o && (
        <div className="space-y-3 text-[13px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold" style={{ background: soft(st.color, 14), color: st.color }}>
              {st.label}
            </span>
            {o.createdAt && <span className="text-[12px]" style={{ color: 'var(--text-dim)' }}>{dateTime(o.createdAt)}</span>}
            <button type="button" onClick={() => navigator.clipboard?.writeText(o.orderNumber)}
                    className="ml-auto text-[12px]" style={{ color: 'var(--text-dim)' }} title="Raqamdan nusxa olish">
              <FontAwesomeIcon icon={faCopy} className="mr-1" />nusxa
            </button>
          </div>
          {o.cancelReason && <p className="text-[12px]" style={{ color: BAD }}>Sabab: {o.cancelReason}</p>}
          {(o.customer?.name || o.customer?.phone) && (
            <p>
              <FontAwesomeIcon icon={faUser} className="mr-2 text-[11px]" style={{ color: 'var(--text-dim)' }} />
              {o.customer.name || '—'}
              {o.customer.phone && <a href={telHref(o.customer.phone)} className="ml-2" style={{ color: BRAND }}>{fmtPhone(o.customer.phone)}</a>}
            </p>
          )}
          <div className="divide-y rounded-xl border" style={{ borderColor: 'var(--border)' }}>
            {(o.products || []).map((p, i) => (
              <div key={i} className="flex items-center gap-2.5 px-3 py-2" style={{ borderColor: 'var(--border)' }}>
                {p.image
                  ? <img src={p.image} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover" loading="lazy" />
                  : <span className="h-9 w-9 shrink-0 rounded-lg" style={{ background: 'var(--surface-2)' }} />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-medium">{p.title}</p>
                  <p className="text-[11px]" style={{ color: 'var(--text-dim)' }}>
                    {[p.colorLabel, p.modelLabel].filter(Boolean).join(' · ')}{p.colorLabel || p.modelLabel ? ' · ' : ''}{p.count} dona
                  </p>
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-between font-semibold">
            <span>Jami</span><span>{money(o.finalAmount)}</span>
          </div>
        </div>
      )}
    </Sheet>
  );
}

const HISTORY = {
  created: 'yaratdi',
  edited: 'tahrirladi',
  snoozed: 'surdi',
  done: 'bajardi',
  reopened: 'qayta ochdi',
};

/* ── Tafsilot paneli ────────────────────────────────────────────── */
function Detail({ r, now, onBack, onEdit, onSnooze, onOrder, onToast, onChanged }) {
  const act = useReminderAction();
  const [menu, setMenu] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const [err, setErr] = useState(null);
  const menuRef = useRef(null);

  useEffect(() => { setMenu(false); setConfirmDel(false); setErr(null); }, [r.id]);
  useEffect(() => {
    if (!menu) return undefined;
    const h = (e) => { if (!menuRef.current?.contains(e.target)) setMenu(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [menu]);

  const run = (kind, msg) => {
    setErr(null);
    act.mutate({ kind, id: r.id }, {
      onSuccess: (res) => { onToast(msg); if (kind === 'remove') onBack(); else onChanged(res.data); },
      onError: (e) => setErr(e.message),
    });
  };

  const done = r.status === 'done';
  const late = !done && Date.parse(r.dueAt) < now;
  const holat = done ? { label: 'Bajarildi', color: OK, icon: faCircleCheck }
    : late ? { label: lateText(r.dueAt, now), color: BAD, icon: faTriangleExclamation }
      : { label: 'Kutilmoqda', color: WARN, icon: faClock };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-2 border-b px-4 py-3" style={{ borderColor: 'var(--border)' }}>
        <button onClick={onBack} aria-label="Ortga" className="flex h-8 w-8 items-center justify-center rounded-lg lg:hidden"
                style={{ color: 'var(--text-dim)' }}>
          <FontAwesomeIcon icon={faArrowLeft} />
        </button>
        <h2 className="flex-1 text-[15px] font-semibold">Eslatma tafsilotlari</h2>
        {!done && (
          <button onClick={onEdit} aria-label="Tahrirlash" title="Tahrirlash"
                  className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ color: 'var(--text-dim)' }}>
            <FontAwesomeIcon icon={faPen} className="text-[13px]" />
          </button>
        )}
        <div className="relative" ref={menuRef}>
          <button onClick={() => setMenu((x) => !x)} aria-label="Boshqa amallar"
                  className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ color: 'var(--text-dim)' }}>
            <FontAwesomeIcon icon={faEllipsis} />
          </button>
          {menu && (
            <div className="absolute right-0 top-full z-20 mt-1 w-48 overflow-hidden rounded-xl border shadow-lg"
                 style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
              {!done && (
                <button onClick={() => { setMenu(false); onEdit(); }} className="block w-full px-3 py-2 text-left text-[13px]">
                  <FontAwesomeIcon icon={faPen} className="mr-2 w-3 text-[11px]" />Tahrirlash
                </button>
              )}
              {done && (
                <button onClick={() => { setMenu(false); run('reopen', 'Eslatma qayta ochildi'); }} className="block w-full px-3 py-2 text-left text-[13px]">
                  <FontAwesomeIcon icon={faRotateLeft} className="mr-2 w-3 text-[11px]" />Qayta ochish
                </button>
              )}
              <button onClick={() => { setMenu(false); setConfirmDel(true); }} className="block w-full px-3 py-2 text-left text-[13px]" style={{ color: BAD }}>
                <FontAwesomeIcon icon={faTrash} className="mr-2 w-3 text-[11px]" />O‘chirish
              </button>
            </div>
          )}
        </div>
      </header>

      <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto p-4">
        <div>
          <h3 className={`text-[18px] font-bold leading-snug ${done ? 'line-through opacity-70' : ''}`}>{r.title}</h3>
          <span className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11.5px] font-semibold"
                style={{ background: soft(holat.color, 14), color: holat.color, border: `1px solid ${soft(holat.color, 35)}` }}>
            <FontAwesomeIcon icon={holat.icon} className="text-[10px]" />{holat.label}
          </span>
        </div>

        {(r.customer || r.order) && (
          <div className="space-y-2 rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1 space-y-1.5">
                {r.customer?.name && (
                  <p className="flex items-center gap-2.5 text-[14px] font-semibold">
                    <FontAwesomeIcon icon={faUser} className="w-3.5 text-[12px]" style={{ color: 'var(--text-dim)' }} />
                    <span className="truncate">{r.customer.name}</span>
                  </p>
                )}
                {r.customer?.phone && (
                  <a href={telHref(r.customer.phone)} className="flex items-center gap-2.5 text-[13px]">
                    <FontAwesomeIcon icon={faPhone} className="w-3.5 text-[12px]" style={{ color: 'var(--text-dim)' }} />
                    {fmtPhone(r.customer.phone)}
                  </a>
                )}
                {r.order && (
                  <button onClick={() => onOrder(r.order.id || r.order.number)} className="flex items-center gap-2.5 font-mono text-[13px]"
                          style={{ color: BRAND }}>
                    <FontAwesomeIcon icon={faReceipt} className="w-3.5 text-[12px]" style={{ color: 'var(--text-dim)' }} />
                    {r.order.number}
                  </button>
                )}
              </div>
              {r.order && (
                <button onClick={() => onOrder(r.order.id || r.order.number)}
                        className="shrink-0 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium"
                        style={{ borderColor: 'var(--border)' }}>
                  <FontAwesomeIcon icon={faArrowUpRightFromSquare} className="mr-1.5 text-[10px]" />
                  Buyurtmani ochish
                </button>
              )}
            </div>
          </div>
        )}

        <div className="divide-y text-[13px]" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center gap-2.5 py-2.5" style={{ borderColor: 'var(--border)' }}>
            <FontAwesomeIcon icon={faCalendarDays} className="w-3.5 text-[12px]" style={{ color: 'var(--text-dim)' }} />
            <span className="flex-1" style={{ color: 'var(--text-dim)' }}>Sana va vaqt</span>
            <span className="font-semibold">{fullWhen(r.dueAt)}</span>
          </div>
          <div className="flex items-center gap-2.5 py-2.5" style={{ borderColor: 'var(--border)' }}>
            <FontAwesomeIcon icon={faUser} className="w-3.5 text-[12px]" style={{ color: 'var(--text-dim)' }} />
            <span className="flex-1" style={{ color: 'var(--text-dim)' }}>Mas’ul</span>
            <Avatar name={r.assignee?.name} size={6} />
            <span className="font-medium">{r.assignee?.name || 'Butun jamoa'}</span>
          </div>
          {done && (
            <div className="flex items-center gap-2.5 py-2.5" style={{ borderColor: 'var(--border)' }}>
              <FontAwesomeIcon icon={faCircleCheck} className="w-3.5 text-[12px]" style={{ color: OK }} />
              <span className="flex-1" style={{ color: 'var(--text-dim)' }}>Bajardi</span>
              <span className="font-medium">{r.doneBy?.name} · {fullWhen(r.doneAt)}</span>
            </div>
          )}
        </div>

        {r.note && (
          <div>
            <p className="mb-1 flex items-center gap-2.5 text-[12.5px]" style={{ color: 'var(--text-dim)' }}>
              <FontAwesomeIcon icon={faFileLines} className="w-3.5 text-[12px]" />Izoh
            </p>
            <p className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed">{r.note}</p>
          </div>
        )}

        {err && <p className="rounded-lg px-3 py-2 text-[12px]" style={{ background: soft(BAD, 10), color: BAD }}>{err}</p>}

        {confirmDel ? (
          <div className="space-y-2 rounded-xl border p-3" style={{ borderColor: soft(BAD, 40), background: soft(BAD, 6) }}>
            <p className="text-[13px]">Eslatma butunlay o‘chiriladi. Ish bajarilgan bo‘lsa, «Bajarildi» ni bosgan ma’qul — tarixda qoladi.</p>
            <div className="flex gap-2">
              <button onClick={() => setConfirmDel(false)} className="flex-1 rounded-lg border py-2 text-[13px]" style={{ borderColor: 'var(--border)' }}>Yo‘q</button>
              <button onClick={() => run('remove', 'Eslatma o‘chirildi')} disabled={act.isPending}
                      className="flex-1 rounded-lg py-2 text-[13px] font-semibold text-white" style={{ background: BAD }}>
                O‘chirish
              </button>
            </div>
          </div>
        ) : done ? (
          <button onClick={() => run('reopen', 'Eslatma qayta ochildi')} disabled={act.isPending}
                  className="w-full rounded-xl border py-2.5 text-[13.5px] font-semibold" style={{ borderColor: 'var(--border)' }}>
            {act.isPending ? <FontAwesomeIcon icon={faSpinner} spin /> : <><FontAwesomeIcon icon={faRotateLeft} className="mr-2" />Qayta ochish</>}
          </button>
        ) : (
          <div className="flex gap-2">
            <button onClick={() => run('done', `Bajarildi: «${r.title}»`)} disabled={act.isPending}
                    className="flex-1 rounded-xl py-2.5 text-[13.5px] font-semibold text-white disabled:opacity-60"
                    style={{ background: BRAND }}>
              {act.isPending && act.variables?.kind === 'done'
                ? <FontAwesomeIcon icon={faSpinner} spin />
                : <><FontAwesomeIcon icon={faCheck} className="mr-2" />Bajarildi</>}
            </button>
            <button onClick={onSnooze} disabled={act.isPending}
                    className="flex-1 rounded-xl border py-2.5 text-[13.5px] font-semibold"
                    style={{ borderColor: 'var(--border)' }}>
              <FontAwesomeIcon icon={faClock} className="mr-2" />Keyinga surish
            </button>
          </div>
        )}

        {!done && (
          <p className="flex items-center gap-2 text-[11.5px]" style={{ color: 'var(--text-dim)' }}>
            <FontAwesomeIcon icon={faCircleInfo} />Eslatma bajarilmaguncha faol qoladi.
          </p>
        )}

        {/* Tarix — kim yaratdi, kim surdi. Surilish soni ko'p bo'lsa, masala qotib qolgan. */}
        <details className="text-[12px]" style={{ color: 'var(--text-dim)' }}>
          <summary className="cursor-pointer select-none">
            <FontAwesomeIcon icon={faClockRotateLeft} className="mr-1.5" />
            Tarix · {r.createdBy?.name} yaratdi {relative(r.createdAt)}
            {r.snoozes ? ` · ${r.snoozes} marta surilgan` : ''}
          </summary>
          <ul className="mt-2 space-y-1 border-l pl-3" style={{ borderColor: 'var(--border)' }}>
            {[...(r.history || [])].reverse().map((h, i) => (
              <li key={i}>
                <span style={{ color: 'var(--text)' }}>{h.by?.name}</span> {HISTORY[h.action] || h.action}
                {h.action === 'snoozed' && h.to ? ` → ${fullWhen(h.to)}` : ''}
                {h.action === 'edited' && h.assignee !== undefined ? ` (mas’ul: ${h.assignee || 'jamoa'})` : ''}
                <span> · {dateTime(h.at)}</span>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </div>
  );
}

/* ── Sahifa ─────────────────────────────────────────────────────── */
export default function Reminders({ onMenu, user }) {
  const now = useNow(30000);
  const [status, setStatus] = useState('open');
  const [qInput, setQInput] = useState('');
  const q = useDebounced(qInput.trim(), 300);
  const [assignee, setAssignee] = useState('all');
  const [openId, setOpenId] = useState(null);
  const [editor, setEditor] = useState(null);       // null | {reminder?}
  const [snooze, setSnooze] = useState(null);
  const [orderKey, setOrderKey] = useState(null);
  const [toast, setToast] = useState(null);

  const { data, isLoading, error, refetch, isFetching } = useReminders({ status, q, assignee });
  const ops = useReminderOperators();
  const act = useReminderAction();
  const list = data?.data || [];
  const meta = data?.meta || {};
  const me = user?.kind === 'user' ? user.login : null;

  // Ochiq eslatmani har renderda ro'yxatdan topamiz — boshqa operator
  // o'zgartirsa, tafsilot ham yangilanadi.
  const [keshdagi, setKeshdagi] = useState(null);
  const royxatda = list.find((r) => r.id === openId);
  const ochiq = (keshdagi?.id === openId && (!royxatda || keshdagi.updatedAt > royxatda.updatedAt))
    ? keshdagi : royxatda || null;
  useEffect(() => { if (royxatda) setKeshdagi((k) => (k?.id === royxatda.id && k.updatedAt > royxatda.updatedAt ? k : royxatda)); }, [royxatda]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const groups = useMemo(() => {
    if (status !== 'open') return [{ key: 'done', label: 'Bajarilgan', color: OK, items: list }];
    return GROUPS.map((g) => ({ ...g, items: list.filter((r) => groupOf(r.dueAt, now) === g.key) }))
      .filter((g) => g.items.length);
  }, [list, status, now]);

  const toggle = (r) => {
    act.mutate({ kind: r.status === 'done' ? 'reopen' : 'done', id: r.id }, {
      onSuccess: (res) => {
        setToast(r.status === 'done' ? 'Eslatma qayta ochildi' : `Bajarildi: «${r.title}»`);
        if (r.id === openId) setKeshdagi(res.data);
      },
      onError: (e) => setToast(`Xato: ${e.message}`),
    });
  };

  const operators = ops.data?.data || [];

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Sarlavha */}
      <header className={`shrink-0 items-center gap-3 border-b px-4 py-3 lg:flex ${ochiq ? 'hidden' : 'flex'}`}
              style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
        <button onClick={onMenu} aria-label="Menyu"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border lg:hidden"
                style={{ borderColor: 'var(--border)', color: 'var(--text-dim)' }}>
          <FontAwesomeIcon icon={faBars} className="text-xs" />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 text-[17px] font-bold">
            Eslatmalar
            {isFetching && <FontAwesomeIcon icon={faSpinner} spin className="text-[11px]" style={{ color: 'var(--text-dim)' }} />}
          </h1>
          <p className="truncate text-[12px]" style={{ color: 'var(--text-dim)' }}>Mijozlar bilan bog‘liq vazifalarni vaqtida bajaring</p>
        </div>
        <button onClick={() => setEditor({})}
                className="flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-[13px] font-semibold text-white"
                style={{ background: BRAND }}>
          <FontAwesomeIcon icon={faPlus} />
          <span className="hidden sm:inline">Eslatma qo‘shish</span>
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Ro'yxat */}
        <section className={`min-w-0 flex-1 flex-col ${ochiq ? 'hidden lg:flex' : 'flex'}`}>
          <div className="flex shrink-0 flex-wrap items-center gap-2 px-4 py-3">
            <div className="flex rounded-xl border p-0.5" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
              {[{ key: 'open', label: 'Faol', n: meta.open }, { key: 'done', label: 'Bajarilgan' }].map((t) => {
                const faol = t.key === status;
                return (
                  <button key={t.key} onClick={() => setStatus(t.key)}
                          className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold"
                          style={{ background: faol ? soft(BRAND, 14) : 'transparent', color: faol ? BRAND : 'var(--text)' }}>
                    {t.label}
                    {t.n > 0 && (
                      <span className="rounded-full px-1.5 text-[10.5px] font-bold text-white" style={{ background: BRAND }}>{t.n}</span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="relative min-w-[180px] flex-1">
              <FontAwesomeIcon icon={faMagnifyingGlass}
                               className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[11px]"
                               style={{ color: 'var(--text-dim)' }} />
              <input value={qInput} onChange={(e) => setQInput(e.target.value)}
                     placeholder="Mijoz, telefon yoki buyurtma bo‘yicha qidirish"
                     className="w-full rounded-xl border py-2 pl-8 pr-8 text-[12.5px] outline-none"
                     style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }} />
              {qInput && (
                <button onClick={() => setQInput('')} aria-label="Tozalash"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px]" style={{ color: 'var(--text-dim)' }}>
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              )}
            </div>

            <select value={assignee} onChange={(e) => setAssignee(e.target.value)}
                    className="rounded-xl border px-3 py-2 text-[12.5px] outline-none"
                    style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}>
              <option value="all">Barcha xodimlar</option>
              {me && <option value="me">Menga biriktirilgan</option>}
              <option value="none">Biriktirilmagan</option>
              {operators.filter((o) => o.login !== me).map((o) => <option key={o.login} value={o.login}>{o.name}</option>)}
            </select>
          </div>

          <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-4 pb-6">
            {isLoading ? (
              <div className="flex h-32 items-center justify-center">
                <FontAwesomeIcon icon={faSpinner} spin style={{ color: 'var(--text-dim)' }} />
              </div>
            ) : error ? (
              <div className="p-6 text-center">
                <FontAwesomeIcon icon={faTriangleExclamation} className="mb-2 text-2xl" style={{ color: BAD }} />
                <p className="mb-3 text-xs" style={{ color: 'var(--text-dim)' }}>{error.message}</p>
                <button onClick={() => refetch()} className="rounded-lg px-3 py-1.5 text-xs font-medium text-white" style={{ background: BRAND }}>
                  <FontAwesomeIcon icon={faRotate} className="mr-1.5" />Qayta urinish
                </button>
              </div>
            ) : list.length === 0 ? (
              <div className="p-10 text-center text-[13px]" style={{ color: 'var(--text-dim)' }}>
                <FontAwesomeIcon icon={faBell} className="mb-3 text-3xl" />
                <p>
                  {q ? 'Qidiruv bo‘yicha hech nima topilmadi'
                    : status === 'open' ? 'Faol eslatma yo‘q — hammasi bajarilgan' : 'Hali bajarilgan eslatma yo‘q'}
                </p>
                {status === 'open' && !q && (
                  <button onClick={() => setEditor({})} className="mt-4 rounded-xl px-4 py-2 text-[13px] font-semibold text-white" style={{ background: BRAND }}>
                    <FontAwesomeIcon icon={faPlus} className="mr-2" />Eslatma qo‘shish
                  </button>
                )}
              </div>
            ) : groups.map((g) => (
              <div key={g.key} className="space-y-2">
                <h3 className="flex items-center gap-2.5 rounded-xl border px-3 py-2 text-[13.5px] font-bold"
                    style={{ borderColor: 'var(--border)', background: 'var(--surface)', color: g.color === 'var(--text-dim)' ? 'var(--text)' : g.color }}>
                  <span className="h-4 w-1 rounded-full" style={{ background: g.color }} />
                  {g.label} · {g.items.length}
                </h3>
                {g.items.map((r) => (
                  <Row key={r.id} r={r} now={now} active={r.id === openId}
                       busy={act.isPending && act.variables?.id === r.id && ['done', 'reopen'].includes(act.variables?.kind)}
                       onOpen={() => setOpenId(r.id)} onToggle={() => toggle(r)} />
                ))}
              </div>
            ))}
          </div>
        </section>

        {/* Tafsilot */}
        {ochiq ? (
          <aside className="flex w-full min-w-0 flex-col border-l lg:m-3 lg:ml-0 lg:w-[400px] lg:shrink-0 lg:rounded-2xl lg:border"
                 style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
            <Detail
              r={ochiq}
              now={now}
              onBack={() => setOpenId(null)}
              onEdit={() => setEditor({ reminder: ochiq })}
              onSnooze={() => setSnooze(ochiq)}
              onOrder={setOrderKey}
              onToast={setToast}
              onChanged={setKeshdagi}
            />
          </aside>
        ) : (
          <aside className="m-3 ml-0 hidden w-[400px] shrink-0 items-center justify-center rounded-2xl border border-dashed lg:flex"
                 style={{ borderColor: 'var(--border)' }}>
            <p className="px-8 text-center text-[13px]" style={{ color: 'var(--text-dim)' }}>
              <FontAwesomeIcon icon={faBell} className="mb-2 block w-full text-xl" />
              Tafsilotni ko‘rish uchun eslatmani tanlang
            </p>
          </aside>
        )}
      </div>

      <ReminderEditor
        open={Boolean(editor)}
        reminder={editor?.reminder || null}
        me={me}
        onClose={() => setEditor(null)}
        onSaved={(r) => { setToast(editor?.reminder ? 'Eslatma saqlandi' : 'Eslatma qo‘shildi'); setStatus('open'); setOpenId(r.id); setKeshdagi(r); }}
      />
      <SnoozeSheet r={snooze} onClose={() => setSnooze(null)} onDone={setToast} />
      <OrderSheet orderKey={orderKey} onClose={() => setOrderKey(null)} />

      {toast && (
        <div className="fade-in pointer-events-none fixed bottom-5 left-1/2 z-[60] -translate-x-1/2 rounded-xl px-4 py-2.5 text-[13px] font-medium text-white shadow-lg"
             style={{ background: toast.startsWith('Xato') ? BAD : 'oklch(0.3 0.02 260)' }}>
          {toast}
        </div>
      )}
    </div>
  );
}
