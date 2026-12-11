import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2, Plus, Pencil, Trash2, Users, Crown, Loader2, CheckCircle2,
  ClipboardList, AlertTriangle, Search, UserPlus, Receipt, Truck, Tablet,
  KeyRound, RefreshCw, Copy, Check, Eye, EyeOff, ExternalLink, ShieldOff,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useLiveRefresh } from '../lib/live.jsx';
import { useToast } from '../components/Toast.jsx';
import { PageHeader, Empty, Skeleton, Modal, Confirm, Field, Avatar } from '../components/UI.jsx';
import { USER_STATUS, deptsOf, deptIdsOf } from '../lib/utils.js';

/**
 * Bo'lim yaratish/tahrirlash — nomi, tavsifi, mas'ul xodimi va ikkita belgi:
 * «Chiqimlarni ko'radi» (moliya bo'limi — odatda Buxgalteriya) hamda
 * «Kuryer hisobi» (a'zolarida balans bo'ladi).
 */
function FormModal({ open, onClose, onSaved, item, staff }) {
  const toast = useToast();
  const [form, setForm] = useState({ name: '', description: '', director_id: '', finance: false, courier: false, ipad: false });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(item
      ? {
        name: item.name, description: item.description || '',
        director_id: item.director_id || '', finance: !!+item.finance, courier: !!+item.courier, ipad: !!+item.ipad,
      }
      : { name: '', description: '', director_id: '', finance: false, courier: false, ipad: false });
  }, [open, item]);

  const save = async () => {
    if (!form.name.trim()) return toast.error('Bo‘lim nomini kiriting');
    setBusy(true);
    try {
      const body = {
        ...form, director_id: form.director_id || null,
        finance: form.finance ? 1 : 0, courier: form.courier ? 1 : 0, ipad: form.ipad ? 1 : 0,
      };
      const saved = item ? await api.put(`/departments/${item.id}`, body) : await api.post('/departments', body);
      toast.success(item ? 'Bo‘lim yangilandi' : 'Bo‘lim ochildi');
      onSaved(saved); onClose();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={item ? 'Bo‘limni tahrirlash' : 'Yangi bo‘lim'}
      subtitle={item ? item.name : 'Masalan: Marketing bo‘limi'}
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Bekor qilish</button>
        <button className="btn-primary" onClick={save} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Saqlash
        </button>
      </>}>
      <div className="space-y-4">
        <Field label="Bo‘lim nomi">
          <input className="field" placeholder="Marketing bo‘limi" value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <Field label="Tavsifi" hint="Bo‘lim nima bilan shug‘ullanadi — ixtiyoriy">
          <input className="field" placeholder="Reklama, kontent-reja va sotuv yo‘nalishi"
            value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </Field>
        <Field label="Mas’ul (bo‘lim boshlig‘i)"
          hint="Boshliq o‘z bo‘limi xodimlariga vazifa, ogohlantirish va e’lon bera oladi. Maosh va shaxsiy ma’lumotlarga tegmaydi.">
          <select className="field" value={form.director_id}
            onChange={(e) => setForm({ ...form, director_id: e.target.value })}>
            <option value="">— mas’ul tayinlanmagan —</option>
            {staff.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name}{u.role === 'admin' ? ' (Administrator)' : u.position ? ` — ${u.position}` : ''}
              </option>
            ))}
          </select>
        </Field>
        {form.director_id && (
          <p className="rounded-xl bg-violet-50 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-violet-700 dark:bg-violet-500/10 dark:text-violet-300">
            Tayinlangan xodim avtomatik shu bo‘lim a’zosi bo‘ladi va boshliq huquqini darhol oladi.
          </p>
        )}

        {/* Moliya bo'limi — a'zolari Chiqimlar bo'limini ko'radi va yuritadi.
            Belgi bo'lim NOMIGA bog'lanmagan, shuning uchun bo'lim qayta
            nomlansa ham huquq joyida qoladi. */}
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-ink-200 p-3.5 transition hover:bg-ink-50 dark:border-white/10 dark:hover:bg-white/[.03]">
          <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
            checked={form.finance} onChange={(e) => setForm({ ...form, finance: e.target.checked })} />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-[13.5px] font-bold">
              <Receipt size={14} className="text-emerald-600 dark:text-emerald-400" />
              Buxgalteriya (moliya)
            </span>
            <span className="mt-0.5 block text-[12px] leading-relaxed text-ink-500 dark:text-ink-400">
              Bu bo‘limning <b>barcha a’zolari</b> «Chiqimlar», «Maoshlar» va «Kuryer balansi»
              bo‘limlarini to‘liq yuritadi. Xodimlar va bo‘limlarni boshqarish
              baribir faqat adminda qoladi.
            </span>
          </span>
        </label>

        {form.finance && (
          <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            Chiqimlar sahifasida oyning <b>umumiy ish haqi summasi</b> ham ko‘rinadi
            (u eng katta chiqim). Xodimlarning alohida oyliklari esa u yerda yo‘q.
          </p>
        )}

        {/* Kuryer bo'limi — a'zolarida balans (hamyon) bo'ladi. Belgi bo'lim
            NOMIGA emas, alohida ustunga bog'langan (moliya belgisi bilan bir xil
            yo'l), shuning uchun bo'limni qayta nomlash hisobni uzib qo'ymaydi. */}
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-ink-200 p-3.5 transition hover:bg-ink-50 dark:border-white/10 dark:hover:bg-white/[.03]">
          <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
            checked={form.courier} onChange={(e) => setForm({ ...form, courier: e.target.checked })} />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-[13.5px] font-bold">
              <Truck size={14} className="text-brand-600 dark:text-brand-400" />
              Kuryer hisobi
            </span>
            <span className="mt-0.5 block text-[12px] leading-relaxed text-ink-500 dark:text-ink-400">
              Bu bo‘limning <b>barcha a’zolarida</b> balans (karta va naqd pul) ochiladi:
              buxgalteriya ularga pul beradi, ular esa hamkorlarga qancha
              ishlatganini o‘zi yozib boradi.
            </span>
          </span>
        </label>

        {form.courier && (
          <p className="rounded-xl bg-brand-50 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-brand-800 dark:bg-brand-500/10 dark:text-brand-300">
            A’zolar menyusida <b>«Kuryer balansi»</b> paydo bo‘ladi va ular faqat
            <b> o‘z</b> hisobini ko‘radi. Balansni buxgalteriya beradi va qaytarib oladi.
            Bo‘limdan chiqarilgan xodimning tarixi yo‘qolmaydi.
          </p>
        )}

        {/* iPad do'koni — a'zolari iPad savdosi, kassa va do'kon xarajatlarini
            yuritadi (`canIpad`, server/src/lib/perm.js). Buxgalteriya ham ko'radi. */}
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-ink-200 p-3.5 transition hover:bg-ink-50 dark:border-white/10 dark:hover:bg-white/[.03]">
          <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
            checked={form.ipad} onChange={(e) => setForm({ ...form, ipad: e.target.checked })} />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-[13.5px] font-bold">
              <Tablet size={14} className="text-violet-600 dark:text-violet-400" />
              iPad do‘koni
            </span>
            <span className="mt-0.5 block text-[12px] leading-relaxed text-ink-500 dark:text-ink-400">
              Bu bo‘limning <b>barcha a’zolari</b> «iPad» bo‘limida savdo, kassa va do‘kon
              xarajatlarini kiritadi. O‘zi kiritgan yozuvni o‘zi tahrirlaydi, qolganini
              buxgalteriya to‘g‘irlaydi.
            </span>
          </span>
        </label>
      </div>
    </Modal>
  );
}

/** Bo'lim a'zolarini belgilash — bitta ro'yxatdan tanlab */
function MembersModal({ department, staff, onClose, onSaved }) {
  const toast = useToast();
  const [picked, setPicked] = useState(() => new Set());
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setPicked(new Set(staff.filter((u) => deptIdsOf(u).includes(department.id)).map((u) => u.id)));
  }, [department.id, staff]);

  const toggle = (id) => setPicked((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return staff.filter((u) => !needle || `${u.full_name} ${u.position || ''}`.toLowerCase().includes(needle));
  }, [staff, q]);

  const save = async () => {
    setBusy(true);
    try {
      await api.put(`/departments/${department.id}/members`, { members: [...picked] });
      toast.success('A’zolar yangilandi');
      onSaved(); onClose();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={onClose} title="Bo‘lim a’zolari" subtitle={department.name} size="md"
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Bekor qilish</button>
        <button className="btn-primary" onClick={save} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Saqlash ({picked.size})
        </button>
      </>}>
      <div className="relative mb-3">
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
        <input className="field pl-10" placeholder="Xodim qidirish…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        {list.map((u) => {
          const on = picked.has(u.id);
          // Boshqa bo'limlardagi a'zoligi — bu yerda tanlash ularga tegmaydi
          const other = deptsOf(u).filter((d) => d.id !== department.id).map((d) => d.name).join(', ');
          return (
            <button key={u.id} onClick={() => toggle(u.id)}
              className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition
                ${on ? 'border-brand-400 bg-brand-50/70 dark:bg-brand-500/10' : 'border-ink-200 hover:bg-ink-50 dark:border-white/10 dark:hover:bg-white/5'}`}>
              <Avatar name={u.full_name} src={u.avatar} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate text-[13.5px] font-bold">
                  {u.full_name}
                  {u.role === 'admin' && (
                    <span className="chip bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">Admin</span>
                  )}
                </p>
                <p className="truncate text-[11.5px] text-ink-400">
                  {u.position || 'Xodim'}
                  {other && <span className="text-violet-500 dark:text-violet-400"> • yana: {other}</span>}
                </p>
              </div>
              {u.id === department.director_id && <Crown size={15} className="shrink-0 text-violet-500" />}
              <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border transition
                ${on ? 'border-brand-500 bg-brand-600 text-white' : 'border-ink-300 dark:border-white/20'}`}>
                {on && <CheckCircle2 size={13} />}
              </span>
            </button>
          );
        })}
        {list.length === 0 && <p className="py-6 text-center text-[13px] text-ink-400">Xodim topilmadi</p>}
      </div>
      <p className="mt-3 rounded-xl bg-ink-50 px-3.5 py-2.5 text-[12px] leading-relaxed text-ink-500 dark:bg-white/[.03] dark:text-ink-400">
        Belgisi olib tashlangan xodim bo‘limsiz qoladi — o‘chirilmaydi. Boshliq ro‘yxatdan chiqarilsa,
        bo‘lim mas’ulsiz qoladi. <b>Adminni ham a’zo qilsa bo‘ladi</b> — u ro‘yxatda turadi va bo‘lim
        e’lonlarini oladi, lekin boshliqqa bo‘ysunmaydi.
      </p>
    </Modal>
  );
}

/* ══ /search paneliga kirish ═══════════════════════════════════════
   Bo'limga UMUMIY login/parol beriladi. U ochilgach ikki yo'l ishlaydi:
     · shu umumiy hisob bilan kirish;
     · bo'lim A'ZOLARINING o'z vazifa hisobi bilan kirish.
   Ya'ni ruxsat ODAMGA emas, BO'LIMGA bog'langan — xodim bo'limdan
   chiqarilsa, paneldagi ruxsati ham darhol yopiladi.
   ══════════════════════════════════════════════════════════════════ */

/* Parol og'zaki aytiladi va qo'lda teriladi, shuning uchun chalkash
   belgilar (0/O, 1/l/I) alifboga kiritilmagan. */
const PASS_ABC = 'abcdefghjkmnpqrstuvwxyz23456789';
const genPassword = () => Array.from({ length: 3 }, () =>
  Array.from(crypto.getRandomValues(new Uint8Array(4)))
    .map((b) => PASS_ABC[b % PASS_ABC.length]).join('')).join('-');

/** Bo'lim nomidan taxminiy login: «Product Management» -> «product-management» */
const slugify = (name) => String(name || '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'bolim';

function CopyButton({ value }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" title="Nusxalash"
      onClick={async () => {
        try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1600); }
        catch { /* clipboard yopiq — foydalanuvchi qo'lda belgilab oladi */ }
      }}
      className="shrink-0 rounded-lg p-1.5 text-ink-400 transition hover:bg-ink-100 hover:text-brand-600 dark:hover:bg-white/10">
      {done ? <Check size={15} className="text-emerald-500" /> : <Copy size={15} />}
    </button>
  );
}

/**
 * Portal orqali kiriladigan panellar.
 *
 * Ruxsat PANELGA bog'langan: bo'limga faqat kerakli panel beriladi. Avval
 * u umumiy edi va bitta ruxsat hamma panelni ochardi — ya'ni sotuv
 * operatoriga tannarx ko'rsatadigan narx paneli ham ochilib qolardi.
 */
const PANELS = [
  {
    key: 'search',
    name: 'Narx paneli',
    path: '/search',
    hint: 'Narx qidiruvi, do‘kon analitikasi, sharhlar, kalit so‘zlar. Tannarx va ustama ko‘rinadi.',
  },
  {
    key: 'operator',
    name: 'Operator CRM',
    path: '/operator',
    hint: 'Qo‘ng‘iroq taxtasi: yangi buyurtmalarni telefon orqali tasdiqlash yoki bekor qilish.',
  },
];

function SearchAccessModal({ department, onClose, onSaved }) {
  const toast = useToast();
  const has = !!department.search_access;
  const [login, setLogin] = useState(department.search_login || slugify(department.name));
  // Ruxsat bor bo'lsa hozirgi tanlov, yangi bo'lsa hech nima tanlanmagan —
  // admin panelni ATAYLAB tanlasin, sukut bo'yicha ochilib ketmasin.
  const [portals, setPortals] = useState(() => department.portals || []);
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(true);
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  // Saqlangandan KEYIN parol shu yerda bir marta ko'rsatiladi. Bazada
  // faqat hash turadi, ya'ni uni keyin qayta ko'rsatib bo'lmaydi —
  // shuning uchun nusxalab olish uchun ochiq qoldiriladi.
  const [saved, setSaved] = useState(null);

  const save = async () => {
    if (!login.trim()) return toast.error('Loginni kiriting');
    if (!portals.length) return toast.error('Kamida bitta panel tanlang');
    if (!has && !password) return toast.error('Parolni kiriting yoki «Yangi parol» tugmasini bosing');
    setBusy(true);
    try {
      await api.put(`/departments/${department.id}/search-access`,
        { login: login.trim().toLowerCase(), password, portals });
      setSaved(password ? { login: login.trim().toLowerCase(), password, portals } : null);
      toast.success(has ? 'Kirish ma’lumotlari yangilandi' : 'Kirish ochildi');
      onSaved();
      if (!password) onClose();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  const revoke = async () => {
    setBusy(true);
    try {
      await api.put(`/departments/${department.id}/search-access`, { login: '' });
      toast.success('Kirish yopildi');
      onSaved(); onClose();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  /* Saqlangandan keyingi ekran: yangi parol bir marta ko'rsatiladi */
  if (saved) {
    return (
      <Modal open onClose={onClose} title="Kirish ma’lumotlari tayyor" subtitle={department.name}
        footer={<button className="btn-primary" onClick={onClose}><Check size={16} /> Yopish</button>}>
        <div className="space-y-3">
          <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
            <b>Parol faqat hozir ko‘rinadi.</b> Bazada uning himoyalangan izi saqlanadi,
            shuning uchun keyin qayta ko‘rsatib bo‘lmaydi — hozir nusxalab, bo‘lim
            a’zolariga yetkazing. Unutilsa, shu oynadan yangisini yaratasiz.
          </p>
          {[['Login', saved.login], ['Parol', saved.password]].map(([k, v]) => (
            <div key={k} className="flex items-center gap-2 rounded-xl border border-ink-200 p-3 dark:border-white/10">
              <div className="min-w-0 flex-1">
                <p className="text-[10.5px] font-semibold uppercase tracking-wide text-ink-400">{k}</p>
                <p className="truncate font-mono text-[15px] font-bold">{v}</p>
              </div>
              <CopyButton value={v} />
            </div>
          ))}
          {/* Faqat ruxsat berilgan panellar ko'rsatiladi — admin
              a'zolarga qaysi manzilni berishini adashtirmasin. */}
          {PANELS.filter((p) => (saved.portals || []).includes(p.key)).map((p) => (
            <a key={p.key} href={`${p.path}/`} target="_blank" rel="noreferrer"
              className="btn-ghost w-full !text-[12.5px]">
              <ExternalLink size={15} /> {p.name}ni ochish — {p.path}
            </a>
          ))}
        </div>
      </Modal>
    );
  }

  return (
    <Modal open onClose={onClose} size="md"
      title={has ? 'Panel kirishini o‘zgartirish' : 'Panelga kirishni ochish'}
      subtitle={department.name}
      footer={<>
        {has && (
          <button className="btn-ghost !text-rose-600 dark:!text-rose-400 mr-auto"
            onClick={() => setClosing(true)} disabled={busy}>
            <ShieldOff size={16} /> Kirishni yopish
          </button>
        )}
        <button className="btn-ghost" onClick={onClose}>Bekor qilish</button>
        <button className="btn-primary" onClick={save} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} Saqlash
        </button>
      </>}>
      <div className="space-y-4">
        <p className="rounded-xl bg-violet-50 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-violet-700 dark:bg-violet-500/10 dark:text-violet-300">
          Kirishning <b>ikki yo‘li</b> bo‘ladi — quyidagi <b>umumiy login/parol</b> bilan,
          hamda bo‘lim <b>a’zolarining o‘z vazifa hisobi</b> bilan. A’zolikni bekor
          qilsangiz, o‘sha xodimning paneldagi ruxsati ham darhol yopiladi.
        </p>

        <Field label="Qaysi panellarga"
          hint="Faqat kerakligini belgilang. Har panel o‘z ma’lumotini ko‘rsatadi — ortiqcha ruxsat bermang.">
          <div className="space-y-2">
            {PANELS.map((p) => {
              const on = portals.includes(p.key);
              return (
                <label key={p.key}
                  className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition
                    ${on ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/10' : 'border-ink-200 dark:border-white/10'}`}>
                  <input type="checkbox" checked={on} className="mt-0.5 accent-violet-600"
                    onChange={() => setPortals((v) => (on ? v.filter((k) => k !== p.key) : [...v, p.key]))} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-semibold">
                      {p.name} <code className="text-[11px] font-normal text-ink-400">{p.path}</code>
                    </span>
                    <span className="block text-[11.5px] leading-snug text-ink-500 dark:text-ink-400">{p.hint}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </Field>

        <Field label="Umumiy login"
          hint="Kichik lotin harflari, raqam, nuqta yoki chiziqcha. Xodim loginlari bilan bir xil bo‘lmasligi kerak.">
          <input className="field font-mono" value={login} autoCapitalize="none" spellCheck="false"
            onChange={(e) => setLogin(e.target.value)} placeholder="product" />
        </Field>

        <Field label={has ? 'Yangi parol' : 'Parol'}
          hint={has
            ? 'Bo‘sh qoldirsangiz parol o‘zgarmaydi — faqat login almashadi.'
            : 'Kamida 8 ta belgi. Tayyor parol yaratish uchun o‘ng tugmani bosing.'}>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input className="field pr-10 font-mono" type={show ? 'text' : 'password'}
                value={password} onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password" placeholder={has ? '— o‘zgarmaydi —' : '••••••••'} />
              <button type="button" onClick={() => setShow((v) => !v)} tabIndex={-1}
                aria-label={show ? 'Yashirish' : 'Ko‘rsatish'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-ink-400 hover:text-ink-600">
                {show ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            <button type="button" className="btn-ghost shrink-0 !px-3" title="Yangi parol yaratish"
              onClick={() => { setPassword(genPassword()); setShow(true); }}>
              <RefreshCw size={15} /> Yangi parol
            </button>
          </div>
        </Field>
      </div>

      <Confirm open={closing} onClose={() => setClosing(false)} onConfirm={revoke} loading={busy}
        title="Panel kirishini yopish"
        text={`«${department.name}» uchun barcha panellar yopiladi: umumiy login ham, a’zolarning shaxsiy hisobi ham ishlamay qoladi. Bo‘lim va a’zolar o‘chmaydi.`} />
    </Modal>
  );
}

function DepartmentCard({ d, onEdit, onMembers, onDelete, onOpen, onAccess }) {
  return (
    <article className="card group p-4 transition hover:shadow-lift sm:p-5">
      <div className="flex items-start gap-3">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">
          <Building2 size={20} />
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[16px] font-bold tracking-tight">{d.name}</h3>
          {d.description && <p className="mt-0.5 line-clamp-2 text-[12.5px] text-ink-500 dark:text-ink-400">{d.description}</p>}
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {!!+d.finance && (
              <span className="chip bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                <Receipt size={11} /> Chiqimlarni ko‘radi
              </span>
            )}
            {!!+d.courier && (
              <span className="chip bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                <Truck size={11} /> Kuryer hisobi
              </span>
            )}
            {!!+d.ipad && (
              <span className="chip bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                <Tablet size={11} /> iPad do‘koni
              </span>
            )}
            {/* Narx paneli ruxsati — bo'limga berilgan, ya'ni a'zolarga ham tegishli */}
            {/* Har bir ruxsat etilgan panel alohida ko'rsatiladi: bo'lim
                qayerga kira olishi ro'yxatdayoq ko'rinib tursin. */}
            {d.search_access && (d.portals || []).map((key) => {
              const p = PANELS.find((x) => x.key === key);
              return (
                <span key={key} className="chip bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">
                  <KeyRound size={11} /> {p ? p.name : key}{d.search_login ? ` · ${d.search_login}` : ''}
                </span>
              );
            })}
          </div>
        </div>
        <div className="flex shrink-0 gap-1 opacity-0 transition focus-within:opacity-100 group-hover:opacity-100">
          <button onClick={onMembers} title="A’zolar"
            className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 hover:text-brand-600 dark:hover:bg-white/10"><UserPlus size={16} /></button>
          <button onClick={onAccess} title="Tashqi panellarga kirish"
            className={`rounded-lg p-1.5 hover:bg-ink-100 hover:text-brand-600 dark:hover:bg-white/10
              ${d.search_access ? 'text-violet-500' : 'text-ink-400'}`}><KeyRound size={16} /></button>
          <button onClick={onEdit} title="Tahrirlash"
            className="rounded-lg p-1.5 text-ink-400 hover:bg-ink-100 hover:text-brand-600 dark:hover:bg-white/10"><Pencil size={16} /></button>
          <button onClick={onDelete} title="O‘chirish"
            className="rounded-lg p-1.5 text-ink-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"><Trash2 size={16} /></button>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-3 rounded-2xl border border-ink-100 p-2.5 dark:border-white/10">
        {d.director_id ? (
          <>
            <Avatar name={d.director_name} src={d.director_avatar} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="text-[10.5px] font-semibold uppercase tracking-wide text-ink-400">Mas’ul</p>
              <p className="truncate text-[13.5px] font-bold">{d.director_name}</p>
            </div>
            <Crown size={16} className="shrink-0 text-violet-500" />
          </>
        ) : (
          <>
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
              <AlertTriangle size={16} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-amber-700 dark:text-amber-300">Mas’ul tayinlanmagan</p>
              <button onClick={onEdit} className="text-[11.5px] font-semibold text-brand-600 hover:underline">Tayinlash →</button>
            </div>
          </>
        )}
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2">
        {[
          { icon: Users, label: 'A’zolar', value: d.members_count, tone: 'text-ink-700 dark:text-ink-200' },
          { icon: ClipboardList, label: 'Aktiv', value: d.active_tasks ?? 0, tone: 'text-brand-600 dark:text-brand-400' },
          { icon: AlertTriangle, label: 'Kechikkan', value: d.overdue_tasks ?? 0, tone: d.overdue_tasks ? 'text-rose-600 dark:text-rose-400' : 'text-ink-400' },
        ].map(({ icon: Icon, label, value, tone }) => (
          <div key={label} className="rounded-xl bg-ink-50 p-2.5 text-center dark:bg-white/[.03]">
            <Icon size={14} className="mx-auto mb-1 text-ink-400" />
            <p className={`text-[17px] font-extrabold leading-none ${tone}`}>{value}</p>
            <p className="mt-1 text-[10.5px] font-medium text-ink-400">{label}</p>
          </div>
        ))}
      </div>

      <button onClick={onOpen} className="btn-ghost mt-3 w-full !py-2 !text-[12.5px]">
        <Users size={15} /> A’zolarni ko‘rish
      </button>
    </article>
  );
}

/** Bo'lim a'zolari ro'yxati — kartani bosganda ochiladi */
function MembersView({ id, onClose }) {
  const [data, setData] = useState(null);
  const nav = useNavigate();
  useEffect(() => { api.get(`/departments/${id}`).then(setData).catch(() => onClose()); }, [id]);

  return (
    <Modal open onClose={onClose} size="md"
      title={data?.department?.name || 'Yuklanmoqda…'}
      subtitle={data ? `${data.members.length} ta a’zo` : ''}>
      {!data ? <Skeleton n={3} h="h-16" /> : data.members.length === 0 ? (
        <Empty icon={Users} title="Bo‘lim bo‘sh" text="«A’zolar» tugmasi orqali xodimlarni biriktiring." />
      ) : (
        <div className="space-y-2">
          {data.members.map((m) => {
            const st = USER_STATUS[m.status] || USER_STATUS.faol;
            return (
              <button key={m.id} onClick={() => { onClose(); nav(`/xodimlar/${m.id}`); }}
                className="flex w-full items-center gap-3 rounded-xl border border-ink-100 p-2.5 text-left transition hover:bg-ink-50 dark:border-white/10 dark:hover:bg-white/5">
                <Avatar name={m.full_name} src={m.avatar} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 truncate text-[13.5px] font-bold">
                    {m.full_name}
                    {m.is_director && <Crown size={13} className="shrink-0 text-violet-500" />}
                    {m.role === 'admin' && (
                      <span className="chip bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">Admin</span>
                    )}
                  </p>
                  <p className="truncate text-[11.5px] text-ink-400">{m.position || 'Xodim'}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className={`chip ${st.chip}`}>{st.label}</span>
                  <span className="chip bg-ink-100 text-ink-600 dark:bg-white/10 dark:text-ink-300">{m.active_tasks} ta</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </Modal>
  );
}

export default function Departments() {
  const { isAdmin } = useAuth();
  const toast = useToast();
  const [list, setList] = useState(null);
  const [staff, setStaff] = useState([]);
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState(null);
  const [members, setMembers] = useState(null);
  const [view, setView] = useState(null);
  const [access, setAccess] = useState(null);
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => api.get('/departments').then(setList).catch((e) => toast.error(e.message));
  // Adminlar ham ro'yxatda: ular bo'limga a'zo va hatto mas'ul bo'la oladi
  const loadStaff = () => api.get('/users')
    .then((u) => setStaff(u.filter((x) => x.status !== 'nofaol')))
    .catch(() => {});

  useEffect(() => { load(); loadStaff(); }, []);
  useLiveRefresh(['departments', 'users'], () => { load(); loadStaff(); }, !open && !edit && !members && !access);

  const remove = async () => {
    setBusy(true);
    try {
      await api.del(`/departments/${del.id}`);
      setList((l) => l.filter((d) => d.id !== del.id));
      setDel(null); loadStaff();
      toast.success('Bo‘lim o‘chirildi');
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };

  if (!isAdmin) return null;

  return (
    <div>
      <PageHeader title="Bo‘limlar"
        subtitle={list ? `${list.length} ta bo‘lim • har biriga mas’ul tayinlanadi` : 'Yuklanmoqda…'}>
        <button className="btn-primary" onClick={() => { setEdit(null); setOpen(true); }}>
          <Plus size={17} /> Yangi bo‘lim
        </button>
      </PageHeader>

      <div className="card mb-5 flex items-start gap-3 border-violet-200/70 bg-violet-50/50 p-4 dark:border-violet-500/20 dark:bg-violet-500/[.07]">
        <Crown size={18} className="mt-0.5 shrink-0 text-violet-500" />
        <p className="text-[13px] leading-relaxed text-ink-600 dark:text-ink-300">
          <span className="font-bold text-violet-700 dark:text-violet-300">Bo‘lim boshlig‘i</span> — bo‘limga mas’ul
          qilingan xodim. U o‘z bo‘limi a’zolariga <b>vazifa va muddat beradi</b>, <b>ogohlantiradi</b> va
          <b> faqat o‘z bo‘limiga e’lon</b> chiqaradi. Xodimlarning <b>maoshi, logini va shaxsiy ma’lumotlari</b> unga
          ko‘rinmaydi ham, o‘zgartira ham olmaydi — bu faqat admin ixtiyorida.
        </p>
      </div>

      {!list ? <Skeleton n={3} h="h-64" /> : list.length === 0 ? (
        <div className="card">
          <Empty icon={Building2} title="Hali bo‘lim ochilmagan"
            text="Marketing, Media, Sotuv — kompaniyangiz yo‘nalishlarini bo‘limlarga ajrating va har biriga mas’ul tayinlang."
            action={<button className="btn-primary" onClick={() => setOpen(true)}><Plus size={16} /> Birinchi bo‘limni ochish</button>} />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((d) => (
            <DepartmentCard key={d.id} d={d}
              onEdit={() => { setEdit(d); setOpen(true); }}
              onMembers={() => setMembers(d)}
              onAccess={() => setAccess(d)}
              onOpen={() => setView(d.id)}
              onDelete={() => setDel(d)} />
          ))}
        </div>
      )}

      <FormModal open={open} item={edit} staff={staff}
        onClose={() => { setOpen(false); setEdit(null); }}
        onSaved={() => { load(); loadStaff(); }} />
      {members && (
        <MembersModal department={members} staff={staff}
          onClose={() => setMembers(null)} onSaved={() => { load(); loadStaff(); }} />
      )}
      {view && <MembersView id={view} onClose={() => setView(null)} />}
      {access && (
        <SearchAccessModal department={access}
          onClose={() => setAccess(null)}
          onSaved={() => { load(); setAccess((a) => (a ? { ...a, search_access: true } : a)); }} />
      )}
      <Confirm open={!!del} onClose={() => setDel(null)} onConfirm={remove} loading={busy}
        title="Bo‘limni o‘chirish"
        text={del ? `«${del.name}» o‘chiriladi. A’zolari bo‘limsiz qoladi (xodimlar o‘chmaydi), bo‘limga chiqarilgan e’lonlar esa o‘chib ketadi.` : ''} />
    </div>
  );
}
