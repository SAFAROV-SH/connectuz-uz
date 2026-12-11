/**
 * Kalit so'zlarni tahrirlash.
 *
 * Bu paneldagi yagona oyna, u MAVJUD hujjatni o'zgartiradi — shuning uchun
 * u boshqacha qurilgan:
 *
 *  • Chapda mahsulotning O'ZI turadi: rasmi, nomi, tavsifi. Kalit so'zni
 *    mahsulotni ko'rmasdan yozib bo'lmaydi, tavsifda esa aynan qidiriladigan
 *    so'zlar bo'ladi (model raqami, material, o'lcham).
 *
 *  • O'zgarishlar YIG'ILADI va faqat «Saqlash» bosilganda yuboriladi.
 *    Qo'shilgan va olib tashlangan so'zlar ranglar bilan ko'rinadi, ya'ni
 *    yuborishdan oldin nima o'zgarayotgani aniq.
 *
 *  • «Qaytarish» — panel orqali qilingan oxirgi tahrirni bekor qiladi.
 *    Oldingi qiymat bizning jurnalimizda saqlanadi.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Tag, Plus, Save, Undo2, AlertTriangle, Loader2, Sparkles,
  Package, Check, Info, RotateCcw,
} from 'lucide-react';
import { Button, Badge, Notice, Spinner, EmptyState } from './ui/index.jsx';
import { getKeywordItem, saveKeywords, revertKeywords } from '../lib/api.js';
import { dateTime } from '../lib/format.js';

/** Bazadagi konvensiya: kichik harf, chetki probelsiz. */
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Matndan kalit so'z ajratish.
 *
 * Nusxa ko'chirib qo'yish (paste) uchun ham ishlatiladi: vergul, nuqta-vergul
 * va yangi qator bo'yicha bo'linadi. Shuning uchun tayyor ro'yxatni boshqa
 * joydan bir marta yopishtirish mumkin.
 */
const split = (text) => String(text).split(/[,;\n\t]+/).map(norm).filter(Boolean);

/**
 * Mahsulot nomi va tavsifidan taklif so'zlar.
 *
 * Bu AVTOMATIK QO'SHILMAYDI — faqat taklif. Aynan avtomatik to'ldirish
 * hozirgi sifatsiz kalit so'zlarni keltirib chiqargan (`generatedBy:
 * "GPT-5.2"`), shuning uchun qaror foydalanuvchida qoladi.
 */
const STOP = new Set([
  'va', 'uchun', 'bilan', 'ham', 'yoki', 'bu', 'har', 'eng', 'juda', 'ta',
  'the', 'and', 'for', 'with', 'from', 'you', 'your',
  'и', 'для', 'с', 'на', 'по',
]);

function suggestFrom(text, existing) {
  const have = new Set(existing);
  const out = [];
  const seen = new Set();
  for (const raw of String(text || '').split(/[^\p{L}\p{N}+.-]+/u)) {
    const w = norm(raw).replace(/^[.\-+]+|[.\-+]+$/g, '');
    if (w.length < 3 || w.length > 40) continue;
    if (STOP.has(w) || have.has(w) || seen.has(w)) continue;
    seen.add(w);
    out.push(w);
  }
  return out;
}

export default function KeywordEditor({ id, onClose, onSaved }) {
  const [p, setP] = useState(null);
  const [err, setErr] = useState(null);
  const [words, setWords] = useState([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [saveErr, setSaveErr] = useState(null);
  const inputRef = useRef(null);
  const closeRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, busy]);

  useEffect(() => {
    let alive = true;
    setP(null); setErr(null);
    getKeywordItem(id)
      .then((d) => { if (alive) { setP(d); setWords(d.keywords); } })
      .catch((e) => { if (alive) setErr(e.message); });
    return () => { alive = false; };
  }, [id]);

  const original = p?.keywords || [];
  const added = useMemo(() => words.filter((w) => !original.includes(w)), [words, original]);
  const removed = useMemo(() => original.filter((w) => !words.includes(w)), [words, original]);
  const dirty = added.length > 0 || removed.length > 0 ||
    words.length !== original.length || words.some((w, i) => w !== original[i]);

  const add = useCallback((raw) => {
    const list = split(raw);
    if (!list.length) return;
    setWords((prev) => {
      const next = [...prev];
      for (const w of list) if (!next.includes(w)) next.push(w);
      return next;
    });
    setDraft('');
  }, []);

  const remove = (w) => setWords((prev) => prev.filter((x) => x !== w));

  const onKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',' || e.key === ';') {
      e.preventDefault();
      add(draft);
    } else if (e.key === 'Backspace' && !draft && words.length) {
      // Bo'sh maydonda Backspace — oxirgi so'zni olib tashlaydi (chip
      // maydonlarida kutiladigan xatti-harakat)
      e.preventDefault();
      setWords((prev) => prev.slice(0, -1));
    }
  };

  const save = async () => {
    setBusy(true); setSaveErr(null);
    try {
      const r = await saveKeywords(id, words);
      onSaved({ id, count: r.count, keywords: r.keywords, changed: r.changed });
    } catch (e) { setSaveErr(e.message); }
    finally { setBusy(false); }
  };

  const revert = async () => {
    setBusy(true); setSaveErr(null);
    try {
      const r = await revertKeywords(id);
      setWords(r.keywords);
      onSaved({ id, count: r.count, keywords: r.keywords, changed: r.changed, reverted: true });
    } catch (e) { setSaveErr(e.message); }
    finally { setBusy(false); }
  };

  const suggestions = useMemo(() => {
    if (!p) return [];
    return suggestFrom(`${p.title} ${p.brand || ''} ${p.category || ''} ${p.description || ''}`, words)
      .slice(0, 24);
  }, [p, words]);

  return createPortal((
    <div className="modal-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="modal kw-modal" role="dialog" aria-modal="true" aria-label="Kalit so'zlar">
        <header className="modal-head">
          <span className="tile tile-p"><Tag size={17} /></span>
          <div className="modal-head-txt">
            <div className="modal-title">{p ? p.title : err ? 'Xatolik' : 'Yuklanmoqda…'}</div>
            {p && (
              <div className="modal-sub">
                {p.category} · {p.brand}
                {p.generatedBy && <> · kalit so'zlarni <b>{p.generatedBy}</b> yaratgan</>}
              </div>
            )}
          </div>
          <button ref={closeRef} className="btn btn-default btn-icon" onClick={onClose}
                  disabled={busy} aria-label="Yopish"><X size={16} /></button>
        </header>

        {err ? (
          <div className="modal-body">
            <EmptyState icon={<AlertTriangle size={26} />} title="Mahsulotni olib bo'lmadi">{err}</EmptyState>
          </div>
        ) : !p ? (
          <div className="modal-body"><div className="modal-loading"><Spinner /> Yuklanmoqda…</div></div>
        ) : (
          <>
            <div className="modal-body kw-body">
              {/* ── Chap: mahsulotning o'zi ── */}
              <aside className="kw-product">
                {p.images[0]
                  ? <img className="kw-img" src={p.images[0]} alt="" />
                  : <div className="kw-img kw-img-ph"><Package size={26} /></div>}
                <div className="kw-prod-title">{p.title}</div>
                {p.description && <div className="kw-desc">{p.description}</div>}
              </aside>

              {/* ── O'ng: tahrirlash ── */}
              <div className="kw-edit">
                <div className="kw-edit-head">
                  <span className="field-label">Kalit so'zlar</span>
                  <span className={`kw-count ${words.length === 0 ? 'bad' : ''}`}>{words.length} ta</span>
                </div>

                {/* Chiplar maydoni. Bosilganda kiritish maydoniga fokus beriladi —
                    butun blok bitta maydondek his qilinadi. */}
                <div className="kw-chips" onClick={() => inputRef.current?.focus()}>
                  {words.map((w) => (
                    <span key={w} className={`kw-chip ${added.includes(w) ? 'new' : ''}`}>
                      {w}
                      <button type="button" onClick={(e) => { e.stopPropagation(); remove(w); }}
                              aria-label={`${w} — olib tashlash`}><X size={12} /></button>
                    </span>
                  ))}
                  <input
                    ref={inputRef}
                    className="kw-input"
                    value={draft}
                    placeholder={words.length ? 'yana…' : "so'z yozing va Enter bosing"}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={onKeyDown}
                    onBlur={() => draft && add(draft)}
                    onPaste={(e) => {
                      const t = e.clipboardData.getData('text');
                      // Bir nechta so'z yopishtirilsa ularni birdan qo'shamiz
                      if (/[,;\n\t]/.test(t)) { e.preventDefault(); add(t); }
                    }}
                  />
                </div>

                <div className="kw-hint">
                  Enter, vergul yoki nuqta-vergul — yangi so'z. Bir nechtasini
                  birdan yopishtirsa ham bo'ladi. Hammasi kichik harfga
                  keltiriladi, takrorlar olib tashlanadi.
                </div>

                {/* O'zgarishlar — yuborishdan oldin ko'rinadi */}
                {(added.length > 0 || removed.length > 0) && (
                  <div className="kw-diff">
                    {added.length > 0 && (
                      <div className="kw-diff-row">
                        <Badge tone="ok">+{added.length}</Badge>
                        <span className="kw-diff-words">{added.join(', ')}</span>
                      </div>
                    )}
                    {removed.length > 0 && (
                      <div className="kw-diff-row">
                        <Badge tone="bad">−{removed.length}</Badge>
                        <span className="kw-diff-words del">{removed.join(', ')}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Takliflar — nomi va tavsifidan. AVTOMATIK qo'shilmaydi. */}
                {suggestions.length > 0 && (
                  <div className="kw-suggest">
                    <div className="kw-suggest-head">
                      <Sparkles size={13} /> Nom va tavsifdan takliflar
                      <button type="button" className="kw-addall" onClick={() => add(suggestions.join(','))}>
                        hammasini qo'shish
                      </button>
                    </div>
                    <div className="kw-suggest-list">
                      {suggestions.map((w) => (
                        <button key={w} type="button" className="kw-sug" onClick={() => add(w)}>
                          <Plus size={11} />{w}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {p.revert && (
                  <Notice tone="mut" icon={<Info size={15} />}>
                    Bu mahsulot panel orqali {dateTime(p.revert.at)} da tahrirlangan.
                    Undan oldingi holatda {p.revert.count} ta so'z bor edi.
                  </Notice>
                )}
              </div>
            </div>

            <footer className="modal-foot kw-foot">
              {saveErr ? (
                <Notice tone="bad" icon={<AlertTriangle size={16} />}>{saveErr}</Notice>
              ) : (
                <span className="rv-foot-hint">
                  <AlertTriangle size={14} />
                  Do'kon qidiruvi shu maydondan foydalanadi — o'zgarish darhol ta'sir qiladi
                </span>
              )}
              <div className="row gap-2">
                {p.revert && (
                  <Button size="sm" icon={<RotateCcw size={14} />} onClick={revert} disabled={busy}>
                    Qaytarish
                  </Button>
                )}
                <Button onClick={onClose} disabled={busy}>Yopish</Button>
                <Button
                  variant="primary"
                  icon={busy ? <Loader2 size={15} className="spin" /> : <Save size={15} />}
                  onClick={save}
                  disabled={!dirty || busy}
                >
                  {busy ? 'Saqlanmoqda…' : dirty ? 'Saqlash' : 'O\'zgarish yo\'q'}
                </Button>
              </div>
            </footer>
          </>
        )}
      </div>
    </div>
  ), document.body);
}
