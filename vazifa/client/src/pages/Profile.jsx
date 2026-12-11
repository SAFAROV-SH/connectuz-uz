import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera, Loader2, Save, KeyRound, LogOut, Moon, Sun, ShieldCheck, UserRound,
  Phone, Mail, CalendarDays, Clock, ListChecks, CheckCircle2, AlertTriangle,
  Briefcase, Wallet, Users, Settings2, ArrowRight, ClipboardList, Building2, Crown, BellRing,
} from 'lucide-react';
import { api, getToken, BASE } from '../lib/api.js';
import { useAuth, useTheme } from '../lib/auth.jsx';
import { useLiveRefresh } from '../lib/live.jsx';
import { useToast } from '../components/Toast.jsx';
import { PageHeader, Avatar, Field, Collapse } from '../components/UI.jsx';
import { DutyList } from '../components/Duties.jsx';
import TeamDirectory from '../components/Team.jsx';
import { PushSettings } from '../components/Notifications.jsx';
import {
  USER_STATUS, fmtShort, fmtTime, fmtMoney, periodLabel, paydayLabel, thisPeriod,
  deptsOf, ledIdsOf, carryLabel, fmtCarry,
} from '../lib/utils.js';

export default function Profile() {
  const { user, setUser, refresh, isAdmin, logout } = useAuth();
  const [theme, toggleTheme] = useTheme();
  const toast = useToast();
  const nav = useNavigate();
  const [form, setForm] = useState({ full_name: '', phone: '', email: '' });
  const [pw, setPw] = useState({ current: '', next: '', repeat: '' });
  const [busy, setBusy] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [stats, setStats] = useState(null);
  const [salary, setSalary] = useState(null);
  const period = thisPeriod();

  useEffect(() => {
    if (user) setForm({ full_name: user.full_name, phone: user.phone || '', email: user.email || '' });
  }, [user]);

  const loadStats = () => api.get('/dashboard').then((d) => setStats(d.mine)).catch(() => {});
  const loadSalary = () => api.get(`/salary?period=${period}`).then((d) => setSalary(d.summary)).catch(() => {});

  useEffect(() => { loadStats(); if (!isAdmin) loadSalary(); }, [isAdmin]);
  useLiveRefresh(['tasks'], loadStats);
  useLiveRefresh(['salary'], loadSalary, !isAdmin);

  if (!user) return null;
  const st = USER_STATUS[user.status] || USER_STATUS.faol;

  const save = async () => {
    setBusy(true);
    try { const u = await api.put(`/users/${user.id}`, form); setUser(u); toast.success('Ma’lumotlar saqlandi'); }
    catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  const changePw = async () => {
    if (pw.next.length < 6) return toast.error('Yangi parol kamida 6 ta belgi bo‘lsin');
    if (pw.next !== pw.repeat) return toast.error('Parollar mos kelmadi');
    setPwBusy(true);
    try { await api.post('/auth/password', { current: pw.current, next: pw.next }); setPw({ current: '', next: '', repeat: '' }); toast.success('Parol yangilandi'); }
    catch (e) { toast.error(e.message); } finally { setPwBusy(false); }
  };

  const uploadAvatar = async (file) => {
    if (!file) return;
    const fd = new FormData(); fd.append('avatar', file);
    setUploading(true);
    try {
      const res = await fetch(`${BASE}/api/users/${user.id}/avatar`, { method: 'POST', headers: { Authorization: `Bearer ${getToken()}` }, body: fd });
      const out = await res.json();
      if (!res.ok) throw new Error(out?.error || 'Yuklanmadi');
      setUser((u) => ({ ...u, avatar: out.avatar })); toast.success('Rasm yangilandi'); refresh();
    } catch (e) { toast.error(e.message); } finally { setUploading(false); }
  };

  const info = [
    [CalendarDays, 'Ish boshlagan sana', fmtShort(user.start_date)],
    [Clock, 'Ish vaqti', `${fmtTime(user.work_from)} – ${fmtTime(user.work_to)}`],
    [Phone, 'Telefon', user.phone || '—'],
    [Mail, 'Email', user.email || '—'],
  ];

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Profil" subtitle="Bo‘limni ochish uchun ustiga bosing" />

      {/* Shaxs kartasi — doim ko'rinadi */}
      <section className="card mb-3 p-5">
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative">
            <Avatar name={user.full_name} src={user.avatar} size="xl" className="ring-4 ring-ink-100 dark:ring-white/10" />
            <label className="absolute -bottom-1 -right-1 grid h-8 w-8 cursor-pointer place-items-center rounded-full bg-brand-600 text-white shadow-lg transition hover:bg-brand-700">
              {uploading ? <Loader2 size={15} className="animate-spin" /> : <Camera size={15} />}
              <input type="file" accept="image/*" hidden onChange={(e) => uploadAvatar(e.target.files[0])} />
            </label>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[20px] font-extrabold tracking-tight">{user.full_name}</h2>
              <span className={`chip ${st.chip}`}>{st.label}</span>
            </div>
            <p className="text-[13.5px] font-medium text-ink-500 dark:text-ink-400">
              <Briefcase size={12} className="mr-1 inline" />{isAdmin ? 'Administrator' : user.position || 'Xodim'}
            </p>
            <p className="mt-0.5 text-[12px] text-ink-400">Login: {user.username}</p>

            {/* Bo'limlarim — rahbarlik qiladigani toj bilan ajratiladi, shuning uchun
                boshliq qaysi bo'limga mas'ul ekanini o'z profilida ham ko'rib turadi. */}
            {deptsOf(user).length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {deptsOf(user).map((d) => {
                  const leads = ledIdsOf(user).includes(Number(d.id));
                  return (
                    <span key={d.id}
                      className={`chip ${leads
                        ? 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300'
                        : 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'}`}>
                      {leads ? <Crown size={11} /> : <Building2 size={11} />}
                      {d.name}{leads ? ' boshlig‘i' : ''}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="space-y-3">
        {/* 1. Shaxsiy ma'lumotlar */}
        <Collapse id="prof-info" icon={UserRound} title="Shaxsiy ma’lumotlar" subtitle="Ism, telefon va email" defaultOpen>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Ism Familiya">
              <input className="field" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
            </Field>
            <Field label="Telefon">
              <input className="field" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+998 90 123 45 67" />
            </Field>
            <Field label="Email" className="sm:col-span-2">
              <input className="field" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="ism@connectmobile.uz" />
            </Field>
          </div>
          <div className="mt-4 flex justify-end">
            <button className="btn-primary" onClick={save} disabled={busy}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Saqlash
            </button>
          </div>
        </Collapse>

        {/* 2. Ish ma'lumotlari */}
        <Collapse id="prof-work" icon={Briefcase} tone="ink" title="Ish ma’lumotlarim" subtitle="Ish vaqti va asosiy vazifalarim">
          <div className="grid gap-2.5 sm:grid-cols-2">
            {info.map(([Icon, l, v]) => (
              <div key={l} className="flex items-center gap-3 rounded-2xl bg-ink-50 p-3 dark:bg-white/[.03]">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-brand-600 shadow-sm dark:bg-white/10 dark:text-brand-300"><Icon size={16} /></div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">{l}</p>
                  <p className="truncate text-[13.5px] font-bold">{v}</p>
                </div>
              </div>
            ))}
          </div>
          {user.duties?.length > 0 && (
            <>
              <p className="mb-2 mt-4 text-[13px] font-bold">Majburiyatlarim</p>
              <DutyList items={user.duties} />
            </>
          )}
        </Collapse>

        {/* 3. Maoshim — faqat xodimda */}
        {!isAdmin && (
          <Collapse id="prof-salary" icon={Wallet} tone="emerald" title="Maoshim" subtitle={`${periodLabel(period, true)} oyligi`}
            badge={salary ? <span className="chip mr-1 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">{fmtMoney(salary.remaining)}</span> : null}>
            {!salary ? <p className="text-[13px] text-ink-400">Yuklanmoqda…</p> : (
              <>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {[
                    ['Oylik kuni', paydayLabel(period, salary.payday)],
                    ['Oylik', fmtMoney(salary.salary)],
                    ['Bonus', fmtMoney(salary.bonus)],
                    ['Oldindan olingan', fmtMoney(salary.avans)],
                    ...(salary.carry ? [[carryLabel(salary.carry), fmtCarry(salary.carry)]] : []),
                  ].map(([l, v]) => (
                    <div key={l} className="flex items-center justify-between rounded-xl bg-ink-50 px-3.5 py-2.5 dark:bg-white/[.03]">
                      <span className="text-[12.5px] text-ink-500 dark:text-ink-400">{l}</span>
                      <span className="text-[13.5px] font-bold">{v}</span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between rounded-xl bg-emerald-50 px-3.5 py-2.5 dark:bg-emerald-500/10 sm:col-span-2">
                    <span className="text-[12.5px] font-medium text-emerald-800 dark:text-emerald-300">{salary.carry ? 'Jami qolgan (o‘tgan oylar bilan)' : 'Qolgan oylik'}</span>
                    <span className="text-[14px] font-extrabold text-emerald-700 dark:text-emerald-300">{fmtMoney(salary.remaining)}</span>
                  </div>
                </div>
                <button className="btn-outline mt-3.5 w-full" onClick={() => nav('/maosh')}>
                  To‘liq ma’lumot <ArrowRight size={15} />
                </button>
              </>
            )}
          </Collapse>
        )}

        {/* 4. Statistika */}
        <Collapse id="prof-stats" icon={ClipboardList} tone="amber" title="Vazifalar statistikam" subtitle="Aktiv, bajarilgan va kechikkanlar">
          {!stats ? <p className="text-[13px] text-ink-400">Yuklanmoqda…</p> : (
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                [ListChecks, 'Aktiv vazifalar', stats.active, 'text-brand-600 dark:text-brand-400'],
                [CheckCircle2, 'Bajarilgan', stats.done_total, 'text-emerald-600 dark:text-emerald-400'],
                [AlertTriangle, 'Kechikkan', stats.overdue, 'text-rose-600 dark:text-rose-400'],
              ].map(([Icon, l, v, c]) => (
                <div key={l} className="flex items-center gap-3 rounded-xl bg-ink-50 p-3 dark:bg-white/[.03]">
                  <Icon size={17} className={c} />
                  <span className="flex-1 text-[13px] font-medium text-ink-600 dark:text-ink-300">{l}</span>
                  <span className="text-[16px] font-extrabold">{v}</span>
                </div>
              ))}
            </div>
          )}
        </Collapse>

        {/* 5. Jamoa — xodimlar ro'yxati profil ichida */}
        {!isAdmin && (
          <Collapse id="prof-team" icon={Users} tone="brand" title="Jamoa" subtitle="Hamkasblar va ularning ish vaqti">
            <TeamDirectory embedded />
          </Collapse>
        )}

        {/* 6. Parol */}
        <Collapse id="prof-pw" icon={KeyRound} tone="rose" title="Parolni o‘zgartirish" subtitle="Xavfsizlik uchun vaqti-vaqti bilan yangilang">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Joriy parol"><input type="password" className="field" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
            <Field label="Yangi parol"><input type="password" className="field" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
            <Field label="Takrorlang"><input type="password" className="field" value={pw.repeat} onChange={(e) => setPw({ ...pw, repeat: e.target.value })} /></Field>
          </div>
          <div className="mt-4 flex justify-end">
            <button className="btn-outline" onClick={changePw} disabled={pwBusy}>
              {pwBusy ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />} Parolni yangilash
            </button>
          </div>
        </Collapse>

        {/* 7. Bildirishnomalar */}
        <Collapse id="prof-push" icon={BellRing} tone="amber" title="Bildirishnomalar"
          subtitle="Yangi vazifa va izohlar haqida xabar">
          <PushSettings />
        </Collapse>

        {/* 8. Sozlamalar */}
        <Collapse id="prof-settings" icon={Settings2} tone="ink" title="Sozlamalar" subtitle="Mavzu va tizimdan chiqish">
          <button onClick={toggleTheme} className="btn-outline mb-2 w-full justify-start">
            {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />} {theme === 'dark' ? 'Yorug‘ mavzu' : 'Qorong‘i mavzu'}
          </button>
          <button onClick={() => { logout(); nav('/login'); }} className="btn-danger w-full justify-start">
            <LogOut size={16} /> Tizimdan chiqish
          </button>
        </Collapse>
      </div>
    </div>
  );
}
