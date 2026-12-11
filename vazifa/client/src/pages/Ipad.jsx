/**
 * iPad do'koni — Buxgalteriya bo'limining bir qismi.
 *
 * To'rt ko'rinish:
 *   Umumiy     — oyning sof foydasi, marja, kunlik dinamika, eng foydali modellar;
 *   Savdolar   — har bir sotilgan iPad: olingan → sotilgan = sof foyda;
 *   Kassa      — naqd / karta / o'tkazma: kun boshida, kun davomida, kun oxirida;
 *   Xarajatlar — savdodan tashqari chiqimlar (ijara, yo'l kira, reklama, obed…).
 *
 * Hisob-kitob serverda (`server/src/lib/ipad.js`) — foyda ham, kassa qoldig'i
 * ham saqlanmaydi, har safar yozuvlardan hisoblanadi. Formadagi «jonli
 * hisoblagich» faqat ko'rsatish uchun, xuddi shu formulaning takrori.
 *
 * Kirish: admin, moliya bo'limi (buxgalteriya) va iPad bo'limi a'zolari.
 * Sotuvchi faqat o'zi kiritgan yozuvni tahrirlaydi — `can_edit` serverdan keladi.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  Plus, Trash2, Pencil, Loader2, CheckCircle2, Search, X, TrendingUp, TrendingDown,
  Receipt, CalendarDays, ChevronLeft, ChevronRight, ArrowDownLeft, ArrowUpRight,
  Calculator, Vault, Info, Percent, ShoppingBag, Wallet, PieChart, Trophy, User, Phone, Hash,
  LayoutDashboard, AlertTriangle,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useLiveRefresh } from '../lib/live.jsx';
import { useToast } from '../components/Toast.jsx';
import {
  PageHeader, Empty, Skeleton, Modal, Confirm, Field, MoneyInput, MonthPicker, Stat,
} from '../components/UI.jsx';
import {
  fmtMoney, fmtNum, fmtShort, fmtHm, periodLabel, todayInput, expenseColor, MONTHS,
} from '../lib/utils.js';
import {
  IPAD_METHODS, METHOD_KEYS, IPAD_EXPENSES, expenseKind, STORAGES, salePrice, paidWith, marginOf,
} from '../lib/ipad.js';

const TAB_KEY = 'cm-ipad-tab';
const TABS = [
  { key: 'umumiy', label: 'Umumiy', icon: LayoutDashboard },
  { key: 'savdo', label: 'Savdolar', icon: ShoppingBag },
  { key: 'kassa', label: 'Kassa', icon: Vault },
  { key: 'xarajat', label: 'Xarajatlar', icon: Receipt },
];

/* ————————————————— Kichik qismlar ————————————————— */

/** Musbat — yashil, manfiy — qizil; ishorasi bilan */
const signed = (n) => (n > 0 ? `+${fmtNum(n)}` : n < 0 ? `−${fmtNum(-n)}` : '0');
const profitTone = (n) => (n > 0 ? 'text-emerald-600 dark:text-emerald-400' : n < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-ink-400');

/** "12-oktabr" — kun sarlavhalari uchun */
const dayLabel = (d) => {
  const [, m, day] = String(d).slice(0, 10).split('-').map(Number);
  return `${day}-${MONTHS[m - 1]}`;
};

/** "2026-10-05" ± n kun (Date.UTC bilan — brauzer zonasi ta'sir qilmasin) */
const addDays = (d, n) => {
  const [y, m, day] = String(d).split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, day + n));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
};

const MethodChip = ({ m, amount }) => {
  const x = IPAD_METHODS[m]; if (!x) return null;
  const Icon = x.icon;
  return (
    <span className={`chip ${x.chip}`}>
      <Icon size={11} />{x.label}{amount !== undefined && <b className="tabular-nums">{fmtNum(amount)}</b>}
    </span>
  );
};

/** To'lov usulini tanlash — uchta katta tugma */
function MethodPicker({ value, onChange, allowMixed = false }) {
  const opts = [...METHOD_KEYS, ...(allowMixed ? ['aralash'] : [])];
  return (
    <div className={`grid gap-2 ${allowMixed ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
      {opts.map((k) => {
        const x = IPAD_METHODS[k];
        const Icon = x?.icon || Wallet;
        const on = value === k;
        return (
          <button type="button" key={k} onClick={() => onChange(k)}
            className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-[12.5px] font-bold transition
              ${on ? 'border-brand-500 bg-brand-50 text-brand-700 ring-4 ring-brand-500/10 dark:bg-brand-500/15 dark:text-brand-200'
                : 'border-ink-200 text-ink-600 hover:bg-ink-50 dark:border-white/10 dark:text-ink-300 dark:hover:bg-white/5'}`}>
            <Icon size={18} />
            {x ? x.label : 'Aralash'}
            <span className="text-[10.5px] font-medium text-ink-400">{x ? x.long : 'Bir nechta usul'}</span>
          </button>
        );
      })}
    </div>
  );
}

const IconBox = ({ icon: Icon, tone = 'brand' }) => {
  const tones = {
    brand: 'bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300',
    emerald: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
    amber: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
    rose: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
    violet: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300',
  };
  return <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${tones[tone]}`}><Icon size={18} /></div>;
};

const RowActions = ({ row, onEdit, onDelete }) => (row.can_edit ? (
  <div className="flex shrink-0 gap-1">
    <button onClick={onEdit} title="Tahrirlash"
      className="rounded-lg p-1.5 text-ink-400 transition hover:bg-ink-100 hover:text-brand-600 dark:hover:bg-white/10">
      <Pencil size={15} />
    </button>
    <button onClick={onDelete} title="O‘chirish"
      className="rounded-lg p-1.5 text-ink-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
      <Trash2 size={15} />
    </button>
  </div>
) : null);

/** Yangi yozuv sanasi — joriy oy bo'lsa bugun, o'tgan oy bo'lsa o'sha oyning oxirgi kuni */
const defaultDate = (period, day) => {
  const t = todayInput();
  if (t.startsWith(period)) return t;
  return day && day.startsWith(period) ? day : `${period}-01`;
};

/* ————————————————— Savdo formasi — marja hisoblagichi ————————————————— */

function SaleModal({ item, period, day, models, onClose, onSaved }) {
  const toast = useToast();
  const initialMethod = () => {
    if (!item) return 'naqd';
    const used = paidWith(item);
    return used.length === 1 ? used[0] : 'aralash';
  };
  const [method, setMethod] = useState(initialMethod);
  const [form, setForm] = useState(() => ({
    model: item?.model || '', storage: item?.storage || '', color: item?.color || '',
    serial: item?.serial || '', holat: item?.holat || 'yangi',
    buy_price: Number(item?.buy_price) || 0,
    price: item ? salePrice(item) : 0,
    pay_naqd: Number(item?.pay_naqd) || 0, pay_karta: Number(item?.pay_karta) || 0, pay_otkazma: Number(item?.pay_otkazma) || 0,
    customer: item?.customer || '', phone: item?.phone || '', note: item?.note || '',
    sale_date: item?.sale_date ? String(item.sale_date).slice(0, 10) : defaultDate(period, day),
  }));
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  // Bitta usul tanlansa summa o'sha cho'ntakka, «Aralash» da — har biriga alohida
  const pays = method === 'aralash'
    ? { pay_naqd: form.pay_naqd, pay_karta: form.pay_karta, pay_otkazma: form.pay_otkazma }
    : Object.fromEntries(METHOD_KEYS.map((m) => [`pay_${m}`, m === method ? form.price : 0]));
  const sell = Object.values(pays).reduce((s, v) => s + (Number(v) || 0), 0);
  const profit = sell - form.buy_price;
  const margin = marginOf(profit, sell);

  const switchMethod = (m) => {
    // Aralashga o'tganda kiritilgan summa yo'qolmasin — naqdga tushadi
    if (m === 'aralash' && method !== 'aralash') {
      setForm((f) => ({ ...f, pay_naqd: method === 'naqd' ? f.price : 0, pay_karta: method === 'karta' ? f.price : 0, pay_otkazma: method === 'otkazma' ? f.price : 0 }));
    }
    if (m !== 'aralash' && method === 'aralash') setForm((f) => ({ ...f, price: sell }));
    setMethod(m);
  };

  const save = async () => {
    if (!form.model.trim()) return toast.error('Model nomini kiriting');
    if (form.buy_price <= 0) return toast.error('Olingan narxni kiriting');
    if (sell <= 0) return toast.error('Sotilgan narxni kiriting');
    setBusy(true);
    try {
      const body = {
        model: form.model, storage: form.storage, color: form.color, serial: form.serial, holat: form.holat,
        buy_price: form.buy_price, ...pays,
        customer: form.customer, phone: form.phone, note: form.note, sale_date: form.sale_date,
      };
      if (item) await api.put(`/ipad/sales/${item.id}`, body);
      else await api.post('/ipad/sales', body);
      toast.success(item ? 'Savdo yangilandi' : `Savdo saqlandi — sof foyda ${signed(profit)} so‘m`);
      onSaved(); onClose();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} size="lg" title={item ? 'Savdoni tahrirlash' : 'Yangi savdo — iPad sotildi'}
      subtitle={item ? `${item.model} • ${fmtShort(item.sale_date)}` : 'Olingan va sotilgan narxni kiriting — foyda o‘zi hisoblanadi'}
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Bekor qilish</button>
        <button className="btn-primary" onClick={save} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Saqlash
        </button>
      </>}>
      <div className="space-y-5">
        {/* Qurilma */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Model" className="sm:col-span-2">
            <input className="field font-semibold" list="ipad-models" autoFocus={!item} value={form.model}
              placeholder="Masalan: iPad Pro 11 M4" onChange={(e) => set('model')(e.target.value)} />
            <datalist id="ipad-models">{models.map((m) => <option key={m} value={m} />)}</datalist>
          </Field>
          <Field label="Xotira">
            <div className="flex flex-wrap gap-1.5">
              {STORAGES.map((s) => (
                <button type="button" key={s} onClick={() => set('storage')(form.storage === s ? '' : s)}
                  className={`rounded-lg border px-2.5 py-1.5 text-[12.5px] font-bold transition
                    ${form.storage === s ? 'border-brand-500 bg-brand-600 text-white'
                      : 'border-ink-200 text-ink-600 hover:bg-ink-50 dark:border-white/10 dark:text-ink-300 dark:hover:bg-white/5'}`}>
                  {s}
                </button>
              ))}
            </div>
          </Field>
          <Field label="Holati">
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-ink-100 p-1 dark:bg-white/5">
              {[['yangi', 'Yangi'], ['ishlatilgan', 'Ishlatilgan']].map(([k, l]) => (
                <button type="button" key={k} onClick={() => set('holat')(k)}
                  className={`rounded-lg py-1.5 text-[13px] font-bold transition
                    ${form.holat === k ? 'bg-white shadow-sm dark:bg-ink-800' : 'text-ink-500'}`}>{l}</button>
              ))}
            </div>
          </Field>
          <Field label="Rangi" hint="Ixtiyoriy">
            <input className="field" value={form.color} placeholder="Space Gray"
              onChange={(e) => set('color')(e.target.value)} />
          </Field>
          <Field label="Serial / IMEI" hint="Ixtiyoriy — kafolat va qaytarishda kerak bo‘ladi">
            <input className="field font-mono !text-[13px]" value={form.serial} placeholder="DMPXXXXXXXXX"
              onChange={(e) => set('serial')(e.target.value)} />
          </Field>
        </div>

        {/* Narxlar */}
        <div className="space-y-4 rounded-2xl border border-ink-200 p-4 dark:border-white/10">
          <Field label="Olingan narx (tannarx)" hint="Qurilma do‘konga necha pulga kelgan">
            <MoneyInput value={form.buy_price} onChange={set('buy_price')} className="text-[16px]" />
          </Field>
          <Field label="Pul qayerga tushdi">
            <MethodPicker value={method} onChange={switchMethod} allowMixed />
          </Field>
          {method === 'aralash' ? (
            <div className="grid gap-3 sm:grid-cols-3">
              {METHOD_KEYS.map((m) => (
                <Field key={m} label={IPAD_METHODS[m].long}>
                  <MoneyInput value={form[`pay_${m}`]} onChange={set(`pay_${m}`)} />
                </Field>
              ))}
            </div>
          ) : (
            <Field label="Sotilgan narx" hint={`Mijoz to‘lagan summa — ${IPAD_METHODS[method].long.toLowerCase()}`}>
              <MoneyInput value={form.price} onChange={set('price')} className="text-[16px]" />
            </Field>
          )}

          {/* Jonli hisoblagich */}
          <div className={`rounded-2xl p-4 ${profit < 0
            ? 'bg-rose-50 dark:bg-rose-500/10' : 'bg-emerald-50 dark:bg-emerald-500/10'}`}>
            <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-wide text-ink-500 dark:text-ink-400">
              <Calculator size={14} /> Marja hisoblagichi
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[14px] font-semibold tabular-nums">
              <span>{fmtNum(sell)}</span><span className="text-ink-400">−</span>
              <span>{fmtNum(form.buy_price)}</span><span className="text-ink-400">=</span>
              <span className={`text-[24px] font-extrabold tracking-tight ${profitTone(profit)}`}>{signed(profit)}</span>
              <span className="text-[12px] text-ink-400">so‘m sof foyda</span>
            </div>
            <p className="mt-1 text-[12.5px] text-ink-500 dark:text-ink-400">
              Sotilgan − Olingan = Sof foyda • marja <b className={profitTone(profit)}>{margin}%</b>
            </p>
            {profit < 0 && sell > 0 && form.buy_price > 0 && (
              <p className="mt-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-rose-600 dark:text-rose-400">
                <AlertTriangle size={14} /> Zarariga sotilmoqda — narxlarni tekshiring
              </p>
            )}
          </div>
        </div>

        {/* Mijoz va sana */}
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Sana">
            <input type="date" className="field" value={form.sale_date} onChange={(e) => set('sale_date')(e.target.value)} />
          </Field>
          <Field label="Mijoz" hint="Ixtiyoriy">
            <input className="field" value={form.customer} placeholder="Ism" onChange={(e) => set('customer')(e.target.value)} />
          </Field>
          <Field label="Telefon" hint="Ixtiyoriy">
            <input className="field" inputMode="tel" value={form.phone} placeholder="+998"
              onChange={(e) => set('phone')(e.target.value)} />
          </Field>
        </div>
        <Field label="Izoh" hint="Ixtiyoriy — sovg‘a, kafolat, nasiya sharti…">
          <input className="field" value={form.note} onChange={(e) => set('note')(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

/* ————————————————— Xarajat formasi ————————————————— */

function ExpenseModal({ item, period, day, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(() => ({
    category: item?.category || 'ijara', method: item?.method || 'naqd',
    amount: Number(item?.amount) || 0, note: item?.note || '',
    spend_date: item?.spend_date ? String(item.spend_date).slice(0, 10) : defaultDate(period, day),
  }));
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const needNote = form.category === 'boshqa';

  const save = async () => {
    if (form.amount <= 0) return toast.error('Summani kiriting');
    if (needNote && !form.note.trim()) return toast.error('Pul nimaga ketganini izohda yozing');
    setBusy(true);
    try {
      if (item) await api.put(`/ipad/expenses/${item.id}`, form);
      else await api.post('/ipad/expenses', form);
      toast.success(item ? 'Xarajat yangilandi' : 'Xarajat qo‘shildi');
      onSaved(); onClose();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} title={item ? 'Xarajatni tahrirlash' : 'Yangi xarajat'}
      subtitle="Savdodan tashqari chiqim — sof foydadan ayiriladi"
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Bekor qilish</button>
        <button className="btn-primary" onClick={save} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Saqlash
        </button>
      </>}>
      <div className="space-y-4">
        <Field label="Nimaga">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {Object.entries(IPAD_EXPENSES).map(([k, x]) => {
              const Icon = x.icon; const on = form.category === k; const col = expenseColor(x.color);
              return (
                <button type="button" key={k} onClick={() => set('category')(k)}
                  className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-[12.5px] font-bold transition
                    ${on ? `border-transparent bg-gradient-to-br text-white shadow-lg ${col.bar}`
                      : 'border-ink-200 text-ink-600 hover:bg-ink-50 dark:border-white/10 dark:text-ink-300 dark:hover:bg-white/5'}`}>
                  <Icon size={18} />{x.label}
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-[12px] text-ink-400">{expenseKind(form.category).hint}</p>
        </Field>
        <Field label="Summa">
          <MoneyInput value={form.amount} onChange={set('amount')} autoFocus className="text-[17px]" />
        </Field>
        <Field label="Qaysi puldan to‘landi">
          <MethodPicker value={form.method} onChange={set('method')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Sana">
            <input type="date" className="field" value={form.spend_date} onChange={(e) => set('spend_date')(e.target.value)} />
          </Field>
          <Field label={needNote ? 'Izoh (majburiy)' : 'Izoh'} hint={needNote ? 'Nima olingani faqat shu yerda qoladi' : 'Ixtiyoriy'}>
            <input className="field" value={form.note} placeholder={needNote ? 'Masalan: printer kartriji' : 'Oktabr ijarasi'}
              onChange={(e) => set('note')(e.target.value)} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

/* ————————————————— Kassa harakati formasi ————————————————— */

function CashModal({ item, kind: initialKind, balance, period, day, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(() => ({
    kind: item?.kind || initialKind || 'chiqim', method: item?.method || 'naqd',
    amount: Number(item?.amount) || 0, note: item?.note || '',
    entry_date: item?.entry_date ? String(item.entry_date).slice(0, 10) : defaultDate(period, day),
  }));
  const [busy, setBusy] = useState(false);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const out = form.kind === 'chiqim';
  const pocket = Number(balance?.[form.method]) || 0;
  const over = out && !item && form.amount > pocket;

  const save = async () => {
    if (form.amount <= 0) return toast.error('Summani kiriting');
    if (out && !form.note.trim()) return toast.error('Pul kimga topshirilganini yozing');
    setBusy(true);
    try {
      if (item) await api.put(`/ipad/cash/${item.id}`, form);
      else await api.post('/ipad/cash', form);
      toast.success(out ? 'Kassadan olingan pul yozildi' : 'Kassaga qo‘shildi');
      onSaved(); onClose();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} title={item ? 'Kassa yozuvini tahrirlash' : out ? 'Kassadan pul olish' : 'Kassaga pul qo‘shish'}
      subtitle="Foydaga ta’sir qilmaydi — pul faqat joyini o‘zgartiradi"
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Bekor qilish</button>
        <button className="btn-primary" onClick={save} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Saqlash
        </button>
      </>}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-ink-100 p-1 dark:bg-white/5">
          {[['kirim', 'Kassaga qo‘shish', ArrowDownLeft], ['chiqim', 'Kassadan olish', ArrowUpRight]].map(([k, l, Icon]) => (
            <button type="button" key={k} onClick={() => set('kind')(k)}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-[13px] font-bold transition
                ${form.kind === k ? 'bg-white shadow-sm dark:bg-ink-800' : 'text-ink-500'}`}>
              <Icon size={15} />{l}
            </button>
          ))}
        </div>
        <Field label="Qaysi cho‘ntak">
          <MethodPicker value={form.method} onChange={set('method')} />
          <p className="mt-1 text-[12px] text-ink-400">
            Hozir kassada ({IPAD_METHODS[form.method].long.toLowerCase()}): <b>{fmtMoney(pocket)}</b>
          </p>
        </Field>
        <Field label="Summa">
          <MoneyInput value={form.amount} onChange={set('amount')} autoFocus className="text-[17px]" />
          {over && (
            <p className="mt-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-amber-600 dark:text-amber-400">
              <AlertTriangle size={13} /> Kassadagi summadan ko‘p — qoldiq manfiy bo‘lib qoladi
            </p>
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Sana">
            <input type="date" className="field" value={form.entry_date} onChange={(e) => set('entry_date')(e.target.value)} />
          </Field>
          <Field label={out ? 'Kimga topshirildi (majburiy)' : 'Izoh'} hint={out ? 'Masalan: rahbarga, buxgalteriyaga' : 'Masalan: boshlang‘ich qoldiq, mayda pul'}>
            <input className="field" value={form.note} onChange={(e) => set('note')(e.target.value)} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

/* ————————————————— Umumiy ko'rinish ————————————————— */

/** Kunlik foyda grafigi — har bir ustun: savdo foydasi, ostida xarajat */
function DailyChart({ days }) {
  const max = Math.max(...days.map((d) => Math.max(d.profit, d.expenses)), 1);
  if (!days.some((d) => d.count || d.expenses)) {
    return <Empty icon={TrendingUp} title="Bu oyda hali harakat yo‘q" text="Birinchi savdoni kiriting — grafik shu yerda chiziladi." />;
  }
  return (
    <div>
      <div className="flex h-[150px] items-end gap-[3px] overflow-x-auto pb-1">
        {days.map((d) => (
          <div key={d.day} className="flex h-full min-w-[9px] flex-1 flex-col justify-end"
            title={`${dayLabel(d.day)}: ${d.count} ta sotuv • foyda ${fmtNum(d.profit)} • xarajat ${fmtNum(d.expenses)} • sof ${signed(d.net)}`}>
            <span className={`w-full rounded-t ${d.profit >= 0 ? 'bg-gradient-to-t from-emerald-500 to-emerald-400' : 'bg-rose-500'}`}
              style={{ height: `${(Math.abs(d.profit) / max) * 75}%`, minHeight: d.profit ? 3 : 0 }} />
            <span className="mt-[2px] w-full rounded-b bg-rose-400/70"
              style={{ height: `${(d.expenses / max) * 25}%`, minHeight: d.expenses ? 2 : 0 }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10.5px] font-semibold text-ink-400">
        <span>{dayLabel(days[0].day)}</span><span>{dayLabel(days[days.length - 1].day)}</span>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-4 border-t border-ink-100 pt-3 dark:border-white/10">
        <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-ink-500 dark:text-ink-400">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Savdodan foyda
        </span>
        <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-ink-500 dark:text-ink-400">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-400" /> Xarajat
        </span>
      </div>
    </div>
  );
}

function Overview({ data, period }) {
  const s = data.summary;
  const bestDay = data.days.reduce((b, d) => (d.net > (b?.net ?? -Infinity) && d.count ? d : b), null);
  return (
    <div className="space-y-5">
      {/* Sof foyda */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-ink-900 via-ink-900 to-emerald-900 p-6 text-white shadow-lift">
        <div className="absolute -right-12 -top-16 h-56 w-56 rounded-full bg-emerald-500/25 blur-3xl" />
        <div className="absolute -bottom-24 left-8 h-56 w-56 rounded-full bg-brand-500/20 blur-3xl" />
        <div className="relative">
          <p className="text-[12.5px] font-medium text-white/50">{periodLabel(period)} — sof foyda</p>
          <p className={`mt-1 text-[34px] font-extrabold leading-none tracking-tight sm:text-[42px] ${s.net < 0 ? 'text-rose-300' : ''}`}>
            {signed(s.net)}
          </p>
          <p className="mt-1 text-[13px] text-white/60">so‘m — savdo foydasidan xarajatlar ayirilgandan keyin</p>

          <div className="mt-5 grid gap-2.5 sm:grid-cols-3">
            <div className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur">
              <p className="flex items-center gap-1.5 text-[12px] text-white/60"><TrendingUp size={13} /> Savdodan foyda</p>
              <p className="mt-0.5 text-[18px] font-extrabold tracking-tight">{fmtNum(s.gross)}</p>
              <p className="text-[11px] text-white/45">{s.count} ta iPad • marja {s.margin}%</p>
            </div>
            <div className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur">
              <p className="flex items-center gap-1.5 text-[12px] text-white/60"><TrendingDown size={13} /> Xarajatlar</p>
              <p className="mt-0.5 text-[18px] font-extrabold tracking-tight">−{fmtNum(s.expenses)}</p>
              <p className="text-[11px] text-white/45">{s.expenses_count} ta yozuv</p>
            </div>
            <div className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur">
              <p className="flex items-center gap-1.5 text-[12px] text-white/60"><Vault size={13} /> Hozir kassada</p>
              <p className="mt-0.5 text-[18px] font-extrabold tracking-tight">{fmtNum(data.balance.total)}</p>
              <p className="text-[11px] text-white/45">
                naqd {fmtNum(data.balance.naqd)} • karta {fmtNum(data.balance.karta)} • o‘tk. {fmtNum(data.balance.otkazma)}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={ShoppingBag} tone="brand" label="Tushum" value={fmtMoney(s.revenue)} hint={`${s.count} ta sotuv`} />
        <Stat icon={Wallet} tone="ink" label="Tannarx" value={fmtMoney(s.cost)} hint="Olingan narxlar jami" />
        <Stat icon={Percent} tone="emerald" label="Marja" value={`${s.margin}%`}
          hint={s.count ? `o‘rtacha foyda ${fmtNum(s.avg_profit)}` : 'Hali sotuv yo‘q'} />
        <Stat icon={s.loss_count ? AlertTriangle : Trophy} tone={s.loss_count ? 'rose' : 'amber'}
          label={s.loss_count ? 'Zarariga sotilgan' : 'Eng yaxshi kun'}
          value={s.loss_count ? `${s.loss_count} ta` : bestDay ? dayLabel(bestDay.day) : '—'}
          hint={s.loss_count ? 'Savdolar ro‘yxatida qizil' : bestDay ? `sof ${signed(bestDay.net)}` : ''} />
      </section>

      <div className="grid gap-5 lg:grid-cols-5">
        <section className="card p-5 lg:col-span-3">
          <div className="mb-4 flex items-center gap-2.5">
            <IconBox icon={TrendingUp} tone="emerald" />
            <div className="min-w-0 flex-1">
              <h2 className="text-[15px] font-bold tracking-tight">Kunlar bo‘yicha</h2>
              <p className="text-[12px] text-ink-400">Har kungi savdo foydasi va xarajat</p>
            </div>
          </div>
          <DailyChart days={data.days} />
        </section>

        <section className="card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center gap-2.5">
            <IconBox icon={Trophy} tone="amber" />
            <div className="min-w-0 flex-1">
              <h2 className="text-[15px] font-bold tracking-tight">Eng foydali modellar</h2>
              <p className="text-[12px] text-ink-400">Shu oy bo‘yicha</p>
            </div>
          </div>
          {data.top_models.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-ink-400">Hali sotuv yo‘q</p>
          ) : (
            <ul className="space-y-2.5">
              {data.top_models.map((m, i) => (
                <li key={m.model} className="flex items-center gap-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-ink-100 text-[12px] font-extrabold text-ink-500 dark:bg-white/10">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-bold">{m.model}</span>
                    <span className="block text-[11.5px] text-ink-400">{m.count} ta • marja {marginOf(m.profit, m.revenue)}%</span>
                  </span>
                  <span className={`shrink-0 text-[13.5px] font-extrabold tabular-nums ${profitTone(m.profit)}`}>{signed(m.profit)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Pul qayerga tushdi — oy bo'yicha */}
      <section className="card p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <IconBox icon={Wallet} tone="brand" />
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-bold tracking-tight">Savdo puli qayerga tushdi</h2>
            <p className="text-[12px] text-ink-400">{periodLabel(period)} tushumi — {fmtMoney(s.revenue)}</p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {METHOD_KEYS.map((m) => {
            const x = IPAD_METHODS[m]; const v = s.income[m] || 0; const Icon = x.icon;
            return (
              <div key={m} className="rounded-2xl border border-ink-100 p-3.5 dark:border-white/10">
                <p className="flex items-center gap-1.5 text-[12px] font-semibold text-ink-500 dark:text-ink-400"><Icon size={14} />{x.long}</p>
                <p className="mt-1 text-[17px] font-extrabold tracking-tight">{fmtNum(v)}</p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-100 dark:bg-white/10">
                  <div className={`h-full rounded-full ${x.dot}`} style={{ width: `${s.revenue ? (v / s.revenue) * 100 : 0}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/* ————————————————— Savdolar ————————————————— */

function SalesList({ data, onAdd, onEdit, onDelete }) {
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return data.sales;
    return data.sales.filter((s) => `${s.model} ${s.storage} ${s.color} ${s.serial} ${s.customer} ${s.phone} ${s.note}`
      .toLowerCase().includes(n));
  }, [data.sales, q]);
  const tot = list.reduce((a, s) => ({ sell: a.sell + s.sell_price, profit: a.profit + s.profit }), { sell: 0, profit: 0 });

  return (
    <section className="card overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 p-4 dark:border-white/10 sm:p-5">
        <IconBox icon={ShoppingBag} tone="brand" />
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-bold tracking-tight">Sotilgan iPad’lar</h2>
          <p className="text-[12px] text-ink-400">
            {list.length} ta • tushum {fmtNum(tot.sell)} • foyda <b className={profitTone(tot.profit)}>{signed(tot.profit)}</b>
          </p>
        </div>
        {data.sales.length > 4 && (
          <div className="relative min-w-[180px] flex-1 sm:max-w-[280px]">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
            <input className="field !py-2 pl-9 !text-[13px]" placeholder="Model, IMEI, mijoz…" value={q} onChange={(e) => setQ(e.target.value)} />
            {q && <button onClick={() => setQ('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-400"><X size={14} /></button>}
          </div>
        )}
      </div>

      {list.length === 0 ? (
        <Empty icon={ShoppingBag} title={data.sales.length ? 'Topilmadi' : 'Bu oyda hali sotuv yo‘q'}
          text={data.sales.length ? 'Qidiruvni o‘zgartirib ko‘ring.' : 'Har bir sotilgan iPad’ni kiriting — foyda va kassa o‘zi hisoblanadi.'}
          action={!data.sales.length && <button className="btn-primary" onClick={onAdd}><Plus size={16} /> Yangi savdo</button>} />
      ) : (
        <ul className="divide-y divide-ink-100 dark:divide-white/10">
          {list.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5 transition hover:bg-ink-50/70 dark:hover:bg-white/[.03] sm:px-5">
              <span className={`h-11 w-1.5 shrink-0 rounded-full ${s.profit < 0 ? 'bg-rose-500' : 'bg-emerald-500'}`} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[14px] font-bold tracking-tight">{s.model}</span>
                  {s.storage && <span className="chip bg-ink-100 text-ink-600 dark:bg-white/10 dark:text-ink-300">{s.storage}</span>}
                  {s.color && <span className="text-[12px] text-ink-400">{s.color}</span>}
                  {s.holat === 'ishlatilgan' && <span className="chip bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">Ishlatilgan</span>}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-ink-400">
                  <span className="flex items-center gap-1"><CalendarDays size={11} />{fmtShort(s.sale_date)} {fmtHm(s.created_at)}</span>
                  {s.customer && <span className="flex items-center gap-1"><User size={11} />{s.customer}</span>}
                  {s.phone && <span className="flex items-center gap-1"><Phone size={11} />{s.phone}</span>}
                  {s.serial && <span className="flex items-center gap-1 font-mono"><Hash size={11} />{s.serial}</span>}
                  {s.author_name && <span>Kiritdi: {s.author_name}</span>}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {paidWith(s).map((m) => <MethodChip key={m} m={m} amount={paidWith(s).length > 1 ? s[`pay_${m}`] : undefined} />)}
                </div>
                {s.note && <p className="mt-1 truncate text-[12.5px] text-ink-500 dark:text-ink-400">{s.note}</p>}
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[11.5px] tabular-nums text-ink-400">{fmtNum(s.buy_price)} → {fmtNum(s.sell_price)}</p>
                <p className={`text-[16px] font-extrabold tabular-nums ${profitTone(s.profit)}`}>{signed(s.profit)}</p>
                <p className={`text-[11px] font-semibold ${profitTone(s.profit)}`}>{s.margin}%</p>
              </div>
              <RowActions row={s} onEdit={() => onEdit(s)} onDelete={() => onDelete(s)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ————————————————— Kassa ————————————————— */

function CashView({ data, onDay, onMove, onEdit, onDelete }) {
  const k = data.kassa;
  const today = todayInput();
  const lines = [
    { key: 'opening', label: 'Kun boshida', tone: '' },
    { key: 'income', label: '+ Savdodan tushdi', tone: 'text-emerald-600 dark:text-emerald-400', sign: '+' },
    { key: 'spent', label: '− Xarajatga ketdi', tone: 'text-rose-600 dark:text-rose-400', sign: '−' },
    { key: 'cash_in', label: '+ Kassaga qo‘shildi', tone: 'text-emerald-600 dark:text-emerald-400', sign: '+' },
    { key: 'cash_out', label: '− Kassadan olindi', tone: 'text-rose-600 dark:text-rose-400', sign: '−' },
  ];
  const total = (o) => METHOD_KEYS.reduce((s, m) => s + (o[m] || 0), 0);
  const cell = (v, sign) => (v ? `${sign || ''}${fmtNum(v)}` : sign ? '—' : fmtNum(v));

  return (
    <div className="space-y-5">
      {/* Hozirgi qoldiq — har bir cho'ntak */}
      <section className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-2xl bg-gradient-to-br from-ink-900 to-brand-900 p-4 text-white shadow-lift">
          <p className="flex items-center gap-1.5 text-[12px] text-white/60"><Vault size={14} /> Hozir kassada jami</p>
          <p className="mt-1 text-[22px] font-extrabold tracking-tight">{fmtNum(data.balance.total)}</p>
          <p className="text-[11px] text-white/45">so‘m — barcha davr bo‘yicha</p>
        </div>
        {METHOD_KEYS.map((m) => {
          const x = IPAD_METHODS[m]; const Icon = x.icon; const v = data.balance[m];
          return (
            <div key={m} className="rounded-2xl border border-ink-100 p-4 dark:border-white/10">
              <p className="flex items-center gap-1.5 text-[12px] font-semibold text-ink-500 dark:text-ink-400"><Icon size={14} />{x.long}</p>
              <p className={`mt-1 text-[20px] font-extrabold tracking-tight ${v < 0 ? 'text-rose-600' : ''}`}>{fmtNum(v)}</p>
            </div>
          );
        })}
      </section>

      {/* Kunlik kassa oynasi */}
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 p-4 dark:border-white/10 sm:p-5">
          <IconBox icon={CalendarDays} tone="violet" />
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-bold tracking-tight">Kunlik kassa — {dayLabel(k.day)}</h2>
            <p className="text-[12px] text-ink-400">{k.sales_count} ta sotuv • {k.expenses_count} ta xarajat</p>
          </div>
          <div className="flex items-center gap-1.5">
            <button onClick={() => onDay(addDays(k.day, -1))} title="Oldingi kun"
              className="grid h-9 w-9 place-items-center rounded-xl border border-ink-200 text-ink-500 transition hover:bg-ink-50 dark:border-white/10 dark:hover:bg-white/5">
              <ChevronLeft size={17} />
            </button>
            <input type="date" className="field !w-auto !py-1.5 !text-[13px]" value={k.day} max={today}
              onChange={(e) => e.target.value && onDay(e.target.value)} />
            <button onClick={() => onDay(addDays(k.day, 1))} disabled={k.day >= today} title="Keyingi kun"
              className="grid h-9 w-9 place-items-center rounded-xl border border-ink-200 text-ink-500 transition hover:bg-ink-50 disabled:opacity-40 dark:border-white/10 dark:hover:bg-white/5">
              <ChevronRight size={17} />
            </button>
            {k.day !== today && <button className="btn-ghost !px-3 !py-2 !text-[12.5px]" onClick={() => onDay(today)}>Bugun</button>}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-[13px]">
            <thead>
              <tr className="text-[11px] font-bold uppercase tracking-wide text-ink-400">
                <th className="px-4 py-2.5 text-left sm:px-5" />
                {METHOD_KEYS.map((m) => <th key={m} className="px-3 py-2.5 text-right">{IPAD_METHODS[m].label}</th>)}
                <th className="px-4 py-2.5 text-right sm:px-5">Jami</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100 dark:divide-white/10">
              {lines.map((l) => (
                <tr key={l.key}>
                  <td className="px-4 py-2.5 font-semibold text-ink-600 dark:text-ink-300 sm:px-5">{l.label}</td>
                  {METHOD_KEYS.map((m) => (
                    <td key={m} className={`px-3 py-2.5 text-right font-semibold tabular-nums ${k[l.key][m] ? l.tone : 'text-ink-300 dark:text-ink-600'}`}>
                      {cell(k[l.key][m], l.sign)}
                    </td>
                  ))}
                  <td className={`px-4 py-2.5 text-right font-bold tabular-nums sm:px-5 ${l.tone}`}>{cell(total(k[l.key]), l.sign)}</td>
                </tr>
              ))}
              <tr className="bg-ink-50/80 dark:bg-white/[.04]">
                <td className="px-4 py-3 text-[13.5px] font-extrabold sm:px-5">Kun oxirida kassada</td>
                {METHOD_KEYS.map((m) => (
                  <td key={m} className={`px-3 py-3 text-right text-[14px] font-extrabold tabular-nums ${k.closing[m] < 0 ? 'text-rose-600' : ''}`}>
                    {fmtNum(k.closing[m])}
                  </td>
                ))}
                <td className="px-4 py-3 text-right text-[16px] font-extrabold tabular-nums text-brand-600 dark:text-brand-400 sm:px-5">
                  {fmtNum(k.closing.total)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap gap-2 border-t border-ink-100 p-4 dark:border-white/10 sm:px-5">
          <button className="btn-outline" onClick={() => onMove('kirim')}><ArrowDownLeft size={16} /> Kassaga qo‘shish</button>
          <button className="btn-outline" onClick={() => onMove('chiqim')}><ArrowUpRight size={16} /> Kassadan olish</button>
          <p className="flex flex-1 items-center gap-1.5 text-[11.5px] text-ink-400">
            <Info size={13} className="shrink-0" />
            Pulni rahbarga topshirsangiz — «Kassadan olish». Kassadagi haqiqiy pul shu raqamga teng bo‘lishi kerak.
          </p>
        </div>
      </section>

      {/* Oy davomidagi kassa harakatlari */}
      <section className="card overflow-hidden">
        <div className="flex items-center gap-3 border-b border-ink-100 p-4 dark:border-white/10 sm:p-5">
          <IconBox icon={ArrowUpRight} tone="amber" />
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-bold tracking-tight">Kassa harakatlari</h2>
            <p className="text-[12px] text-ink-400">{periodLabel(data.period)} • savdo va xarajatdan tashqari</p>
          </div>
        </div>
        {data.cash.length === 0 ? (
          <p className="px-5 py-8 text-center text-[13px] text-ink-400">Bu oyda kassaga pul qo‘shilmagan va olinmagan</p>
        ) : (
          <ul className="divide-y divide-ink-100 dark:divide-white/10">
            {data.cash.map((c) => {
              const inn = c.kind === 'kirim';
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${inn
                    ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15' : 'bg-rose-50 text-rose-600 dark:bg-rose-500/15'}`}>
                    {inn ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[13.5px] font-bold">{inn ? 'Kassaga qo‘shildi' : 'Kassadan olindi'}</span>
                      <MethodChip m={c.method} />
                    </div>
                    <p className="truncate text-[12px] text-ink-400">
                      {fmtShort(c.entry_date)}{c.note ? ` • ${c.note}` : ''}{c.author_name ? ` • ${c.author_name}` : ''}
                    </p>
                  </div>
                  <span className={`shrink-0 text-[15px] font-extrabold tabular-nums ${inn ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {inn ? '+' : '−'}{fmtNum(c.amount)}
                  </span>
                  <RowActions row={c} onEdit={() => onEdit(c)} onDelete={() => onDelete(c)} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ————————————————— Xarajatlar ————————————————— */

function ExpensesView({ data, onAdd, onEdit, onDelete }) {
  const s = data.summary;
  const max = Math.max(...data.breakdown.map((b) => b.total), 1);
  return (
    <div className="grid gap-5 lg:grid-cols-5">
      <section className="card p-5 lg:col-span-2">
        <div className="mb-4 flex items-center gap-2.5">
          <IconBox icon={PieChart} tone="rose" />
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-bold tracking-tight">Foyda qayerga ketdi</h2>
            <p className="text-[12px] text-ink-400">Savdo foydasi {fmtNum(s.gross)} • xarajat {fmtNum(s.expenses)}</p>
          </div>
        </div>
        {data.breakdown.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-ink-400">Bu oyda xarajat kiritilmagan</p>
        ) : (
          <div className="space-y-3">
            {data.breakdown.map((b) => {
              const x = expenseKind(b.category); const col = expenseColor(x.color); const Icon = x.icon;
              return (
                <div key={b.category}>
                  <div className="mb-1.5 flex items-end justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2">
                      <Icon size={14} className="shrink-0 text-ink-400" />
                      <span className="truncate text-[13.5px] font-bold">{x.label}</span>
                      <span className="shrink-0 text-[11px] text-ink-400">{b.count} ta</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[13.5px] font-extrabold tabular-nums">{fmtNum(b.total)}</span>
                      <span className="block text-[11px] font-semibold text-ink-400">{b.share}%</span>
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-ink-100 dark:bg-white/10">
                    <div className={`h-full rounded-full bg-gradient-to-r ${col.bar}`} style={{ width: `${Math.max(2, (b.total / max) * 100)}%` }} />
                  </div>
                </div>
              );
            })}
            {s.gross > 0 && (
              <div className="rounded-xl bg-ink-50 px-3.5 py-3 text-[12.5px] leading-snug text-ink-600 dark:bg-white/[.03] dark:text-ink-300">
                Savdo foydasining <b>{Math.round((s.expenses / s.gross) * 100)}%</b> xarajatlarga ketdi,
                qo‘lda <b className={profitTone(s.net)}>{signed(s.net)}</b> so‘m qoldi.
              </div>
            )}
          </div>
        )}
      </section>

      <section className="card overflow-hidden lg:col-span-3">
        <div className="flex items-center gap-3 border-b border-ink-100 p-4 dark:border-white/10 sm:p-5">
          <IconBox icon={Receipt} tone="amber" />
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-bold tracking-tight">{periodLabel(data.period)} xarajatlari</h2>
            <p className="text-[12px] text-ink-400">{data.expenses.length} ta • jami {fmtMoney(s.expenses)}</p>
          </div>
          <button className="btn-primary !py-2" onClick={onAdd}><Plus size={16} /> Xarajat</button>
        </div>
        {data.expenses.length === 0 ? (
          <Empty icon={Receipt} title="Xarajat kiritilmagan"
            text="Ijara, yo‘l kira, reklama, obed — kiritib bormasangiz, foyda qayerga ketganini bilib bo‘lmaydi." />
        ) : (
          <ul className="divide-y divide-ink-100 dark:divide-white/10">
            {data.expenses.map((e) => {
              const x = expenseKind(e.category); const Icon = x.icon; const col = expenseColor(x.color);
              return (
                <li key={e.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white ${col.bar}`}><Icon size={16} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[13.5px] font-bold">{x.label}</span>
                      <MethodChip m={e.method} />
                    </div>
                    <p className="truncate text-[12px] text-ink-400">
                      {fmtShort(e.spend_date)}{e.note ? ` • ${e.note}` : ''}{e.author_name ? ` • ${e.author_name}` : ''}
                    </p>
                  </div>
                  <span className="shrink-0 text-[15px] font-extrabold tabular-nums">−{fmtNum(e.amount)}</span>
                  <RowActions row={e} onEdit={() => onEdit(e)} onDelete={() => onDelete(e)} />
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

/* ————————————————— Sahifa ————————————————— */

export default function Ipad() {
  const { canIpad } = useAuth();
  const toast = useToast();
  const [period, setPeriod] = useState(() => todayInput().slice(0, 7));
  const [day, setDay] = useState(null);           // kassa oynasi kuni (null — server tanlaydi)
  const [data, setData] = useState(null);
  const [tab, setTab] = useState(() => {
    try { const t = localStorage.getItem(TAB_KEY); return TABS.some((x) => x.key === t) ? t : 'umumiy'; } catch { return 'umumiy'; }
  });
  const [modal, setModal] = useState(null);       // {type: 'sale'|'expense'|'cash', item?, kind?}
  const [del, setDel] = useState(null);           // {type, row}
  const [busy, setBusy] = useState(false);

  const load = () => api.get(`/ipad?period=${period}${day ? `&day=${day}` : ''}`).then(setData).catch((e) => toast.error(e.message));
  useEffect(() => { load(); }, [period, day]);
  useEffect(() => { try { localStorage.setItem(TAB_KEY, tab); } catch { /* shaxsiy rejim */ } }, [tab]);
  useLiveRefresh(['ipad'], load, !modal);

  // Kassa kunini boshqa oyga o'tkazsangiz — oy ham o'sha oyga o'tadi
  const pickDay = (d) => { setDay(d); if (d.slice(0, 7) !== period) setPeriod(d.slice(0, 7)); };
  const pickPeriod = (p) => { setDay(null); setData(null); setPeriod(p); };

  const remove = async () => {
    setBusy(true);
    const path = { sale: 'sales', expense: 'expenses', cash: 'cash' }[del.type];
    try { await api.del(`/ipad/${path}/${del.row.id}`); toast.success('O‘chirildi'); setDel(null); load(); }
    catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  if (!canIpad) return null;

  const delText = () => {
    if (!del) return '';
    const r = del.row;
    if (del.type === 'sale') return `${r.model} savdosi (${fmtMoney(r.sell_price)}, foyda ${signed(r.profit)}) o‘chiriladi. Kassa va foyda hisobi shunga qarab o‘zgaradi.`;
    if (del.type === 'expense') return `${expenseKind(r.category).label} — ${fmtMoney(r.amount)} o‘chiriladi.`;
    return `Kassa yozuvi — ${fmtMoney(r.amount)} o‘chiriladi.`;
  };

  return (
    <div className="space-y-5">
      <PageHeader title="iPad do‘koni"
        subtitle={data ? `${periodLabel(period)} • ${data.summary.count} ta sotuv • sof foyda ${signed(data.summary.net)} so‘m` : 'Yuklanmoqda…'}>
        <MonthPicker period={period} onChange={pickPeriod} />
        <button className="btn-outline" onClick={() => setModal({ type: 'expense' })}><Receipt size={16} /> Xarajat</button>
        <button className="btn-primary" onClick={() => setModal({ type: 'sale' })}><Plus size={17} /> Yangi savdo</button>
      </PageHeader>

      {/* Ichki bo'limlar */}
      <div className="flex gap-1 overflow-x-auto rounded-2xl bg-ink-100 p-1 dark:bg-white/5">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-[13px] font-bold transition
              ${tab === key ? 'bg-white text-ink-900 shadow-sm dark:bg-ink-800 dark:text-white' : 'text-ink-500 hover:text-ink-800 dark:hover:text-ink-200'}`}>
            <Icon size={15} />{label}
          </button>
        ))}
      </div>

      {!data ? <Skeleton n={3} h="h-40" /> : (
        <>
          {tab === 'umumiy' && <Overview data={data} period={period} />}
          {tab === 'savdo' && (
            <SalesList data={data} onAdd={() => setModal({ type: 'sale' })}
              onEdit={(row) => setModal({ type: 'sale', item: row })} onDelete={(row) => setDel({ type: 'sale', row })} />
          )}
          {tab === 'kassa' && (
            <CashView data={data} onDay={pickDay} onMove={(kind) => setModal({ type: 'cash', kind })}
              onEdit={(row) => setModal({ type: 'cash', item: row })} onDelete={(row) => setDel({ type: 'cash', row })} />
          )}
          {tab === 'xarajat' && (
            <ExpensesView data={data} onAdd={() => setModal({ type: 'expense' })}
              onEdit={(row) => setModal({ type: 'expense', item: row })} onDelete={(row) => setDel({ type: 'expense', row })} />
          )}
        </>
      )}

      {modal?.type === 'sale' && (
        <SaleModal item={modal.item} period={period} day={data?.day} models={data?.models || []}
          onClose={() => setModal(null)} onSaved={load} />
      )}
      {modal?.type === 'expense' && (
        <ExpenseModal item={modal.item} period={period} day={data?.day} onClose={() => setModal(null)} onSaved={load} />
      )}
      {modal?.type === 'cash' && (
        <CashModal item={modal.item} kind={modal.kind} balance={data?.balance} period={period} day={data?.day}
          onClose={() => setModal(null)} onSaved={load} />
      )}
      <Confirm open={!!del} onClose={() => setDel(null)} onConfirm={remove} loading={busy} title="O‘chirish" text={delText()} />
    </div>
  );
}
