/**
 * Chiqimlar — kompaniya sarf-xarajatlari va analitikasi.
 *
 * Kirish huquqi: admin va MOLIYA bo'limi (buxgalteriya) a'zolari — bo'lim
 * kartasidagi «Chiqimlarni ko'radi» belgisi (`departments.finance`). Chegara
 * serverda: `financeOnly` (`server/src/lib/auth.js`), bu yerdagi tekshiruv
 * faqat menyu va sahifani yashirish uchun.
 *
 * Sahifa ikki xil chiqimni BIR ekranda birlashtiradi:
 *   • qo'lda kiritilgan chiqimlar (kommunal, ijara, reklama…) — kategoriya bilan;
 *   • xodimlarning ish haqi — u alohida kiritilmaydi, maosh bo'limidan
 *     avtomatik hisoblanadi (`server/src/lib/payroll.js`).
 *
 * Shuning uchun «Umumiy chiqim» raqami kompaniyaning shu oydagi haqiqiy
 * yukini ko'rsatadi va ish haqi hisobdan tushib qolmaydi.
 *
 * Kategoriya bir marta yoziladi va keyin qayta tanlanadi: forma ichida
 * «Yangi kategoriya» tugmasi bor, shuning uchun chiqim qo'shish uchun avval
 * kategoriya yaratib kelish shart emas — ikkalasi bitta qadamda bo'ladi.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Receipt, Plus, Trash2, Pencil, Loader2, CheckCircle2, Wallet, Users,
  PieChart, TrendingUp, Tags, Search, X, Coins, CalendarDays, Info, ArrowRight,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useLiveRefresh } from '../lib/live.jsx';
import { useToast } from '../components/Toast.jsx';
import {
  PageHeader, Empty, Skeleton, Modal, Confirm, Field, MoneyInput, MonthPicker, Stat,
} from '../components/UI.jsx';
import {
  fmtMoney, fmtNum, fmtShort, periodLabel, periodShort, thisPeriod, todayInput,
  EXPENSE_COLORS, expenseColor,
} from '../lib/utils.js';

/* ————————————————— Kichik qismlar ————————————————— */

/** Kategoriya belgisi — rangi bo'yicha nuqta va nomi */
const CategoryTag = ({ name, color, className = '' }) => (
  <span className={`chip ${expenseColor(color).chip} ${className}`}>
    <span className={`h-1.5 w-1.5 rounded-full ${expenseColor(color).dot}`} />
    {name}
  </span>
);

/**
 * Kategoriya kesimi — gorizontal ustunlar.
 *
 * Ustun uzunligi eng katta qatorga nisbatan olinadi (umumiy summaga emas):
 * aks holda bitta katta chiqim boshqa hammasini ko'rinmas ingichka chiziqqa
 * aylantirib qo'yardi. Foiz esa umumiydan hisoblanadi va yonida yoziladi.
 */
function Breakdown({ rows, total }) {
  const max = Math.max(...rows.map((r) => r.total), 1);
  return (
    <div className="space-y-3">
      {rows.map((r) => {
        const c = expenseColor(r.color);
        const isPayroll = r.kind === 'payroll';
        return (
          <div key={`${r.kind}-${r.id ?? 'none'}`}>
            <div className="mb-1.5 flex items-end justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${c.dot}`} />
                <span className="truncate text-[13.5px] font-bold tracking-tight">{r.name}</span>
                {isPayroll ? (
                  <span className="chip shrink-0 bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                    <Users size={10} />{r.uses} ta xodim
                  </span>
                ) : (
                  <span className="shrink-0 text-[11px] text-ink-400">{r.uses} ta yozuv</span>
                )}
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-[13.5px] font-extrabold tabular-nums">{fmtNum(r.total)}</span>
                <span className="block text-[11px] font-semibold text-ink-400 tabular-nums">{r.share}%</span>
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-ink-100 dark:bg-white/10">
              <div className={`h-full rounded-full bg-gradient-to-r ${c.bar} transition-all duration-500`}
                style={{ width: `${Math.max(2, (r.total / max) * 100)}%` }} />
            </div>
          </div>
        );
      })}
      <div className="flex items-center justify-between border-t border-ink-100 pt-3 dark:border-white/10">
        <span className="text-[13px] font-bold text-ink-500 dark:text-ink-400">Jami</span>
        <span className="text-[16px] font-extrabold tracking-tight">{fmtMoney(total)}</span>
      </div>
    </div>
  );
}

/**
 * Oylar bo'yicha ustunli grafik — tanlangan oy va undan oldingisi
 * (`TREND_MONTHS`, server/src/routes/expenses.js). Har bir ustun ikki qavat:
 * pastda ish haqi (binafsha), tepasida qolgan chiqimlar (ko'k) — shunda oydan
 * oyga nima o'zgargani bir qarashda ko'rinadi.
 *
 * Grafik ATAYLAB bosilmaydi — u faqat ko'rsatadi. Ustunni bosish oyni
 * almashtirsa, foydalanuvchi ma'lumotga qarayotib bexosdan boshqa oyga o'tib
 * ketardi; oy esa yuqoridagi tanlagich orqali ongli ravishda o'zgartiriladi.
 *
 * Ustunlar soni kam bo'lgani uchun qator kartaning butun eniga cho'zilmaydi:
 * kengligi ustun soniga qarab o'lchanadi, aks holda ikkita ustun bemaqsad
 * yoyilib, grafik o'rniga ikkita katta to'rtburchak bo'lib qolardi.
 */
function Trend({ months, period }) {
  const max = Math.max(...months.map((m) => m.total), 1);
  return (
    <div>
      <div className="mx-auto flex items-end justify-between gap-2 sm:gap-3"
        style={{ maxWidth: `${months.length * 120}px` }}>
        {months.map((m) => {
          const on = m.period === period;
          const h = Math.max(4, (m.total / max) * 100);
          const payShare = m.total > 0 ? (m.payroll / m.total) * 100 : 0;
          return (
            <div key={m.period}
              title={`${periodLabel(m.period)} — ${fmtMoney(m.total)}`}
              className="flex flex-1 flex-col items-center gap-2">
              <span className={`text-[10.5px] font-bold tabular-nums transition
                ${on ? 'text-ink-800 dark:text-ink-100' : 'text-ink-400'}`}>
                {m.total >= 1_000_000 ? `${Math.round(m.total / 100_000) / 10}M` : fmtNum(Math.round(m.total / 1000)) + 'k'}
              </span>
              <span className={`flex w-full flex-col justify-end overflow-hidden rounded-lg transition
                ${on ? 'ring-2 ring-brand-500 ring-offset-2 ring-offset-white dark:ring-offset-ink-900' : 'opacity-80'}`}
                style={{ height: '104px' }}>
                <span className="flex w-full flex-col justify-end rounded-lg bg-ink-100 dark:bg-white/5" style={{ height: '100%' }}>
                  <span className="flex w-full flex-col justify-end rounded-lg" style={{ height: `${h}%` }}>
                    <span className="w-full shrink-0 bg-gradient-to-t from-brand-500 to-brand-400" style={{ height: `${100 - payShare}%` }} />
                    <span className="w-full shrink-0 bg-gradient-to-t from-violet-600 to-violet-500" style={{ height: `${payShare}%` }} />
                  </span>
                </span>
              </span>
              <span className={`text-[10.5px] font-semibold capitalize transition
                ${on ? 'text-brand-600 dark:text-brand-400' : 'text-ink-400'}`}>
                {periodShort(m.period)}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-4 border-t border-ink-100 pt-3 dark:border-white/10">
        <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-ink-500 dark:text-ink-400">
          <span className="h-2.5 w-2.5 rounded-full bg-violet-500" /> Xodimlar ish haqi
        </span>
        <span className="flex items-center gap-1.5 text-[11.5px] font-semibold text-ink-500 dark:text-ink-400">
          <span className="h-2.5 w-2.5 rounded-full bg-brand-500" /> Boshqa chiqimlar
        </span>
      </div>
    </div>
  );
}

/* ————————————————— Chiqim formasi ————————————————— */

/**
 * Chiqim qo'shish/tahrirlash.
 *
 * Kategoriya tanlash ATAYLAB `<select>` emas, chiplar to'plami: mavjudlari bir
 * qarashda ko'rinadi va bosish bilan tanlanadi. «Yangi» tugmasi shu yerning
 * o'zida yangi kategoriya nomini yozishga imkon beradi — serverda u topilmasa
 * yaratiladi, topilsa mavjudiga ulanadi.
 */
function ExpenseModal({ item, period, categories, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(() => ({
    category_id: item?.category_id ? String(item.category_id) : '',
    amount: item?.amount || 0,
    note: item?.note || '',
    spend_date: item?.spend_date ? String(item.spend_date).slice(0, 10) : `${period}-01`,
  }));
  const [fresh, setFresh] = useState({ on: false, name: '', color: 'brand' });
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);

  // Yangi chiqimda sana — joriy oy bo'lsa bugun, o'tgan oy bo'lsa o'sha oyning 1-kuni
  useEffect(() => {
    if (item) return;
    const today = todayInput();
    setForm((f) => ({ ...f, spend_date: today.startsWith(period) ? today : `${period}-01` }));
  }, [item, period]);

  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? categories.filter((c) => c.name.toLowerCase().includes(n)) : categories;
  }, [categories, q]);

  const save = async () => {
    if (form.amount <= 0) return toast.error('Summani kiriting');
    if (fresh.on && !fresh.name.trim()) return toast.error('Yangi kategoriya nomini yozing');
    setBusy(true);
    try {
      const body = {
        amount: form.amount, note: form.note, spend_date: form.spend_date,
        ...(fresh.on
          ? { category_name: fresh.name.trim(), category_color: fresh.color }
          : { category_id: form.category_id ? Number(form.category_id) : null, category_name: '' }),
      };
      if (item) await api.put(`/expenses/${item.id}`, body);
      else await api.post('/expenses', body);
      toast.success(item ? 'Chiqim yangilandi' : 'Chiqim qo‘shildi');
      onSaved(); onClose();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  const picked = categories.find((c) => String(c.id) === String(form.category_id));

  return (
    <Modal open onClose={onClose} title={item ? 'Chiqimni tahrirlash' : 'Yangi chiqim'}
      subtitle={item ? `${item.category_name || 'Kategoriyasiz'} • ${fmtMoney(item.amount)}` : periodLabel(period)}
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Bekor qilish</button>
        <button className="btn-primary" onClick={save} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Saqlash
        </button>
      </>}>
      <div className="space-y-4">
        <Field label="Summa">
          <MoneyInput value={form.amount} autoFocus className="text-[17px]"
            onChange={(v) => setForm((f) => ({ ...f, amount: v }))} />
        </Field>

        <Field label="Kategoriya"
          hint={fresh.on
            ? 'Yangi kategoriya saqlanadi va keyingi safar ro‘yxatdan tanlanadi.'
            : 'Mavjudini tanlang yoki «Yangi» tugmasi bilan yangisini yarating.'}>
          {fresh.on ? (
            <div className="space-y-2.5 rounded-xl border border-brand-300 bg-brand-50/50 p-3 dark:border-brand-500/40 dark:bg-brand-500/10">
              <div className="flex items-center gap-2">
                <input className="field !py-2 font-semibold" autoFocus value={fresh.name}
                  onChange={(e) => setFresh((s) => ({ ...s, name: e.target.value }))}
                  placeholder="Masalan: Kommunal to‘lovlar" />
                <button type="button" title="Bekor qilish"
                  onClick={() => setFresh({ on: false, name: '', color: 'brand' })}
                  className="shrink-0 rounded-lg p-2 text-ink-400 transition hover:bg-white hover:text-rose-600 dark:hover:bg-white/10">
                  <X size={16} />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(EXPENSE_COLORS).map(([k, v]) => (
                  <button type="button" key={k} title={v.label}
                    onClick={() => setFresh((s) => ({ ...s, color: k }))}
                    className={`h-7 w-7 rounded-lg bg-gradient-to-br ${v.bar} transition
                      ${fresh.color === k ? 'ring-2 ring-ink-900 ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-ink-900' : 'opacity-60 hover:opacity-100'}`} />
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-ink-200 p-2.5 dark:border-white/10">
              {categories.length > 8 && (
                <div className="relative mb-2">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
                  <input className="field !py-2 pl-9 !text-[13px]" placeholder="Kategoriya qidirish…"
                    value={q} onChange={(e) => setQ(e.target.value)} />
                </div>
              )}
              <div className="flex max-h-[190px] flex-wrap gap-1.5 overflow-y-auto">
                {list.map((c) => {
                  const on = String(c.id) === String(form.category_id);
                  const col = expenseColor(c.color);
                  return (
                    <button type="button" key={c.id}
                      onClick={() => setForm((f) => ({ ...f, category_id: on ? '' : String(c.id) }))}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[13px] font-semibold transition
                        ${on ? 'border-transparent bg-gradient-to-r text-white shadow-lg ' + col.bar
                          : 'border-ink-200 text-ink-600 hover:bg-ink-50 dark:border-white/10 dark:text-ink-300 dark:hover:bg-white/5'}`}>
                      {!on && <span className={`h-1.5 w-1.5 rounded-full ${col.dot}`} />}
                      {on && <CheckCircle2 size={13} />}
                      {c.name}
                    </button>
                  );
                })}
                <button type="button" onClick={() => setFresh({ on: true, name: q.trim(), color: 'brand' })}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-ink-300 px-3 py-2 text-[13px] font-semibold text-ink-500 transition hover:border-brand-400 hover:text-brand-600 dark:border-white/20 dark:text-ink-400">
                  <Plus size={14} /> Yangi
                </button>
              </div>
              {!categories.length && (
                <p className="px-1 py-2 text-[12.5px] text-ink-400">
                  Hali kategoriya yo‘q — «Yangi» tugmasi bilan birinchisini yarating.
                </p>
              )}
            </div>
          )}
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Sana" hint="Chiqim qaysi oyga tushishini shu sana belgilaydi">
            <input type="date" className="field" value={form.spend_date}
              onChange={(e) => setForm((f) => ({ ...f, spend_date: e.target.value }))} />
          </Field>
          <Field label="Izoh" hint="Ixtiyoriy">
            <input className="field" value={form.note} placeholder="Avgust oyi svet va suv"
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} />
          </Field>
        </div>

        {(picked || fresh.on) && form.amount > 0 && (
          <div className="flex items-center gap-2.5 rounded-xl bg-ink-50 px-3.5 py-3 dark:bg-white/[.03]">
            <Info size={15} className="shrink-0 text-ink-400" />
            <p className="text-[12.5px] leading-snug text-ink-600 dark:text-ink-300">
              <b>{fresh.on ? fresh.name.trim() || 'Yangi kategoriya' : picked.name}</b> uchun{' '}
              <b>{fmtMoney(form.amount)}</b> yoziladi.
            </p>
          </div>
        )}
      </div>
    </Modal>
  );
}

/* ————————————————— Kategoriyalar boshqaruvi ————————————————— */

/**
 * Kategoriyalarni nomlash, rangini almashtirish va o'chirish.
 * O'chirilgan kategoriyaning chiqimlari YO'QOLMAYDI — «Kategoriyasiz» bo'lib
 * qoladi, shuning uchun hisobotdagi umumiy summa o'zgarmaydi.
 */
function CategoriesModal({ categories, onClose, onChanged }) {
  const toast = useToast();
  const [rows, setRows] = useState(categories);
  const [edit, setEdit] = useState(null);      // {id, name, color}
  const [fresh, setFresh] = useState(null);    // {name, color}
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);

  const reload = async () => {
    const list = await api.get('/expenses/categories').catch(() => null);
    if (list) setRows(list);
    onChanged();
  };

  const saveEdit = async () => {
    if (!edit.name.trim()) return toast.error('Nomini kiriting');
    setBusy(true);
    try {
      await api.put(`/expenses/categories/${edit.id}`, { name: edit.name.trim(), color: edit.color });
      toast.success('Kategoriya yangilandi'); setEdit(null); await reload();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  const saveNew = async () => {
    if (!fresh.name.trim()) return toast.error('Nomini kiriting');
    setBusy(true);
    try {
      await api.post('/expenses/categories', { name: fresh.name.trim(), color: fresh.color });
      toast.success('Kategoriya qo‘shildi'); setFresh(null); await reload();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  const remove = async () => {
    setBusy(true);
    try {
      const res = await api.del(`/expenses/categories/${del.id}`);
      toast.success(res.orphaned
        ? `O‘chirildi — ${res.orphaned} ta chiqim «Kategoriyasiz» bo‘lib qoldi`
        : 'Kategoriya o‘chirildi');
      setDel(null); await reload();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  const Palette = ({ value, onPick }) => (
    <div className="flex flex-wrap gap-1.5">
      {Object.entries(EXPENSE_COLORS).map(([k, v]) => (
        <button type="button" key={k} title={v.label} onClick={() => onPick(k)}
          className={`h-7 w-7 rounded-lg bg-gradient-to-br ${v.bar} transition
            ${value === k ? 'ring-2 ring-ink-900 ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-ink-900' : 'opacity-60 hover:opacity-100'}`} />
      ))}
    </div>
  );

  return (
    <>
      <Modal open onClose={onClose} title="Kategoriyalar" subtitle={`${rows.length} ta • chiqimlar shular bo‘yicha guruhlanadi`}
        footer={<button className="btn-ghost" onClick={onClose}>Yopish</button>}>
        <div className="space-y-2">
          {rows.map((c) => {
            const col = expenseColor(c.color);
            const editing = edit?.id === c.id;
            return (
              <div key={c.id} className="rounded-xl border border-ink-100 p-3 dark:border-white/10">
                {editing ? (
                  <div className="space-y-2.5">
                    <input className="field !py-2 font-semibold" autoFocus value={edit.name}
                      onChange={(e) => setEdit((s) => ({ ...s, name: e.target.value }))} />
                    <Palette value={edit.color} onPick={(color) => setEdit((s) => ({ ...s, color }))} />
                    <div className="flex justify-end gap-2">
                      <button className="btn-ghost !py-1.5 !text-[12.5px]" onClick={() => setEdit(null)}>Bekor</button>
                      <button className="btn-primary !py-1.5 !text-[12.5px]" onClick={saveEdit} disabled={busy}>
                        {busy && <Loader2 size={13} className="animate-spin" />} Saqlash
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <span className={`h-9 w-9 shrink-0 rounded-xl bg-gradient-to-br ${col.bar}`} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-bold">{c.name}</p>
                      <p className="truncate text-[11.5px] text-ink-400">
                        {c.uses ? `${c.uses} ta yozuv • jami ${fmtMoney(c.total_all)}` : (c.note || 'Hali ishlatilmagan')}
                      </p>
                    </div>
                    <button onClick={() => setEdit({ id: c.id, name: c.name, color: c.color })} title="Tahrirlash"
                      className="shrink-0 rounded-lg p-1.5 text-ink-400 transition hover:bg-ink-100 hover:text-brand-600 dark:hover:bg-white/10">
                      <Pencil size={15} />
                    </button>
                    <button onClick={() => setDel(c)} title="O‘chirish"
                      className="shrink-0 rounded-lg p-1.5 text-ink-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
                      <Trash2 size={15} />
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          {fresh ? (
            <div className="space-y-2.5 rounded-xl border border-brand-300 bg-brand-50/50 p-3 dark:border-brand-500/40 dark:bg-brand-500/10">
              <input className="field !py-2 font-semibold" autoFocus value={fresh.name} placeholder="Kategoriya nomi"
                onChange={(e) => setFresh((s) => ({ ...s, name: e.target.value }))} />
              <Palette value={fresh.color} onPick={(color) => setFresh((s) => ({ ...s, color }))} />
              <div className="flex justify-end gap-2">
                <button className="btn-ghost !py-1.5 !text-[12.5px]" onClick={() => setFresh(null)}>Bekor</button>
                <button className="btn-primary !py-1.5 !text-[12.5px]" onClick={saveNew} disabled={busy}>
                  {busy && <Loader2 size={13} className="animate-spin" />} Qo‘shish
                </button>
              </div>
            </div>
          ) : (
            <button onClick={() => setFresh({ name: '', color: 'brand' })} className="btn-ghost w-full !py-2.5 !text-[13px]">
              <Plus size={15} /> Yangi kategoriya
            </button>
          )}
        </div>
      </Modal>

      <Confirm open={!!del} onClose={() => setDel(null)} onConfirm={remove} loading={busy}
        title="Kategoriyani o‘chirish"
        text={del ? `«${del.name}» o‘chiriladi. ${del.uses
          ? `Undagi ${del.uses} ta chiqim o‘chmaydi — «Kategoriyasiz» bo‘lib qoladi va umumiy summa o‘zgarmaydi.`
          : 'Bu kategoriyada hali chiqim yo‘q.'}` : ''} />
    </>
  );
}

/* ————————————————— Sahifa ————————————————— */

export default function Expenses() {
  const { canExpenses } = useAuth();
  const toast = useToast();
  const [period, setPeriod] = useState(thisPeriod);
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);       // {item} yoki {} — yangi
  const [cats, setCats] = useState(false);
  const [del, setDel] = useState(null);
  const [q, setQ] = useState('');

  const load = () => api.get(`/expenses?period=${period}`).then(setData).catch((e) => toast.error(e.message));
  useEffect(() => { setData(null); load(); }, [period]);
  // Boshqa qurilmadan chiqim kiritilsa sahifa o'zi yangilanadi (forma ochiq bo'lsa to'xtaydi)
  useLiveRefresh(['expenses', 'salary', 'users'], load, !form && !cats);

  const entries = useMemo(() => {
    if (!data) return [];
    const n = q.trim().toLowerCase();
    return n
      ? data.entries.filter((e) => `${e.category_name || ''} ${e.note || ''}`.toLowerCase().includes(n))
      : data.entries;
  }, [data, q]);

  const remove = async () => {
    try { await api.del(`/expenses/${del.id}`); setDel(null); toast.success('Chiqim o‘chirildi'); load(); }
    catch (e) { toast.error(e.message); }
  };

  // Sahifa admin va buxgalteriya uchun — server ham shu chegarani qo'yadi (403)
  if (!canExpenses) return null;

  const t = data?.totals;
  const p = data?.payroll;

  return (
    <div className="space-y-5">
      <PageHeader title="Chiqimlar"
        subtitle={data
          ? `${periodLabel(period)} • ${t.count} ta yozuv${t.count ? '' : ' — hali chiqim kiritilmagan'}`
          : 'Yuklanmoqda…'}>
        <MonthPicker period={period} onChange={setPeriod} />
        <button className="btn-outline" onClick={() => setCats(true)}><Tags size={16} /> Kategoriyalar</button>
        <button className="btn-primary" onClick={() => setForm({})}><Plus size={17} /> Yangi chiqim</button>
      </PageHeader>

      {!data ? <Skeleton n={3} h="h-40" /> : (
        <>
          {/* Umumiy chiqim — ish haqi bilan birga */}
          <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-ink-900 via-ink-900 to-brand-900 p-6 text-white shadow-lift">
            <div className="absolute -right-12 -top-16 h-56 w-56 rounded-full bg-brand-500/25 blur-3xl" />
            <div className="absolute -bottom-24 left-8 h-56 w-56 rounded-full bg-violet-500/20 blur-3xl" />
            <div className="relative">
              <p className="text-[12.5px] font-medium text-white/50">{periodLabel(period)} — umumiy chiqim</p>
              <p className="mt-1 text-[34px] font-extrabold leading-none tracking-tight sm:text-[42px]">{fmtNum(t.total)}</p>
              <p className="mt-1 text-[13px] text-white/60">so‘m — ish haqi va boshqa xarajatlar bilan</p>

              <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur">
                  <p className="flex items-center gap-1.5 text-[12px] text-white/60">
                    <span className="h-2 w-2 rounded-full bg-violet-400" /> Xodimlar ish haqi
                  </p>
                  <p className="mt-0.5 text-[18px] font-extrabold tracking-tight">{fmtNum(t.payroll)}</p>
                  <p className="text-[11px] text-white/45">{p.staff} ta xodim • berilgan {fmtNum(p.paid)}</p>
                </div>
                <div className="rounded-2xl bg-white/10 px-4 py-3 backdrop-blur">
                  <p className="flex items-center gap-1.5 text-[12px] text-white/60">
                    <span className="h-2 w-2 rounded-full bg-brand-400" /> Boshqa chiqimlar
                  </p>
                  <p className="mt-0.5 text-[18px] font-extrabold tracking-tight">{fmtNum(t.expenses)}</p>
                  <p className="text-[11px] text-white/45">{t.count} ta yozuv</p>
                </div>
              </div>

              {/* Ish haqi va chiqim nisbati — bitta chiziqda */}
              <div className="mt-4 flex h-2.5 w-full overflow-hidden rounded-full bg-white/15">
                <span className="bg-violet-500 transition-all duration-500"
                  style={{ width: `${t.total ? (t.payroll / t.total) * 100 : 0}%` }} />
                <span className="bg-brand-400 transition-all duration-500"
                  style={{ width: `${t.total ? (t.expenses / t.total) * 100 : 0}%` }} />
              </div>
            </div>
          </section>

          <section className="grid gap-3 sm:grid-cols-3">
            <Stat icon={Users} tone="violet" label="Ish haqi" value={fmtMoney(t.payroll)}
              hint={p.bonus || p.jarima ? `bonus ${fmtNum(p.bonus)} • ushlanma ${fmtNum(p.jarima)}` : `${p.staff} ta xodim`} />
            <Stat icon={Receipt} tone="brand" label="Boshqa chiqimlar" value={fmtMoney(t.expenses)}
              hint={`${data.breakdown.filter((b) => b.kind === 'category').length} ta kategoriya`} />
            <Stat icon={Coins} tone="emerald" label={`${t.year}-yil chiqimlari`} value={fmtMoney(t.year_expenses)}
              hint={`${t.year_count} ta yozuv • ish haqisiz`} />
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            {/* Kategoriya kesimi */}
            <section className="card p-5">
              <div className="mb-4 flex items-center gap-2.5">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
                  <PieChart size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-[15px] font-bold tracking-tight">Kategoriyalar kesimi</h2>
                  <p className="text-[12px] text-ink-400">Qaysi yo‘nalishga qancha sarflandi</p>
                </div>
              </div>
              {data.breakdown.length === 0
                ? <Empty icon={PieChart} title="Bu oyda chiqim yo‘q" text="Birinchi chiqimni qo‘shing — kesim shu yerda chiziladi." />
                : <Breakdown rows={data.breakdown} total={t.total} />}
            </section>

            {/* Oylar dinamikasi */}
            <section className="card p-5">
              <div className="mb-4 flex items-center gap-2.5">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300">
                  <TrendingUp size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-[15px] font-bold tracking-tight">Oylar bo‘yicha</h2>
                  <p className="text-[12px] text-ink-400">Tanlangan oy o‘tgan oyga nisbatan</p>
                </div>
              </div>
              <Trend months={data.months} period={period} />
              <p className="mt-3 flex items-start gap-1.5 text-[11.5px] leading-relaxed text-ink-400">
                <Info size={13} className="mt-0.5 shrink-0" />
                O‘tgan oylardagi ish haqi hozirgi belgilangan oyliklar asosida hisoblanadi —
                tizim oylik miqdorining tarixini saqlamaydi. Bonus va ushlanmalar esa o‘sha oyniki.
              </p>
            </section>
          </div>

          {/* Chiqimlar ro'yxati */}
          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center gap-3 border-b border-ink-100 p-4 dark:border-white/10 sm:p-5">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
                <Receipt size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-[15px] font-bold tracking-tight">{periodLabel(period)} chiqimlari</h2>
                <p className="text-[12px] text-ink-400">{entries.length} ta yozuv • jami {fmtMoney(t.expenses)}</p>
              </div>
              {data.entries.length > 5 && (
                <div className="relative min-w-[180px] flex-1 sm:max-w-[260px]">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
                  <input className="field !py-2 pl-9 !text-[13px]" placeholder="Kategoriya yoki izoh…"
                    value={q} onChange={(e) => setQ(e.target.value)} />
                  {q && <button onClick={() => setQ('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-400"><X size={14} /></button>}
                </div>
              )}
            </div>

            {entries.length === 0 ? (
              <Empty icon={Receipt}
                title={data.entries.length ? 'Yozuv topilmadi' : 'Bu oyda chiqim kiritilmagan'}
                text={data.entries.length
                  ? 'Qidiruvni o‘zgartirib ko‘ring.'
                  : 'Kommunal, ijara, reklama — har bir xarajatni kategoriyasi bilan yozib boring.'}
                action={!data.entries.length && (
                  <button className="btn-primary" onClick={() => setForm({})}><Plus size={16} /> Yangi chiqim</button>
                )} />
            ) : (
              <ul className="divide-y divide-ink-100 dark:divide-white/10">
                {entries.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center gap-3 px-4 py-3 transition hover:bg-ink-50/70 dark:hover:bg-white/[.03] sm:px-5">
                    <span className={`h-10 w-1.5 shrink-0 rounded-full bg-gradient-to-b ${expenseColor(e.category_color).bar}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CategoryTag name={e.category_name || 'Kategoriyasiz'} color={e.category_id ? e.category_color : 'ink'} />
                        <span className="flex items-center gap-1 text-[11.5px] font-semibold text-ink-400">
                          <CalendarDays size={11} />{fmtShort(e.spend_date)}
                        </span>
                      </div>
                      {e.note && <p className="mt-1 truncate text-[13px] text-ink-600 dark:text-ink-300">{e.note}</p>}
                      {e.admin_name && <p className="text-[11px] text-ink-400">Kiritdi: {e.admin_name}</p>}
                    </div>
                    <span className="shrink-0 text-[15px] font-extrabold tabular-nums">{fmtNum(e.amount)}</span>
                    <div className="flex shrink-0 gap-1">
                      <button onClick={() => setForm({ item: e })} title="Tahrirlash"
                        className="rounded-lg p-1.5 text-ink-400 transition hover:bg-ink-100 hover:text-brand-600 dark:hover:bg-white/10">
                        <Pencil size={15} />
                      </button>
                      <button onClick={() => setDel(e)} title="O‘chirish"
                        className="rounded-lg p-1.5 text-ink-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {/* Ish haqi bu ro'yxatga kirmaydi — u maosh bo'limidan keladi, shuni aytib qo'yamiz */}
            <div className="flex flex-wrap items-center gap-2 border-t border-ink-100 bg-ink-50/60 px-4 py-3 dark:border-white/10 dark:bg-white/[.03] sm:px-5">
              <Wallet size={15} className="shrink-0 text-violet-500" />
              <p className="flex-1 text-[12px] leading-snug text-ink-500 dark:text-ink-400">
                Xodimlar ish haqi ({fmtMoney(t.payroll)}) bu ro‘yxatga kirmaydi — u{' '}
                <b>Maoshlar</b> bo‘limidan avtomatik hisoblanadi va umumiy chiqimga qo‘shiladi.
              </p>
              <Link to="/buxgalteriya/maosh"
                className="hidden text-[12px] font-semibold text-brand-600 hover:underline dark:text-brand-400 sm:inline-flex sm:items-center sm:gap-1">
                Maoshlar <ArrowRight size={12} />
              </Link>
            </div>
          </section>
        </>
      )}

      {form && (
        <ExpenseModal item={form.item} period={period} categories={data?.categories || []}
          onClose={() => setForm(null)} onSaved={load} />
      )}
      {cats && (
        <CategoriesModal categories={data?.categories || []} onClose={() => setCats(false)} onChanged={load} />
      )}
      <Confirm open={!!del} onClose={() => setDel(null)} onConfirm={remove} title="Chiqimni o‘chirish"
        text={del ? `${del.category_name || 'Kategoriyasiz'} — ${fmtMoney(del.amount)} o‘chiriladi. Bu amalni qaytarib bo‘lmaydi.` : ''} />
    </div>
  );
}
