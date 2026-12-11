/**
 * Afzalliklarni tahrirlash — `products.description`.
 *
 * Kalit so'zlar oynasidan farqi shaklda emas, MAZMUNDA: kalit so'z qisqa
 * belgi bo'lgani uchun chip ko'rinishida turardi, afzallik esa mijoz
 * O'QIYDIGAN jumla. Shuning uchun:
 *
 *  • Har bir afzallik alohida QATOR bo'lib turadi va joyida tahrirlanadi.
 *    Tartibni o'zgartirish mumkin — kartada qaysi biri tepada turishi
 *    muhim.
 *
 *  • Chapda `about` — mahsulotning TO'LIQ tavsifi. Afzallikni tavsifni
 *    o'qimasdan yozib bo'lmaydi: material, quvvat va moslik aynan o'sha
 *    yerda yozilgan.
 *
 *  • O'zgarishlar YIG'ILADI va faqat «Saqlash» bosilganda yuboriladi.
 *
 *  • «Qaytarish» — panel orqali qilingan oxirgi tahrirni bekor qiladi.
 *    Oldingi MATN bizning jurnalimizda aynan saqlanadi.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Plus, Save, AlertTriangle, Loader2, Package, Info,
  RotateCcw, ChevronUp, ChevronDown, Scissors, ListChecks,
} from 'lucide-react';
import { Button, Badge, Notice, Spinner, EmptyState } from './ui/index.jsx';
import { getBenefitItem, saveBenefits, revertBenefits } from '../lib/api.js';
import { dateTime } from '../lib/format.js';

/** Bazadagi konvensiya: qator ichidagi bo'shliqlar bittaga keltiriladi. */
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();

/**
 * Matndan qatorlar ajratish — yopishtirilgan (paste) matn uchun.
 * Faqat YANGI QATOR bo'yicha bo'linadi: afzallik ichida vergul ham,
 * nuqta-vergul ham bemalol uchraydi ("iPhone 15, 16 va 17 ga mos").
 */
const splitLines = (text) => String(text).split(/\r?\n/).map(norm).filter(Boolean);

/**
 * Yopishib qolgan ro'yxatni emoji chegaralari bo'yicha ajratadi.
 *
 * Bazada 7 ta mahsulotda afzalliklar bitta qatorga yopishib qolgan —
 * qator ajratgichi yo'qolgan, lekin emojilar joyida:
 *
 *   "✅ Birinchi 🛡️ Ikkinchi ⚡ Uchinchi"
 *
 * Ularni qo'lda ajratish zerikarli, deterministik ajratish esa aniq.
 * Tugma FAQAT shunday holatda ko'rinadi (2+ emoji bitta qatorda) —
 * haqiqiy matn paragrafida u ma'nosiz bo'lardi.
 */
const splitByEmoji = (line) => String(line)
  .split(/(?=\p{Extended_Pictographic}️?\s)/u)
  .map(norm)
  .filter(Boolean);

const countEmoji = (line) => (String(line).match(/\p{Extended_Pictographic}/gu) || []).length;

export default function BenefitEditor({ id, onClose, onSaved }) {
  const [p, setP] = useState(null);
  const [err, setErr] = useState(null);
  const [lines, setLines] = useState([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [saveErr, setSaveErr] = useState(null);
  const inputRef = useRef(null);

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
    getBenefitItem(id)
      .then((d) => { if (alive) { setP(d); setLines(d.benefits); } })
      .catch((e) => { if (alive) setErr(e.message); });
    return () => { alive = false; };
  }, [id]);

  const original = p?.benefits || [];
  const dirty = lines.length !== original.length || lines.some((l, i) => l !== original[i]);
  const soft = p?.softLineLength ?? 120;

  const add = useCallback((raw) => {
    const list = splitLines(raw);
    if (!list.length) return;
    setLines((prev) => [...prev, ...list]);
    setDraft('');
  }, []);

  const update = (i, value) => setLines((prev) => prev.map((l, k) => (k === i ? value : l)));
  const remove = (i) => setLines((prev) => prev.filter((_, k) => k !== i));
  const move = (i, delta) => setLines((prev) => {
    const to = i + delta;
    if (to < 0 || to >= prev.length) return prev;
    const next = [...prev];
    [next[i], next[to]] = [next[to], next[i]];
    return next;
  });

  /** Yopishib qolgan qatorni ajratish — o'rniga bir nechta qator qo'yiladi. */
  const splitAt = (i) => setLines((prev) => {
    const parts = splitByEmoji(prev[i]);
    if (parts.length < 2) return prev;
    return [...prev.slice(0, i), ...parts, ...prev.slice(i + 1)];
  });

  const onDraftKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      add(draft);
    }
  };

  const save = async () => {
    setBusy(true); setSaveErr(null);
    try {
      const r = await saveBenefits(id, lines);
      onSaved({ id, count: r.count, changed: r.changed });
    } catch (e) { setSaveErr(e.message); }
    finally { setBusy(false); }
  };

  const revert = async () => {
    setBusy(true); setSaveErr(null);
    try {
      const r = await revertBenefits(id);
      setLines(r.benefits);
      onSaved({ id, count: r.count, changed: r.changed, reverted: true });
    } catch (e) { setSaveErr(e.message); }
    finally { setBusy(false); }
  };

  // Uzun qatorlar — kartada bir qatorga sig'maydi. To'siq emas,
  // ogohlantirish: chegara qattiq emas (`maxLineLength` ancha yuqori).
  const longCount = useMemo(() => lines.filter((l) => l.length > soft).length, [lines, soft]);

  return createPortal((
    <div className="modal-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div className="modal bf-modal" role="dialog" aria-modal="true" aria-label="Afzalliklar">
        <header className="modal-head">
          <span className="tile tile-ok"><ListChecks size={17} /></span>
          <div className="modal-head-txt">
            <div className="modal-title">{p ? p.title : err ? 'Xatolik' : 'Yuklanmoqda…'}</div>
            {p && (
              <div className="modal-sub">
                {p.category} · {p.brand}
                {p.generatedBy && <> · matnni <b>{p.generatedBy}</b> yaratgan</>}
              </div>
            )}
          </div>
          <button className="btn btn-default btn-icon" onClick={onClose}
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
            <div className="modal-body bf-body">
              {/* ── Chap: mahsulot va uning TO'LIQ tavsifi ── */}
              <aside className="bf-product">
                {p.images[0]
                  ? <img className="kw-img" src={p.images[0]} alt="" />
                  : <div className="kw-img kw-img-ph"><Package size={26} /></div>}
                <div className="kw-prod-title">{p.title}</div>
                {p.about ? (
                  <>
                    <div className="field-label bf-about-lbl">To'liq tavsif</div>
                    <div className="bf-about">{p.about}</div>
                  </>
                ) : (
                  <div className="mut bf-about">Tavsif yozilmagan — afzallikni mahsulot nomi va rasmiga qarab yozishga to'g'ri keladi.</div>
                )}
              </aside>

              {/* ── O'ng: afzalliklar ── */}
              <div className="bf-edit">
                <div className="kw-edit-head">
                  <span className="field-label">Afzalliklar</span>
                  <span className={`kw-count ${lines.length === 0 ? 'bad' : ''}`}>
                    {lines.length} ta{p.maxCount ? ` / ${p.maxCount}` : ''}
                  </span>
                </div>

                {lines.length === 0 && (
                  <Notice tone="warn" icon={<AlertTriangle size={15} />}>
                    Bu mahsulotda afzallik yozilmagan — kartada bo'sh joy ko'rinadi.
                  </Notice>
                )}

                <div className="bf-lines">
                  {lines.map((line, i) => {
                    const long = line.length > soft;
                    const glued = countEmoji(line) >= 2;
                    return (
                      <div key={i} className={`bf-line ${long ? 'is-long' : ''}`}>
                        <span className="bf-line-n">{i + 1}</span>
                        <textarea
                          className="bf-line-in"
                          value={line}
                          rows={1}
                          onChange={(e) => update(i, e.target.value)}
                          onBlur={(e) => update(i, norm(e.target.value))}
                          placeholder="afzallik matni"
                        />
                        <span className={`bf-line-len ${long ? 'warn' : ''}`}>{line.length}</span>
                        <span className="bf-line-btns">
                          {/* Ajratish tugmasi FAQAT yopishib qolgan qatorda —
                              haqiqiy matnda u ma'nosiz bo'lardi. */}
                          {glued && (
                            <button type="button" onClick={() => splitAt(i)}
                                    title="Emoji bo'yicha qatorlarga ajratish"
                                    aria-label="Qatorlarga ajratish"><Scissors size={13} /></button>
                          )}
                          <button type="button" onClick={() => move(i, -1)} disabled={i === 0}
                                  title="Yuqoriga" aria-label="Yuqoriga"><ChevronUp size={13} /></button>
                          <button type="button" onClick={() => move(i, 1)} disabled={i === lines.length - 1}
                                  title="Pastga" aria-label="Pastga"><ChevronDown size={13} /></button>
                          <button type="button" onClick={() => remove(i)} className="del"
                                  title="O'chirish" aria-label="O'chirish"><X size={13} /></button>
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Yangi qator qo'shish */}
                <div className="bf-add">
                  <span className="bf-add-ico"><Plus size={14} /></span>
                  <textarea
                    ref={inputRef}
                    className="bf-add-in"
                    rows={1}
                    value={draft}
                    placeholder={lines.length ? 'yana bitta afzallik…' : 'birinchi afzallikni yozing'}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={onDraftKey}
                    onBlur={() => draft && add(draft)}
                    onPaste={(e) => {
                      const t = e.clipboardData.getData('text');
                      // Bir nechta qator yopishtirilsa ularni birdan qo'shamiz
                      if (/\r?\n/.test(t)) { e.preventDefault(); add(t); }
                    }}
                  />
                </div>

                <div className="kw-hint">
                  Enter — yangi qator. Tayyor ro'yxatni bir marta yopishtirsa ham
                  bo'ladi. Har qator mos emoji bilan boshlansin va {soft} belgidan
                  oshmasin — kartada shuncha joy bor.
                </div>

                {longCount > 0 && (
                  <Notice tone="warn" icon={<AlertTriangle size={15} />}>
                    <b>{longCount} ta qator {soft} belgidan uzun.</b> Kartada u bir
                    necha qatorga bo'linib ketadi — qisqartirib ko'ring.
                  </Notice>
                )}

                {p.revert && (
                  <Notice tone="mut" icon={<Info size={15} />}>
                    Bu mahsulot panel orqali {dateTime(p.revert.at)} da tahrirlangan.
                    Undan oldingi holatda {p.revert.count} ta qator bor edi.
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
                  Bu matn do'kon saytida mijozga ko'rinadi — o'zgarish darhol chiqadi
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
                  {busy ? 'Saqlanmoqda…' : dirty ? 'Saqlash' : "O'zgarish yo'q"}
                </Button>
              </div>
            </footer>
          </>
        )}
      </div>
    </div>
  ), document.body);
}
