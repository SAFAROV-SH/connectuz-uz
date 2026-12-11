import { useEffect, useMemo, useState } from 'react';
import {
  Wallet, HandCoins, PiggyBank, CalendarClock,
  Plus, Settings2, History, Trash2, Loader2, TrendingUp, Users, CheckCircle2, Pencil, RotateCcw,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useLiveRefresh } from '../lib/live.jsx';
import { useToast } from '../components/Toast.jsx';
import { PageHeader, Avatar, Empty, Skeleton, Modal, Confirm, Field, MoneyInput, MonthPicker, Stat } from '../components/UI.jsx';
import {
  fmtMoney, fmtNum, fmtShort, periodLabel, periodShort, paydayLabel,
  thisPeriod, SALARY_KIND, carryLabel, fmtCarry,
} from '../lib/utils.js';

/* ——— Kichik qismlar ——— */

/**
 * `accrued` — shu oy bilan birga jami berilishi kerak bo'lgan summa (`due`:
 * hisoblangan + o'tgan oylardan qolgan), aks holda qoldig'i bor xodimda foiz
 * 100 dan oshib ketardi.
 */
const Progress = ({ paid, accrued, remaining }) => {
  const pct = accrued > 0 ? Math.min(100, Math.round((paid / accrued) * 100)) : 0;
  return (
    <div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-ink-100 dark:bg-white/10">
        <div className="h-full rounded-full bg-gradient-to-r from-brand-400 to-brand-600 transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
      <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-[11.5px] font-medium text-ink-400">
        <span>Berilgan: {fmtMoney(paid)} • {pct}%</span>
        {remaining !== undefined && <span className="font-bold text-ink-600 dark:text-ink-300">Qolgan: {fmtMoney(remaining)}</span>}
      </div>
    </div>
  );
};

function EntryRow({ e, onDelete }) {
  const k = SALARY_KIND[e.kind] || SALARY_KIND.avans;
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-ink-100 p-3 dark:border-white/10">
      <span className={`chip ${k.chip} shrink-0`}>{k.label}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-bold">{k.sign > 0 ? '+' : '−'} {fmtMoney(e.amount)}</p>
        <p className="truncate text-[11.5px] text-ink-400">
          {fmtShort(e.entry_date)}{e.note ? ` • ${e.note}` : ''}{e.admin_name ? ` • ${e.admin_name}` : ''}
        </p>
      </div>
      {onDelete && (
        <button onClick={() => onDelete(e)} className="rounded-lg p-1.5 text-ink-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
          <Trash2 size={15} />
        </button>
      )}
    </div>
  );
}

/* ——— Xodim ko'rinishi ——— */

function MySalary({ period, setPeriod }) {
  const toast = useToast();
  const [data, setData] = useState(null);

  const load = () => api.get(`/salary?period=${period}`).then(setData).catch((e) => toast.error(e.message));
  useEffect(() => { setData(null); load(); }, [period]);
  useLiveRefresh(['salary'], load);

  const s = data?.summary;

  return (
    <div className="space-y-5">
      <PageHeader title="Maoshim" subtitle="Oylik, avans va qolgan summa">
        <MonthPicker period={period} onChange={setPeriod} />
      </PageHeader>

      {!data ? <Skeleton n={2} h="h-40" /> : (
        <>
          <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-ink-900 via-ink-900 to-brand-900 p-6 text-white shadow-lift">
            <div className="absolute -right-12 -top-16 h-56 w-56 rounded-full bg-brand-500/25 blur-3xl" />
            <div className="relative">
              <p className="text-[12.5px] font-medium text-white/50">{periodLabel(period, true)} oyligi</p>
              <p className="mt-1 text-[34px] font-extrabold leading-none tracking-tight sm:text-[40px]">{fmtNum(s.remaining)}</p>
              <p className="mt-1 text-[13px] text-white/60">
                {s.carry ? 'jami olinishi kerak (o‘tgan oylar bilan), so‘m' : 'qolgan oylik, so‘m'}
              </p>

              <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                {[
                  ['Oylik kuni', paydayLabel(period, s.payday)],
                  ['Oylik', fmtMoney(s.salary)],
                  ['Bonus', fmtMoney(s.bonus)],
                  ['Oldindan olingan', fmtMoney(s.avans)],
                  // Qoldiq bo'lsa — alohida qatorda: bu oyning o'zi va o'tgan oylardan kelgani
                  ...(s.carry ? [
                    [carryLabel(s.carry), fmtCarry(s.carry)],
                    ['Shu oyning qolgani', fmtMoney(s.month_remaining)],
                  ] : []),
                ].map(([l, v]) => (
                  <div key={l} className="flex items-center justify-between rounded-2xl bg-white/10 px-4 py-3 backdrop-blur">
                    <span className="text-[12.5px] text-white/60">{l}</span>
                    <span className="text-[14px] font-bold">{v}</span>
                  </div>
                ))}
              </div>

              <div className="mt-5"><Progress paid={s.paid} accrued={s.due} /></div>
            </div>
          </section>

          {(s.bonus > 0 || s.jarima > 0 || s.tolov > 0) && (
            <section className="grid gap-3 sm:grid-cols-3">
              {s.bonus > 0 && <Stat icon={TrendingUp} tone="brand" label="Bonus" value={fmtMoney(s.bonus)} />}
              {s.jarima > 0 && <Stat icon={Wallet} tone="amber" label="Ushlanma" value={fmtMoney(s.jarima)} />}
              {s.tolov > 0 && <Stat icon={CheckCircle2} tone="emerald" label="To‘langan" value={fmtMoney(s.tolov)} />}
            </section>
          )}

          <section className="card p-5">
            <h2 className="mb-3 flex items-center gap-2 text-[15px] font-bold tracking-tight"><History size={17} className="text-ink-400" /> Shu oydagi harakatlar</h2>
            {data.entries.length === 0
              ? <Empty icon={HandCoins} title="Harakat yo‘q" text="Bu oy uchun hali avans yoki to‘lov kiritilmagan." />
              : <div className="space-y-2.5">{data.entries.map((e) => <EntryRow key={e.id} e={e} />)}</div>}
          </section>

          {data.months.length > 1 && (
            <section className="card p-5">
              <h2 className="mb-3 text-[15px] font-bold tracking-tight">Oxirgi oylar</h2>
              <div className="space-y-2">
                {data.months.map((m) => (
                  <button key={m.period} onClick={() => setPeriod(m.period)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition
                      ${m.period === period ? 'bg-brand-50 dark:bg-brand-500/10' : 'bg-ink-50 hover:bg-ink-100 dark:bg-white/[.03] dark:hover:bg-white/[.06]'}`}>
                    <span className="w-[70px] shrink-0 text-[12.5px] font-bold">{periodShort(m.period)}</span>
                    <span className="flex-1 text-[12px] text-ink-400">olingan {fmtNum(m.paid)} • shu oyning qolgani</span>
                    <span className="text-[13px] font-extrabold">{fmtNum(m.remaining)}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

/* ——— Admin ko'rinishi ——— */

function SettingsModal({ user, onClose, onSaved }) {
  const toast = useToast();
  const [salary, setSalary] = useState(user.salary || 0);
  const [payday, setPayday] = useState(user.payday || 5);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    try { await api.put(`/salary/${user.id}`, { salary, payday }); toast.success('Oylik saqlandi'); onSaved(); onClose(); }
    catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} size="sm" title="Oylikni belgilash" subtitle={user.full_name}
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Bekor qilish</button>
        <button className="btn-primary" onClick={save} disabled={busy}>{busy && <Loader2 size={15} className="animate-spin" />} Saqlash</button>
      </>}>
      <div className="space-y-4">
        <Field label="Oylik miqdori"><MoneyInput value={salary} onChange={setSalary} autoFocus className="text-[16px]" /></Field>
        <Field label="Oylik beriladigan kun" hint="Keyingi oyning shu kunida to‘lanadi">
          <input type="number" min="1" max="31" className="field" value={payday}
            onChange={(e) => setPayday(Number(e.target.value) || 1)} />
        </Field>
      </div>
    </Modal>
  );
}

function EntryModal({ user, period, onClose, onSaved }) {
  const toast = useToast();
  const [kind, setKind] = useState('avans');
  const [amount, setAmount] = useState(0);
  const [note, setNote] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (amount <= 0) return toast.error('Summani kiriting');
    setBusy(true);
    try {
      await api.post(`/salary/${user.id}/entries`, { kind, amount, note, entry_date: date, period });
      toast.success(`${SALARY_KIND[kind].label} kiritildi`); onSaved(); onClose();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} size="sm" title="Summa kiritish" subtitle={`${user.full_name} • ${periodLabel(period)}`}
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Bekor qilish</button>
        <button className="btn-primary" onClick={save} disabled={busy}>{busy && <Loader2 size={15} className="animate-spin" />} Kiritish</button>
      </>}>
      <div className="space-y-4">
        <div>
          <label className="label">Turi</label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {Object.entries(SALARY_KIND).map(([k, v]) => (
              <button key={k} onClick={() => setKind(k)}
                className={`rounded-xl border px-2 py-2.5 text-[12.5px] font-semibold transition
                  ${kind === k ? 'border-brand-500 bg-brand-600 text-white shadow-lg shadow-brand-600/20'
                    : 'border-ink-200 text-ink-500 hover:bg-ink-50 dark:border-white/10 dark:hover:bg-white/5'}`}>
                {v.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[11.5px] text-ink-400">{SALARY_KIND[kind].short}</p>
        </div>
        <Field label="Summa"><MoneyInput value={amount} onChange={setAmount} autoFocus className="text-[16px]" /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Sana"><input type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Izoh"><input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="ixtiyoriy" /></Field>
        </div>
      </div>
    </Modal>
  );
}

/**
 * «O'tgan oylardan qolgan» summani qo'lda belgilash — admin va buxgalteriya.
 * Tanlangan oy boshidagi qoldiq shu summa bo'ladi, keyingi oylar undan avtomatik
 * davom etadi. «Avtomatik hisobga qaytarish» tuzatishni olib tashlaydi.
 */
function CarryModal({ user, period, onClose, onSaved }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [sign, setSign] = useState(1);
  const [amount, setAmount] = useState(0);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get(`/salary/${user.id}?period=${period}`).then((d) => {
      setData(d);
      const v = d.carry_fix ? d.carry_fix.amount : d.carry_auto;
      setSign(v < 0 ? -1 : 1);
      setAmount(Math.abs(v));
      setNote(d.carry_fix?.note || '');
    }).catch((e) => toast.error(e.message));
  }, [user.id, period]);

  const done = (msg) => { toast.success(msg); onSaved(); onClose(); };

  const save = async () => {
    setBusy(true);
    try {
      await api.put(`/salary/${user.id}/carry`, { period, amount: sign * amount, note });
      done('Qoldiq saqlandi');
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  const reset = async () => {
    setBusy(true);
    try {
      await api.del(`/salary/${user.id}/carry?period=${period}`);
      done('Avtomatik hisobga qaytarildi');
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  const fix = data?.carry_fix;
  return (
    <Modal open onClose={onClose} size="sm" title="O‘tgan oylardan qolgan" subtitle={`${user.full_name} • ${periodLabel(period)}`}
      footer={<>
        {fix && (
          <button className="btn-ghost mr-auto" onClick={reset} disabled={busy}><RotateCcw size={15} /> Avtomatik</button>
        )}
        <button className="btn-ghost" onClick={onClose}>Bekor qilish</button>
        <button className="btn-primary" onClick={save} disabled={busy || !data}>{busy && <Loader2 size={15} className="animate-spin" />} Saqlash</button>
      </>}>
      {!data ? <Skeleton n={2} h="h-12" /> : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {[[1, 'Qolgan (qarz)'], [-1, 'Ortiqcha olingan']].map(([v, l]) => (
              <button key={v} onClick={() => setSign(v)}
                className={`rounded-xl border px-2 py-2.5 text-[12.5px] font-semibold transition
                  ${sign === v ? 'border-brand-500 bg-brand-600 text-white shadow-lg shadow-brand-600/20'
                    : 'border-ink-200 text-ink-500 hover:bg-ink-50 dark:border-white/10 dark:hover:bg-white/5'}`}>
                {l}
              </button>
            ))}
          </div>
          <Field label="Summa" hint={`Avtomatik hisob: ${fmtCarry(data.carry_auto)}`}>
            <MoneyInput value={amount} onChange={setAmount} autoFocus className="text-[16px]" />
          </Field>
          <Field label="Izoh"><input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="masalan: eski qarz ko‘chirildi" /></Field>
          <p className="text-[11.5px] text-ink-400">
            {periodLabel(period)} boshidagi qoldiq shu summa bo‘ladi, keyingi oylar undan avtomatik davom etadi.
            {fix && ` Oxirgi tuzatish: ${fix.admin_name || '—'}.`}
          </p>
        </div>
      )}
    </Modal>
  );
}

function HistoryModal({ user, period, onClose, onChanged }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [del, setDel] = useState(null);

  const load = () => api.get(`/salary/${user.id}?period=${period}`).then(setData).catch((e) => toast.error(e.message));
  useEffect(() => { load(); }, [user.id, period]);

  const remove = async () => {
    try {
      await api.del(`/salary/entries/${del.id}`);
      setDel(null); toast.success('O‘chirildi'); load(); onChanged();
    } catch (e) { toast.error(e.message); }
  };

  const s = data?.summary;
  return (
    <>
      <Modal open onClose={onClose} title={user.full_name} subtitle={`${periodLabel(period)} • maosh tarixi`}>
        {!data ? <Skeleton n={3} h="h-16" /> : (
          <div className="space-y-4">
            <div className={`grid gap-3 ${s.carry ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
              <Stat icon={Wallet} tone="brand" label="Hisoblangan" value={fmtMoney(s.accrued)} />
              {s.carry !== 0 && (
                <Stat icon={CalendarClock} tone={s.carry > 0 ? 'violet' : 'rose'} label={carryLabel(s.carry)} value={fmtCarry(s.carry)} />
              )}
              <Stat icon={PiggyBank} tone="emerald" label="Qolgan" value={fmtMoney(s.remaining)}
                hint={s.carry ? `shu oy: ${fmtNum(s.month_remaining)}` : undefined} />
            </div>
            <Progress paid={s.paid} accrued={s.due} />
            {data.entries.length === 0
              ? <Empty icon={HandCoins} title="Yozuv yo‘q" text="Bu oyda summa kiritilmagan." />
              : <div className="space-y-2.5">{data.entries.map((e) => <EntryRow key={e.id} e={e} onDelete={setDel} />)}</div>}
          </div>
        )}
      </Modal>
      <Confirm open={!!del} onClose={() => setDel(null)} onConfirm={remove} title="Yozuvni o‘chirish"
        text={del ? `${SALARY_KIND[del.kind].label} — ${fmtMoney(del.amount)} o‘chiriladi.` : ''} />
    </>
  );
}

function AdminSalary({ period, setPeriod }) {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [settings, setSettings] = useState(null);
  const [entry, setEntry] = useState(null);
  const [history, setHistory] = useState(null);
  const [carryEdit, setCarryEdit] = useState(null);

  const load = () => api.get(`/salary?period=${period}`).then(setData).catch((e) => toast.error(e.message));
  useEffect(() => { setData(null); load(); }, [period]);
  useLiveRefresh(['salary', 'users'], load);

  const t = data?.totals;
  const unset = useMemo(() => (data?.staff || []).filter((s) => !s.salary).length, [data]);

  return (
    <div className="space-y-5">
      <PageHeader title="Maoshlar" subtitle={data ? `${data.staff.length} ta xodim • ${periodLabel(period)}` : 'Yuklanmoqda…'}>
        <MonthPicker period={period} onChange={setPeriod} />
      </PageHeader>

      {!data ? <Skeleton n={4} h="h-24" /> : (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat icon={Wallet} tone="brand" label="Umumiy fond" value={fmtMoney(t.accrued)} hint={`${data.staff.length} ta xodim`} />
            <Stat icon={CalendarClock} tone="violet" label="O‘tgan oylardan" value={fmtCarry(t.carry)}
              hint="qolgan (+) va ortiqcha olingan (−)" />
            <Stat icon={HandCoins} tone="emerald" label="Berilgan" value={fmtMoney(t.paid)} hint={`avans: ${fmtNum(t.avans)}`} />
            <Stat icon={PiggyBank} tone="amber" label="Jami qolgan" value={fmtMoney(t.remaining)} hint={unset ? `${unset} ta xodimga oylik belgilanmagan` : 'hammasiga oylik belgilangan'} />
          </section>

          {data.staff.length === 0 ? (
            <div className="card"><Empty icon={Users} title="Xodim yo‘q" text="Avval «Xodimlar» bo‘limidan xodim qo‘shing." /></div>
          ) : (
            <div className="space-y-3">
              {data.staff.map((s) => (
                <article key={s.id} className="card p-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <Avatar name={s.full_name} src={s.avatar} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-bold tracking-tight">{s.full_name}</p>
                      <p className="truncate text-[12.5px] text-ink-500 dark:text-ink-400">{s.position || 'Lavozim ko‘rsatilmagan'}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button className="btn-outline !px-3 !py-2 !text-[12.5px]" onClick={() => setSettings(s)}><Settings2 size={15} /> Oylik</button>
                      <button className="btn-primary !px-3 !py-2 !text-[12.5px]" onClick={() => setEntry(s)}><Plus size={15} /> Summa</button>
                      <button className="btn-ghost !px-3 !py-2 !text-[12.5px]" onClick={() => setHistory(s)}><History size={15} /></button>
                    </div>
                  </div>

                  <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                    {[
                      ['Oylik kuni', paydayLabel(period, s.payday)],
                      ['Oylik', s.salary ? fmtMoney(s.salary) : 'Belgilanmagan'],
                      ['Bonus', fmtMoney(s.bonus)],
                      ['Oldindan olingan', fmtMoney(s.avans)],
                    ].map(([l, v]) => (
                      <div key={l} className="rounded-xl bg-ink-50 px-3 py-2 dark:bg-white/[.03]">
                        <p className="truncate text-[11px] text-ink-400">{l}</p>
                        <p className="truncate text-[13.5px] font-bold">{v}</p>
                      </div>
                    ))}
                    {/* Qoldiq — bosilsa tahrirlanadi (admin va buxgalteriya) */}
                    <button onClick={() => setCarryEdit(s)} title="Tahrirlash"
                      className="group rounded-xl bg-ink-50 px-3 py-2 text-left transition hover:bg-ink-100 dark:bg-white/[.03] dark:hover:bg-white/[.06]">
                      <p className="flex items-center gap-1 truncate text-[11px] text-ink-400">
                        {carryLabel(s.carry)}{s.carry_fixed && ' • tuzatilgan'}
                        <Pencil size={11} className="ml-auto shrink-0 opacity-60 group-hover:opacity-100" />
                      </p>
                      <p className={`truncate text-[13.5px] font-bold ${s.carry > 0 ? 'text-violet-600 dark:text-violet-300' : s.carry < 0 ? 'text-rose-600 dark:text-rose-400' : ''}`}>
                        {fmtCarry(s.carry)}
                      </p>
                    </button>
                  </div>

                  <div className="mt-3"><Progress paid={s.paid} accrued={s.due} remaining={s.remaining} /></div>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {settings && <SettingsModal user={settings} onClose={() => setSettings(null)} onSaved={load} />}
      {entry && <EntryModal user={entry} period={period} onClose={() => setEntry(null)} onSaved={load} />}
      {history && <HistoryModal user={history} period={period} onClose={() => setHistory(null)} onChanged={load} />}
      {carryEdit && <CarryModal user={carryEdit} period={period} onClose={() => setCarryEdit(null)} onSaved={load} />}
    </div>
  );
}

export default function Salary() {
  const { canSalary } = useAuth();
  const [period, setPeriod] = useState(thisPeriod);
  return canSalary
    ? <AdminSalary period={period} setPeriod={setPeriod} />
    : <MySalary period={period} setPeriod={setPeriod} />;
}
