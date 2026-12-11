import { useEffect, useState } from 'react';
import { Loader2, CheckCircle2, Check, Plus } from 'lucide-react';
import { api } from '../lib/api.js';
import { DutyEditor, toDuty } from './Duties.jsx';
import { useToast } from './Toast.jsx';
import { Modal, Field, MoneyInput } from './UI.jsx';
import { WarnImpact } from './Discipline.jsx';
import { USER_STATUS, deptIdsOf, todayInput } from '../lib/utils.js';

const blank = {
  full_name: '', username: '', password: '', position: '', phone: '', email: '',
  start_date: '', work_from: '10:00', work_to: '19:00', status: 'faol', role: 'xodim', duties: [],
  department_ids: [],
  salary: 0, payday: 5,
};

export function EmployeeFormModal({ open, onClose, onSaved, employee }) {
  const toast = useToast();
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [departments, setDepartments] = useState([]);

  useEffect(() => { if (open) api.get('/departments').then(setDepartments).catch(() => {}); }, [open]);

  useEffect(() => {
    if (!open) return;
    setForm(employee ? {
      full_name: employee.full_name, username: employee.username, password: '',
      position: employee.position || '', phone: employee.phone || '', email: employee.email || '',
      start_date: employee.start_date ? String(employee.start_date).slice(0, 10) : '',
      work_from: String(employee.work_from || '10:00').slice(0, 5),
      work_to: String(employee.work_to || '19:00').slice(0, 5),
      status: employee.status, role: employee.role,
      department_ids: deptIdsOf(employee),
      salary: Number(employee.salary) || 0, payday: Number(employee.payday) || 5,
      duties: (employee.duties || []).map(toDuty),
    } : blank);
  }, [open, employee]);

  const save = async () => {
    if (!form.full_name.trim()) return toast.error('Ism-familiyani kiriting');
    if (!employee && (!form.username.trim() || form.password.length < 6))
      return toast.error('Login va kamida 6 belgili parol kerak');
    setBusy(true);
    try {
      const body = {
        ...form,
        duties: form.duties.map(toDuty).filter((d) => d.title),
        department_ids: form.department_ids,
        work_from: `${form.work_from}:00`, work_to: `${form.work_to}:00`,
        start_date: form.start_date || null,
      };
      if (employee && !body.password) delete body.password;
      const saved = employee ? await api.put(`/users/${employee.id}`, body) : await api.post('/users', body);
      toast.success(employee ? 'Ma’lumotlar yangilandi' : 'Yangi xodim qo‘shildi');
      onSaved?.(saved); onClose();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={employee ? 'Xodimni tahrirlash' : 'Yangi xodim'}
      subtitle={employee ? employee.full_name : 'Kirish ma’lumotlari va lavozimi'}
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Bekor qilish</button>
        <button className="btn-primary" onClick={save} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Saqlash
        </button>
      </>}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Ism Familiya">
            <input className="field" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="Dilnoza Rahimova" />
          </Field>
          <Field label="Lavozim">
            <input className="field" value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} placeholder="Grafik dizayner" />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Login" hint={employee ? 'Login o‘zgartirilmaydi' : 'Faqat lotin harflari'}>
            <input className="field disabled:opacity-60" disabled={!!employee} value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })} placeholder="dilnoza" />
          </Field>
          <Field label={employee ? 'Yangi parol' : 'Parol'} hint={employee ? 'Bo‘sh qoldirilsa o‘zgarmaydi' : 'Kamida 6 ta belgi'}>
            <input className="field" type="text" value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••" />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Telefon">
            <input className="field" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+998 90 123 45 67" />
          </Field>
          <Field label="Ish boshlagan sana">
            <input type="date" className="field" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Ish boshlanishi">
            <input type="time" className="field" value={form.work_from} onChange={(e) => setForm({ ...form, work_from: e.target.value })} />
          </Field>
          <Field label="Ish tugashi">
            <input type="time" className="field" value={form.work_to} onChange={(e) => setForm({ ...form, work_to: e.target.value })} />
          </Field>
          <Field label="Holati">
            <select className="field" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {Object.entries(USER_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </Field>
        </div>

        <Field label="Bo‘limlari" hint="Bir nechtasini tanlash mumkin — har bir bo‘lim boshlig‘i shu xodimga vazifa bera oladi">
          {departments.length ? (
            <div className="flex flex-wrap gap-2">
              {departments.map((d) => {
                const on = form.department_ids.includes(d.id);
                return (
                  <button type="button" key={d.id} onClick={() => setForm((f) => ({
                    ...f,
                    department_ids: on ? f.department_ids.filter((x) => x !== d.id) : [...f.department_ids, d.id],
                  }))}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[13px] font-semibold transition ${on
                      ? 'border-brand-500 bg-brand-50 text-brand-700 dark:border-brand-400/40 dark:bg-brand-500/15 dark:text-brand-300'
                      : 'border-ink-200 text-ink-600 hover:bg-ink-50 dark:border-white/10 dark:text-ink-300 dark:hover:bg-white/5'}`}>
                    {on ? <Check size={14} /> : <Plus size={14} />} {d.name}
                  </button>
                );
              })}
            </div>
          ) : <p className="text-sm text-ink-400">Hali bo‘lim yaratilmagan.</p>}
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Oylik maoshi" hint="«Maoshlar» bo‘limidan ham o‘zgartirsa bo‘ladi">
            <MoneyInput value={form.salary} onChange={(v) => setForm((f) => ({ ...f, salary: v }))} />
          </Field>
          <Field label="Oylik kuni" hint="Keyingi oyning shu kunida to‘lanadi">
            <input type="number" min="1" max="31" className="field" value={form.payday}
              onChange={(e) => setForm({ ...form, payday: Math.min(31, Math.max(1, Number(e.target.value) || 1)) })} />
          </Field>
        </div>

        <Field label="Roli" hint="Admin barcha vazifalarni ko‘radi va boshqaradi">
          <div className="grid grid-cols-2 gap-2">
            {[['xodim', 'Xodim'], ['admin', 'Administrator']].map(([k, l]) => (
              <button key={k} type="button" onClick={() => setForm({ ...form, role: k })}
                className={`rounded-xl border px-3 py-2.5 text-[13px] font-semibold transition
                  ${form.role === k ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
                    : 'border-ink-200 text-ink-500 hover:bg-ink-50 dark:border-white/10 dark:hover:bg-white/5'}`}>{l}</button>
            ))}
          </div>
        </Field>

        <Field label="Majburiyatlari" hint="Har biri nomi va to‘liq tavsifi bilan.">
          <DutyEditor value={form.duties} onChange={(duties) => setForm((f) => ({ ...f, duties }))} />
        </Field>
      </div>
    </Modal>
  );
}

// Rasmiy ogohlantirish sabablari — kompaniya ichki tartibi bo'yicha.
// Ro'yxatda yo'q holat uchun formada «Boshqa sabab…» tanlanadi.
const REASONS = [
  'Ishga sababsiz kechikish',
  'Deadline’ni oldindan ogohlantirmasdan o‘tkazib yuborish',
  'Kelishilgan syomka/meeting vaqtida yo‘q bo‘lish yoki uxlab qolish',
  'O‘z vazifasi sabab boshqa xodimning ishini to‘xtatib qo‘yish',
];

/**
 * Ogohlantirish berish — faqat admin. Bu shunchaki qayd emas: bir oyda chegaradan
 * ortiq ogohlantirish olgan xodim tizim tomonidan ISHDAN BO'SHATILADI
 * (`server/src/lib/discipline.js`). Shu sababli forma saqlashdan oldin
 * xodimning shu oydagi holatini va bu ogohlantirish nima bilan tugashini ko'rsatadi.
 */
export function WarningFormModal({ open, onClose, onSaved, user, users = [] }) {
  const toast = useToast();
  const [form, setForm] = useState({ user_id: '', reason: REASONS[0], note: '', warn_date: '' });
  const [busy, setBusy] = useState(false);
  const [custom, setCustom] = useState(false);
  const [stats, setStats] = useState(null);

  useEffect(() => {
    if (!open) return;
    setCustom(false);
    setForm({ user_id: user?.id || '', reason: REASONS[0], note: '', warn_date: todayInput() });
  }, [open, user]);

  // Tanlangan xodim yoki sana o'zgarsa — o'sha oyning hisobini qaytadan olamiz
  useEffect(() => {
    if (!open || !form.user_id) { setStats(null); return; }
    let alive = true;
    api.get(`/warnings/stats/${form.user_id}?period=${String(form.warn_date || '').slice(0, 7)}`)
      .then((s) => { if (alive) setStats(s); })
      .catch(() => { if (alive) setStats(null); });
    return () => { alive = false; };
  }, [open, form.user_id, form.warn_date]);

  const save = async () => {
    if (!form.user_id) return toast.error('Xodimni tanlang');
    if (!form.reason.trim()) return toast.error('Sababni yozing');
    setBusy(true);
    try {
      const saved = await api.post('/warnings', form);
      if (saved?.discipline?.dismissed) {
        toast.error(`${saved.full_name} chegaradan oshdi — jamoadan chiqarildi va hisobi bloklandi`);
      } else {
        toast.success('Ogohlantirish berildi');
      }
      onSaved?.(saved); onClose();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title="Ogohlantirish berish" size="sm"
      subtitle={user ? user.full_name : 'Xodimga rasmiy ogohlantirish'}
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Bekor qilish</button>
        <button className="btn bg-rose-600 text-white hover:bg-rose-700" onClick={save} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
          {stats && stats.count >= stats.limit ? 'Berish va jamoadan chiqarish' : 'Berish'}
        </button>
      </>}>
      <div className="space-y-4">
        {!user && (
          <Field label="Xodim">
            <select className="field" value={form.user_id} onChange={(e) => setForm({ ...form, user_id: e.target.value })}>
              <option value="">— tanlang —</option>
              {users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}
            </select>
          </Field>
        )}
        <WarnImpact stats={stats} />

        <Field label="Sabab">
          {custom ? (
            <input className="field" autoFocus value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Sababni yozing" />
          ) : (
            <select className="field" value={form.reason}
              onChange={(e) => { if (e.target.value === '__custom') { setCustom(true); setForm({ ...form, reason: '' }); } else setForm({ ...form, reason: e.target.value }); }}>
              {REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
              <option value="__custom">Boshqa sabab…</option>
            </select>
          )}
        </Field>
        <Field label="Sana">
          <input type="date" className="field" value={form.warn_date} onChange={(e) => setForm({ ...form, warn_date: e.target.value })} />
        </Field>
        <Field label="Izoh" hint="Xodim buni ogohlantirish oynasida to‘liq o‘qiydi">
          <textarea rows={3} className="field resize-none" value={form.note}
            onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="2 marta eslatilganiga qaramay topshirilmadi." />
        </Field>
      </div>
    </Modal>
  );
}
