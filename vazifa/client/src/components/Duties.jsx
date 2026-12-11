import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, ChevronDown, ListChecks } from 'lucide-react';

/**
 * Majburiyat — `{ title, description }`: qisqa nomi va to'liq tushuntirishi.
 * Eski yozuvlar oddiy matn bo'lishi mumkin, shuning uchun o'qish har doim
 * shu ikki yordamchi orqali boradi.
 */
export const dutyTitle = (d) => (typeof d === 'string' ? d : String(d?.title || ''));
export const dutyText = (d) => (typeof d === 'string' ? '' : String(d?.description || ''));
export const toDuty = (d) => ({ title: dutyTitle(d), description: dutyText(d) });

const LONG = 180;

/** Yozilgan matnga qarab o'zi cho'ziladigan maydon — tavsif uzunligi cheklanmagan */
function GrowTextarea({ value, onChange, ...rest }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return <textarea ref={ref} value={value} onChange={onChange} {...rest} />;
}

/** Ro'yxatdagi bitta majburiyat — uzun tavsif «Batafsil» bilan ochiladi */
function DutyRow({ index, duty }) {
  const title = dutyTitle(duty);
  const text = dutyText(duty);
  const long = text.length > LONG;
  const [open, setOpen] = useState(false);

  return (
    <li className="rounded-xl border border-ink-100 bg-ink-50/50 p-3 dark:border-white/10 dark:bg-white/[.03]">
      <div className="flex items-start gap-3">
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-brand-600 text-[11.5px] font-bold text-white">
          {index + 1}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13.5px] font-bold leading-snug tracking-tight text-ink-800 dark:text-ink-100">{title}</p>
          {text && (
            <p className={`mt-1 whitespace-pre-wrap text-[12.5px] leading-relaxed text-ink-500 dark:text-ink-400
              ${long && !open ? 'line-clamp-2' : ''}`}>
              {text}
            </p>
          )}
          {long && (
            <button type="button" onClick={() => setOpen((o) => !o)}
              className="mt-1 inline-flex items-center gap-1 text-[11.5px] font-semibold text-brand-600 hover:underline dark:text-brand-400">
              {open ? 'Yig‘ish' : 'Batafsil'}
              <ChevronDown size={13} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

/** Majburiyatlar ro'yxati — Profil, Xodim kartasi va Majburiyatlar bo'limida bir xil ko'rinadi */
export function DutyList({ items = [], empty = 'Majburiyatlar biriktirilmagan.' }) {
  if (!items.length) return <p className="text-[13px] text-ink-400">{empty}</p>;
  return (
    <ul className="space-y-2.5">
      {items.map((d, i) => <DutyRow key={i} index={i} duty={d} />)}
    </ul>
  );
}

/**
 * Majburiyat tahrirlagich — nomi va tavsifi. Formalarda ham, alohida
 * oynada ham shu komponent ishlatiladi.
 */
export function DutyEditor({ value = [], onChange }) {
  const rows = value.length ? value : [{ title: '', description: '' }];
  const set = (i, patch) => onChange(rows.map((d, k) => (k === i ? { ...toDuty(d), ...patch } : toDuty(d))));
  const drop = (i) => onChange(rows.length === 1 ? [] : rows.filter((_, k) => k !== i).map(toDuty));
  const add = () => onChange([...rows.map(toDuty), { title: '', description: '' }]);

  return (
    <div className="space-y-2.5">
      {rows.map((d, i) => {
        const duty = toDuty(d);
        return (
          <div key={i} className="rounded-xl border border-ink-200 bg-ink-50/40 p-3 dark:border-white/10 dark:bg-white/[.03]">
            <div className="flex items-center gap-2">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-ink-200 text-[11.5px] font-bold text-ink-600 dark:bg-white/10 dark:text-ink-300">
                {i + 1}
              </span>
              <input className="field !py-2 font-semibold" value={duty.title}
                onChange={(e) => set(i, { title: e.target.value })}
                placeholder="Majburiyat nomi — masalan: Kunlik sotuv hisoboti" />
              <button type="button" onClick={() => drop(i)} title="O‘chirish"
                className="shrink-0 rounded-lg p-2 text-ink-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10">
                <Trash2 size={15} />
              </button>
            </div>
            <GrowTextarea className="field mt-2 min-h-[74px] resize-none overflow-hidden !text-[13px] leading-relaxed"
              value={duty.description} onChange={(e) => set(i, { description: e.target.value })}
              placeholder="To‘liq tushuntirish: nima qilinadi, qachon va qanday natija kutiladi. Uzunligi cheklanmagan — xohlagancha yozing." />
          </div>
        );
      })}
      <button type="button" onClick={add} className="btn-ghost w-full !py-2 !text-[13px]">
        <Plus size={15} /> Majburiyat qo‘shish
      </button>
      <p className="flex items-start gap-1.5 text-[11.5px] leading-relaxed text-ink-400">
        <ListChecks size={13} className="mt-0.5 shrink-0" />
        Nomi qisqa va aniq bo‘lsin (bir qator), tavsif esa cheklanmagan — qancha kerak bo‘lsa
        shuncha yozing. Nomi bo‘sh qatorlar saqlashda o‘chib ketadi.
      </p>
    </div>
  );
}
