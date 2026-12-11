import { useState } from 'react';
import { cn } from '../lib/utils';
import { Field } from './ui';

/**
 * KATEGORIYA MAYDONLARINI CHIZUVCHI
 *
 * Maydonlar ro'yxati `lib/specs.js` dan keladi. Xodimlar paneli ham, hamkor
 * kabineti ham shu komponentni ishlatadi — forma ko'rinishi ikkala joyda
 * bir xil bo'lishi uchun.
 *
 * MUHIM: bu yerdagi komponentlar modul darajasida e'lon qilingan. Agar ular
 * formaning render funksiyasi ichida yozilsa, har bosilgan harfda komponent
 * turi yangidan yaratilib, React butun bo'limni qaytadan o'rnatadi va input
 * fokusni yo'qotadi (aynan shu xato asosiy panelda bor edi).
 */

/**
 * Bo'sh variant — hamma tanlovlar shundan boshlanadi.
 *
 * Yorlig'i ataylab bo'sh: "— tanlang —" turgan maydonni foydalanuvchi
 * to'ldirilgan deb o'ylab o'tkazib yuborishi mumkin edi.
 */
const BLANK = <option value="" />;

/** Bir nechta tanlovdan biri */
function SelectField({ field, value, onChange }) {
  // Eski yozuvda ro'yxatda yo'q qiymat bo'lishi mumkin — uni ham ko'rsatamiz,
  // aks holda tahrirlashda select bo'sh chiqib, saqlaganda qiymat yo'qolardi
  const options = field.options.includes(value) || !value
    ? field.options
    : [...field.options, value];

  return (
    <select className="input" value={value ?? ''} onChange={(e) => onChange(field.key, e.target.value)}>
      {BLANK}
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}

/**
 * "Bor / Yo'q" — bazaga 1 yoki 0 bo'lib tushadi.
 * Tanlanmagan holat ham bor: shunda qiymat bo'sh qoladi va serverda 0 bo'ladi.
 */
function BoolField({ field, value, onChange }) {
  const shown = value === '' || value === null || value === undefined
    ? ''
    : (Number(value) === 1 ? '1' : '0');

  return (
    <select
      className="input"
      value={shown}
      onChange={(e) => onChange(field.key, e.target.value === '' ? '' : Number(e.target.value))}
    >
      {BLANK}
      <option value="1">Bor</option>
      <option value="0">Yo‘q</option>
    </select>
  );
}

/** Raqam — o'ng tomonida o'lchov birligi bilan (masalan %) */
function NumberField({ field, value, onChange }) {
  return (
    <div className="relative">
      <input
        type="number"
        className={cn('input', field.suffix && 'pr-9')}
        value={value ?? ''}
        min={field.min}
        max={field.max}
        placeholder={field.placeholder}
        onChange={(e) => onChange(field.key, e.target.value)}
      />
      {field.suffix && (
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm muted">
          {field.suffix}
        </span>
      )}
    </div>
  );
}

/** Ichida "Izoh yozish" varianti bo'lgan tanlov */
const NOTE_OPTION = '__izoh__';

function SelectNoteField({ field, value, onChange }) {
  const isPreset = field.options.includes(value);
  // Qiymat ro'yxatda yo'q, lekin bo'sh ham emas — demak bu qo'lda yozilgan izoh
  const [manual, setManual] = useState(() => Boolean(value) && !isPreset);

  const pick = (e) => {
    const v = e.target.value;
    if (v === NOTE_OPTION) {
      setManual(true);
      // Tayyor variantdan izohga o'tilganda eski matn qolib ketmasin
      if (isPreset) onChange(field.key, '');
      return;
    }
    setManual(false);
    onChange(field.key, v);
  };

  return (
    <>
      <select className="input" value={manual ? NOTE_OPTION : (value ?? '')} onChange={pick}>
        {BLANK}
        {field.options.map((o) => <option key={o} value={o}>{o}</option>)}
        <option value={NOTE_OPTION}>{field.noteLabel ?? 'Izoh yozish'}</option>
      </select>
      {manual && (
        <input
          className="input mt-2"
          value={value ?? ''}
          placeholder={field.notePlaceholder ?? 'Izohni yozing'}
          onChange={(e) => onChange(field.key, e.target.value)}
        />
      )}
    </>
  );
}

/** Bitta maydon — turiga qarab kerakli boshqaruvni tanlaydi */
function SpecField({ field, value, onChange }) {
  const wrap = (children) => (
    <div className={cn(field.wide && 'sm:col-span-2')}>
      <Field label={field.label} hint={field.hint}>{children}</Field>
    </div>
  );

  switch (field.type) {
    case 'checkbox':
      return (
        <div className={cn(field.wide && 'sm:col-span-2')}>
          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 transition hover:border-brand-500">
            <input
              type="checkbox"
              className="h-4 w-4 accent-brand-500"
              checked={Number(value) === 1}
              onChange={(e) => onChange(field.key, e.target.checked ? 1 : 0)}
            />
            <span className="text-sm font-medium">{field.label}</span>
          </label>
          {field.hint && <p className="mt-1 text-xs muted">{field.hint}</p>}
        </div>
      );

    case 'select':
      return wrap(<SelectField field={field} value={value} onChange={onChange} />);

    case 'select_note':
      return wrap(<SelectNoteField field={field} value={value} onChange={onChange} />);

    case 'bool':
      return wrap(<BoolField field={field} value={value} onChange={onChange} />);

    case 'number':
      return wrap(<NumberField field={field} value={value} onChange={onChange} />);

    case 'textarea':
      return wrap(
        <textarea
          className="input min-h-[80px] resize-y"
          value={value ?? ''}
          placeholder={field.placeholder}
          onChange={(e) => onChange(field.key, e.target.value)}
        />,
      );

    default:
      return wrap(
        <input
          className="input"
          value={value ?? ''}
          placeholder={field.placeholder}
          onChange={(e) => onChange(field.key, e.target.value)}
        />,
      );
  }
}

/**
 * `fields` — `specsFor()` / `partnerSpecs()` qaytargan ro'yxat
 * `values` — forma holati
 * `onChange(key, value)` — bitta maydon o'zgarganda
 */
export default function SpecFields({ fields, values, onChange }) {
  return fields.map((f) => (
    <SpecField key={f.key} field={f} value={values[f.key]} onChange={onChange} />
  ));
}
