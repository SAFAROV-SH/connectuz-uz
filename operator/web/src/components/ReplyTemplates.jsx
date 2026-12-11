/**
 * Tayyor javoblar — Izohlar bo'limi uchun.
 *
 *   TemplatePicker — javob maydoni ustidagi «Tayyor javoblar» menyusi;
 *   TemplatesSheet — shablonlarni qo'shish, tahrirlash, o'chirish.
 *
 * Ro'yxat serverda va UMUMIY (`src/reply-templates.js`). `{ism}` va
 * `{mahsulot}` shu yerda, tanlash paytida to'ldiriladi — operator
 * yuborishdan oldin tayyor matnni ko'radi.
 */
import { useEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faChevronDown, faFaceFrown, faFaceSmile, faGear, faListUl, faPen, faPlus,
  faSpinner, faTrash, faTriangleExclamation,
} from '@fortawesome/free-solid-svg-icons';
import Sheet from './Sheet';
import { useReplyTemplates, useTemplateAction } from '../hooks/useComments';

const BRAND = 'oklch(0.52 0.13 256)';
const OK = 'oklch(0.55 0.13 155)';
const WARN = 'oklch(0.62 0.15 70)';
const BAD = 'oklch(0.55 0.19 25)';
const soft = (c, p = 12) => `color-mix(in oklch, ${c} ${p}%, transparent)`;
const DIM = { color: 'var(--text-dim)' };

export const KINDS = [
  { key: 'mamnun', label: 'Mamnun mijozga', icon: faFaceSmile, color: OK },
  { key: 'etiroz', label: 'E’tirozi bor mijozga', icon: faFaceFrown, color: WARN },
];
const MAX_TITLE = 60;
const MAX_TEXT = 1000;

/** Shablonni izohga moslab to'ldiradi. */
export function fillTemplate(text, c) {
  const nom = c?.user?.name || '';
  const ism = !nom || c?.user?.missing || /ko‘rsatilmagan/.test(nom) ? 'hurmatli mijoz' : nom.split(/\s+/)[0];
  return String(text)
    .replace(/\{ism\}/g, ism)
    .replace(/\{mahsulot\}/g, c?.product?.title || 'mahsulot');
}

/** Baho bo'yicha qaysi guruh birinchi turishi kerak. */
const tavsiya = (rating) => (rating >= 4 ? 'mamnun' : 'etiroz');

// ── Tanlash menyusi ──────────────────────────────────────────────
export function TemplatePicker({ comment, onPick, onManage, disabled }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const { data, isLoading, error } = useReplyTemplates();
  const items = data?.data || [];

  // Tashqariga bosilsa yoki Escape — yopiladi.
  useEffect(() => {
    if (!open) return undefined;
    const tashqari = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    document.addEventListener('mousedown', tashqari);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('mousedown', tashqari); document.removeEventListener('keydown', esc, true); };
  }, [open]);

  const birinchi = tavsiya(comment.rating);
  const guruhlar = birinchi === KINDS[0].key ? KINDS : [KINDS[1], KINDS[0]];

  return (
    <div ref={ref} className="relative">
      <button type="button" disabled={disabled} onClick={() => setOpen((o) => !o)} aria-expanded={open}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium disabled:opacity-50"
              style={{ background: 'var(--surface)', borderColor: open ? BRAND : 'var(--border)', color: 'var(--text)' }}>
        <FontAwesomeIcon icon={faListUl} className="text-[11px]" style={{ color: BRAND }} />
        Tayyor javoblar
        <FontAwesomeIcon icon={faChevronDown} className="text-[9px] transition-transform"
                         style={{ ...DIM, transform: open ? 'rotate(180deg)' : 'none' }} />
      </button>

      {open && (
        <div className="fade-in absolute left-0 top-full z-30 mt-1.5 w-[min(380px,calc(100vw-48px))] overflow-hidden rounded-xl border shadow-xl"
             style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}>
          <div className="no-scrollbar max-h-[340px] overflow-y-auto p-1.5">
            {isLoading ? (
              <div className="p-6 text-center"><FontAwesomeIcon icon={faSpinner} spin style={DIM} /></div>
            ) : error ? (
              <p className="p-4 text-center text-[12px]" style={{ color: BAD }}>{error.message}</p>
            ) : guruhlar.map((g) => {
              const list = items.filter((t) => t.kind === g.key);
              return (
                <div key={g.key} className="mb-1 last:mb-0">
                  <p className="flex items-center gap-1.5 px-2 pb-1 pt-1.5 text-[10.5px] font-semibold uppercase tracking-wider" style={DIM}>
                    <FontAwesomeIcon icon={g.icon} style={{ color: g.color }} />
                    {g.label}
                    {g.key === birinchi && (
                      <span className="rounded px-1 py-px text-[9.5px] normal-case tracking-normal"
                            style={{ background: soft(g.color, 14), color: g.color }}>
                        {comment.rating}★ uchun mos
                      </span>
                    )}
                  </p>
                  {list.length === 0 && <p className="px-2 pb-2 text-[11.5px]" style={DIM}>Shablon yo‘q</p>}
                  {list.map((t) => (
                    <button key={t.id} type="button"
                            onClick={() => { onPick(fillTemplate(t.text, comment)); setOpen(false); }}
                            className="block w-full rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[var(--surface-2)]">
                      <span className="block text-[12.5px] font-semibold">{t.title}</span>
                      <span className="line-clamp-2 block text-[11.5px] leading-snug" style={DIM}>{fillTemplate(t.text, comment)}</span>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
          <button type="button" onClick={() => { setOpen(false); onManage(); }}
                  className="flex w-full items-center gap-2 border-t px-3.5 py-2.5 text-[12px] font-medium"
                  style={{ borderColor: 'var(--border)', color: BRAND, background: 'var(--surface-2)' }}>
            <FontAwesomeIcon icon={faPlus} className="text-[10px]" />
            Yangi shablon qo‘shish
            <span className="flex-1" />
            <FontAwesomeIcon icon={faGear} className="text-[10px]" style={DIM} />
          </button>
        </div>
      )}
    </div>
  );
}

// ── Boshqarish oynasi ────────────────────────────────────────────
const fieldCls = 'w-full rounded-lg border px-3 py-2 text-[13px] outline-none';
const fieldStyle = { background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text)' };

/** Qo'shish / tahrirlash shakli. `initial` bo'lsa — tahrirlash. */
function TemplateForm({ initial, onDone, onCancel }) {
  const [kind, setKind] = useState(initial?.kind || 'mamnun');
  const [title, setTitle] = useState(initial?.title || '');
  const [text, setText] = useState(initial?.text || '');
  const [err, setErr] = useState(null);
  const act = useTemplateAction();
  const taRef = useRef(null);

  const qoy = (s) => {
    const ta = taRef.current;
    if (!ta) { setText((x) => x + s); return; }
    const [a, b] = [ta.selectionStart, ta.selectionEnd];
    setText((x) => x.slice(0, a) + s + x.slice(b));
    setTimeout(() => { ta.focus(); ta.setSelectionRange(a + s.length, a + s.length); }, 0);
  };

  const saqla = () => {
    setErr(null);
    const data = { kind, title: title.trim(), text: text.trim() };
    act.mutate(initial ? { kind: 'update', id: initial.id, data } : { kind: 'add', data }, {
      onSuccess: () => onDone(),
      onError: (e) => setErr(e.message),
    });
  };

  return (
    <div className="space-y-2.5 rounded-xl border p-3" style={{ borderColor: soft(BRAND, 35), background: soft(BRAND, 4) }}>
      <div className="flex gap-1.5">
        {KINDS.map((g) => (
          <button key={g.key} type="button" onClick={() => setKind(g.key)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[12px] font-medium"
                  style={kind === g.key
                    ? { borderColor: g.color, background: soft(g.color, 12), color: 'var(--text)' }
                    : { borderColor: 'var(--border)', color: 'var(--text-dim)', background: 'var(--surface)' }}>
            <FontAwesomeIcon icon={g.icon} style={{ color: g.color }} />
            {g.label}
          </button>
        ))}
      </div>
      <input value={title} maxLength={MAX_TITLE} onChange={(e) => setTitle(e.target.value)} autoFocus
             placeholder="Nomi: masalan, «Kechikish uchun uzr»" className={fieldCls} style={fieldStyle} />
      <div>
        <textarea ref={taRef} value={text} maxLength={MAX_TEXT} rows={5} onChange={(e) => setText(e.target.value)}
                  placeholder="Javob matni…" className={`${fieldCls} resize-y leading-relaxed`} style={fieldStyle} />
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]" style={DIM}>
          Qo‘yish:
          {['{ism}', '{mahsulot}'].map((p) => (
            <button key={p} type="button" onClick={() => qoy(p)}
                    className="rounded border px-1.5 py-px font-mono text-[10.5px]" style={{ borderColor: 'var(--border)', color: BRAND }}>
              {p}
            </button>
          ))}
          <span className="hidden sm:inline">— mijoz ismi va mahsulot nomi o‘zi qo‘yiladi</span>
          <span className="ml-auto tabular-nums">{text.length} / {MAX_TEXT}</span>
        </div>
      </div>
      {err && (
        <p className="text-[12px]" style={{ color: BAD }}>
          <FontAwesomeIcon icon={faTriangleExclamation} className="mr-1" />{err}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} disabled={act.isPending}
                className="rounded-lg px-3 py-1.5 text-[12px] font-medium" style={DIM}>Bekor</button>
        <button type="button" onClick={saqla} disabled={act.isPending || !title.trim() || !text.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[12px] font-semibold text-white disabled:opacity-50"
                style={{ background: BRAND }}>
          {act.isPending && <FontAwesomeIcon icon={faSpinner} spin className="text-[11px]" />}
          {initial ? 'Saqlash' : 'Qo‘shish'}
        </button>
      </div>
    </div>
  );
}

function TemplateRow({ t, onEdit }) {
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState(null);
  const act = useTemplateAction();
  return (
    <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border)', background: 'var(--surface)' }}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold">{t.title}</p>
          <p className="mt-0.5 whitespace-pre-wrap text-[12px] leading-relaxed" style={DIM}>{t.text}</p>
          <p className="mt-1 text-[10.5px]" style={DIM}>
            {t.builtin ? 'Boshlang‘ich shablon' : `Qo‘shdi: ${t.createdBy}`}
            {t.updatedBy && ` · tahrirladi: ${t.updatedBy}`}
          </p>
        </div>
        {!confirm && (
          <div className="flex shrink-0 gap-1">
            <button type="button" onClick={onEdit} aria-label="Tahrirlash" title="Tahrirlash"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border" style={{ borderColor: 'var(--border)', color: 'var(--text-dim)' }}>
              <FontAwesomeIcon icon={faPen} className="text-[10px]" />
            </button>
            <button type="button" onClick={() => setConfirm(true)} aria-label="O‘chirish" title="O‘chirish"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border" style={{ borderColor: soft(BAD, 35), color: BAD }}>
              <FontAwesomeIcon icon={faTrash} className="text-[10px]" />
            </button>
          </div>
        )}
      </div>
      {confirm && (
        <div className="mt-2 flex items-center gap-2 rounded-lg px-2.5 py-2 text-[12px]" style={{ background: soft(BAD, 8) }}>
          <span className="flex-1">Shablon hamma operatorlar uchun o‘chadi.</span>
          <button type="button" onClick={() => setConfirm(false)} className="px-2 font-medium" style={DIM}>Yo‘q</button>
          <button type="button" disabled={act.isPending}
                  onClick={() => act.mutate({ kind: 'remove', id: t.id }, { onError: (e) => setErr(e.message) })}
                  className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold text-white" style={{ background: BAD }}>
            {act.isPending && <FontAwesomeIcon icon={faSpinner} spin className="text-[10px]" />}
            O‘chirish
          </button>
        </div>
      )}
      {err && <p className="mt-1.5 text-[11.5px]" style={{ color: BAD }}>{err}</p>}
    </div>
  );
}

export function TemplatesSheet({ open, onClose }) {
  const { data, isLoading, error } = useReplyTemplates();
  const [edit, setEdit] = useState(null);   // null | 'new' | shablon
  const items = data?.data || [];

  useEffect(() => { if (!open) setEdit(null); }, [open]);

  return (
    <Sheet open={open} title="Tayyor javoblar" onClose={onClose}>
      <p className="mb-3 text-[12px] leading-relaxed" style={DIM}>
        Shablonlar barcha operatorlar uchun umumiy. Javob yozishda «Tayyor javoblar» menyusidan tanlanadi;
        <b className="font-mono" style={{ color: BRAND }}> {'{ism}'}</b> va
        <b className="font-mono" style={{ color: BRAND }}> {'{mahsulot}'}</b> o‘zi to‘ldiriladi.
      </p>

      {edit === 'new' ? (
        <TemplateForm onDone={() => setEdit(null)} onCancel={() => setEdit(null)} />
      ) : (
        <button type="button" onClick={() => setEdit('new')}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed py-2.5 text-[12.5px] font-semibold"
                style={{ borderColor: soft(BRAND, 45), color: BRAND, background: soft(BRAND, 4) }}>
          <FontAwesomeIcon icon={faPlus} className="text-[11px]" />
          Yangi shablon qo‘shish
        </button>
      )}

      {isLoading ? (
        <div className="p-8 text-center"><FontAwesomeIcon icon={faSpinner} spin style={DIM} /></div>
      ) : error ? (
        <p className="p-4 text-center text-[12px]" style={{ color: BAD }}>{error.message}</p>
      ) : KINDS.map((g) => {
        const list = items.filter((t) => t.kind === g.key);
        return (
          <section key={g.key} className="mt-4">
            <h3 className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider" style={DIM}>
              <FontAwesomeIcon icon={g.icon} style={{ color: g.color }} />
              {g.label}
              <span className="font-normal normal-case tracking-normal">· {list.length} ta</span>
            </h3>
            <div className="space-y-2">
              {list.map((t) => (edit?.id === t.id
                ? <TemplateForm key={t.id} initial={t} onDone={() => setEdit(null)} onCancel={() => setEdit(null)} />
                : <TemplateRow key={t.id} t={t} onEdit={() => setEdit(t)} />))}
              {list.length === 0 && <p className="text-[12px]" style={DIM}>Hozircha shablon yo‘q</p>}
            </div>
          </section>
        );
      })}
    </Sheet>
  );
}
