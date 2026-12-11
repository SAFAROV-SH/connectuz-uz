/**
 * Eslatma qo'shish / tahrirlash oynasi.
 *
 * Eng ko'p uchraydigan holat — operator telefonda turibdi va «ertaga
 * hal qilamiz» deydi. Shuning uchun sukut: muddat «Ertaga 09:00»,
 * mas'ul — o'zi. Faqat sarlavha majburiy; mijoz va buyurtma ixtiyoriy,
 * lekin buyurtma raqami yozilsa mijoz o'zi to'ladi.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faCheck, faCircleCheck, faMagnifyingGlass, faSpinner, faTriangleExclamation, faXmark,
} from '@fortawesome/free-solid-svg-icons';
import Sheet from './Sheet';
import { useOrderLookup, useReminderAction, useReminderOperators } from '../hooks/useReminders';
import { useCustomerSearch } from '../hooks/useNewOrder';
import { phone as fmtPhone } from '../lib/format';
import { BRAND, OK, BAD, quickTimes, toInput, fromInput, soft } from './reminderTime';

const inputCls = 'w-full rounded-lg border px-3 py-2 text-[13px] outline-none';
const inputStyle = { background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text)' };

function Label({ children, hint }) {
  return (
    <p className="mb-1.5 flex items-baseline justify-between text-[12px] font-semibold">
      <span>{children}</span>
      {hint && <span className="text-[11px] font-normal" style={{ color: 'var(--text-dim)' }}>{hint}</span>}
    </p>
  );
}

const bosh = (r, me) => ({
  title: r?.title || '',
  note: r?.note || '',
  due: toInput(r?.dueAt ? new Date(r.dueAt) : quickTimes(Date.now()).find((q) => q.key === 'tomorrow9').at),
  assignee: r ? (r.assignee?.login || '') : (me || ''),
  orderNo: r?.order?.number || '',
  custName: r?.customer?.name || '',
  custPhone: r?.customer?.phone || '',
  custUserId: r?.customer?.userId || null,
});

function CustomerSearch({ onPick }) {
  const [q, setQ] = useState('');
  const { data, isFetching } = useCustomerSearch(q);
  const list = data?.data || [];
  return (
    <div className="relative">
      <FontAwesomeIcon icon={faMagnifyingGlass}
                       className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[11px]"
                       style={{ color: 'var(--text-dim)' }} />
      <input value={q} onChange={(e) => setQ(e.target.value)}
             placeholder="Bazadan qidirish: telefon yoki ism"
             className={`${inputCls} pl-8`} style={inputStyle} />
      {isFetching && (
        <FontAwesomeIcon icon={faSpinner} spin className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px]"
                         style={{ color: 'var(--text-dim)' }} />
      )}
      {q.trim().length >= 3 && !isFetching && data && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-lg border shadow-lg"
             style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
          {list.length === 0 ? (
            <p className="px-3 py-2 text-[12px]" style={{ color: 'var(--text-dim)' }}>Topilmadi — pastga qo‘lda yozing</p>
          ) : list.map((u) => (
            <button key={u._id} type="button"
                    onClick={() => { onPick(u); setQ(''); }}
                    className="block w-full border-b px-3 py-2 text-left text-[12.5px] last:border-b-0"
                    style={{ borderColor: 'var(--border)' }}>
              <span className="font-medium">{[u.firstName, u.lastName].filter(Boolean).join(' ') || 'Ism ko‘rsatilmagan'}</span>
              <span className="ml-2" style={{ color: 'var(--text-dim)' }}>{fmtPhone(u.phoneNumber)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ReminderEditor({ open, reminder, me, onClose, onSaved }) {
  const [f, setF] = useState(() => bosh(reminder, me));
  const [err, setErr] = useState(null);
  const act = useReminderAction();
  const ops = useReminderOperators();
  const titleRef = useRef(null);

  useEffect(() => {
    if (open) {
      setF(bosh(reminder, me));
      setErr(null);
      setTimeout(() => titleRef.current?.focus(), 60);
    }
  }, [open, reminder, me]);

  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const orderQ = f.orderNo !== (reminder?.order?.number || '') ? f.orderNo : '';
  const lookup = useOrderLookup(orderQ);

  // Buyurtma topilsa va mijoz hali bo'sh bo'lsa — o'zi to'ladi.
  useEffect(() => {
    const o = lookup.data?.data;
    if (!o) return;
    setF((x) => (x.custName || x.custPhone ? x : {
      ...x,
      custName: o.customer?.name || '',
      custPhone: o.customer?.phone || '',
      custUserId: o.customer?.userId || null,
    }));
  }, [lookup.data]);

  const tezkor = useMemo(() => quickTimes(Date.now()), [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const operators = ops.data?.data || [];

  const save = (e) => {
    e?.preventDefault();
    setErr(null);
    if (!f.title.trim()) { setErr('Nima qilish kerakligini yozing'); titleRef.current?.focus(); return; }
    const dueAt = fromInput(f.due);
    if (!dueAt) { setErr('Sana va vaqtni tanlang'); return; }
    if (orderQ && lookup.isError) { setErr(lookup.error.message); return; }

    const data = {
      title: f.title,
      note: f.note,
      dueAt,
      assignee: f.assignee || null,
      order: f.orderNo.trim() || null,
      customer: (f.custName.trim() || f.custPhone.trim())
        ? { name: f.custName, phone: f.custPhone, userId: f.custUserId }
        : null,
    };
    act.mutate(
      reminder ? { kind: 'update', id: reminder.id, data } : { kind: 'create', data },
      {
        onSuccess: (res) => { onSaved?.(res.data); onClose(); },
        onError: (e2) => setErr(e2.message),
      },
    );
  };

  const tanlanganVaqt = f.due;

  return (
    <Sheet open={open} title={reminder ? 'Eslatmani tahrirlash' : 'Yangi eslatma'} onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <div>
          <Label hint={`${f.title.length} / 140`}>Nima qilish kerak?</Label>
          <input ref={titleRef} value={f.title} maxLength={140}
                 onChange={(e) => set('title', e.target.value)}
                 placeholder="Masalan: quloqchin almashtirish bo‘yicha bog‘lanish"
                 className={inputCls} style={inputStyle} />
        </div>

        <div>
          <Label>Qachon?</Label>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {tezkor.map((q) => {
              const faol = toInput(q.at) === tanlanganVaqt;
              return (
                <button key={q.key} type="button" onClick={() => set('due', toInput(q.at))}
                        className="rounded-full border px-2.5 py-1 text-[11.5px] font-medium"
                        style={{
                          borderColor: faol ? BRAND : 'var(--border)',
                          background: faol ? soft(BRAND, 12) : 'transparent',
                          color: faol ? BRAND : 'var(--text)',
                        }}>
                  {q.label}
                </button>
              );
            })}
          </div>
          <input type="datetime-local" value={f.due} onChange={(e) => set('due', e.target.value)}
                 className={inputCls} style={inputStyle} />
        </div>

        <div>
          <Label>Mas’ul</Label>
          <select value={f.assignee} onChange={(e) => set('assignee', e.target.value)}
                  className={inputCls} style={inputStyle}>
            <option value="">Biriktirilmagan — butun jamoa</option>
            {operators.map((o) => (
              <option key={o.login} value={o.login}>{o.name}{o.login === me ? ' (men)' : ''}</option>
            ))}
          </select>
        </div>

        <div className="space-y-2 rounded-xl border p-3" style={{ borderColor: 'var(--border)' }}>
          <Label hint="ixtiyoriy">Mijoz va buyurtma</Label>
          <div>
            <input value={f.orderNo} onChange={(e) => set('orderNo', e.target.value.toUpperCase())}
                   placeholder="Buyurtma raqami: ORD-XXXXXXXX"
                   className={`${inputCls} font-mono`} style={inputStyle} />
            {orderQ && (
              <p className="mt-1 text-[11.5px]">
                {lookup.isFetching ? (
                  <span style={{ color: 'var(--text-dim)' }}><FontAwesomeIcon icon={faSpinner} spin className="mr-1" />tekshirilmoqda…</span>
                ) : lookup.isError ? (
                  <span style={{ color: BAD }}><FontAwesomeIcon icon={faTriangleExclamation} className="mr-1" />{lookup.error.message}</span>
                ) : lookup.data?.data ? (
                  <span style={{ color: OK }}><FontAwesomeIcon icon={faCircleCheck} className="mr-1" />
                    {lookup.data.data.orderNumber} topildi{lookup.data.data.customer?.name ? ` — ${lookup.data.data.customer.name}` : ''}
                  </span>
                ) : (
                  <span style={{ color: 'var(--text-dim)' }}>8 belgini to‘liq yozing</span>
                )}
              </p>
            )}
          </div>

          {f.custUserId ? (
            <div className="flex items-center gap-2 rounded-lg px-3 py-2 text-[12.5px]" style={{ background: soft(OK, 10) }}>
              <FontAwesomeIcon icon={faCheck} style={{ color: OK }} />
              <span className="min-w-0 flex-1 truncate">
                <b>{f.custName || 'Ism ko‘rsatilmagan'}</b>
                <span className="ml-2" style={{ color: 'var(--text-dim)' }}>{fmtPhone(f.custPhone)}</span>
              </span>
              <button type="button" aria-label="Mijozni olib tashlash"
                      onClick={() => setF((x) => ({ ...x, custName: '', custPhone: '', custUserId: null }))}
                      style={{ color: 'var(--text-dim)' }}>
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>
          ) : (
            <>
              <CustomerSearch onPick={(u) => setF((x) => ({
                ...x,
                custName: [u.firstName, u.lastName].filter(Boolean).join(' '),
                custPhone: u.phoneNumber || '',
                custUserId: u._id,
              }))} />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input value={f.custName} onChange={(e) => set('custName', e.target.value)}
                       placeholder="Mijoz ismi" maxLength={80} className={inputCls} style={inputStyle} />
                <input value={f.custPhone} onChange={(e) => set('custPhone', e.target.value)}
                       placeholder="+998 __ ___ __ __" inputMode="tel" className={inputCls} style={inputStyle} />
              </div>
            </>
          )}
        </div>

        <div>
          <Label hint={`${f.note.length} / 2000`}>Izoh</Label>
          <textarea value={f.note} onChange={(e) => set('note', e.target.value)} rows={4} maxLength={2000}
                    placeholder="Mijoz nima dedi, nima va'da qilindi, nimani tekshirish kerak…"
                    className={`${inputCls} resize-y`} style={inputStyle} />
        </div>

        {err && (
          <p className="rounded-lg px-3 py-2 text-[12px]" style={{ background: soft(BAD, 10), color: BAD }}>
            <FontAwesomeIcon icon={faTriangleExclamation} className="mr-1.5" />{err}
          </p>
        )}

        <div className="flex gap-2">
          <button type="button" onClick={onClose}
                  className="flex-1 rounded-xl border py-2.5 text-[13px] font-medium"
                  style={{ borderColor: 'var(--border)' }}>
            Bekor qilish
          </button>
          <button type="submit" disabled={act.isPending}
                  className="flex-[2] rounded-xl py-2.5 text-[13px] font-semibold text-white disabled:opacity-60"
                  style={{ background: BRAND }}>
            {act.isPending
              ? <FontAwesomeIcon icon={faSpinner} spin />
              : reminder ? 'Saqlash' : 'Eslatma qo‘shish'}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
