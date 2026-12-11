/**
 * AI bilan afzallik yozish.
 *
 * Ish tartibi kalit so'zlardagi kabi ATAYLAB uch qadamli va o'rtadagi
 * qadam bazaga tegmaydi:
 *
 *   1. Kategoriyani tanlash va PROMPT yozish (kategoriya bo'yicha saqlanadi)
 *   2. Yugurtirish → natija ekranga oqim bilan chiqadi
 *   3. Ko'rib chiqib, TANLANGANINI saqlash
 *
 * Ko'rib chiqish qadami bu bo'limda YANADA muhim: afzallik matni mahsulot
 * kartasida MIJOZGA ko'rinadi. Yomon prompt kalit so'zda faqat qidiruvni
 * buzardi, bu yerda esa darhol vitrinaga chiqib ketadi.
 *
 * Shu sababli «Nechta» maydoni ham bor: avval 3–5 tada sinab, promptni
 * to'g'rilab, keyin butun kategoriyaga qo'yib yuborish arzon va tez.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Sparkles, Play, Square, Save, AlertTriangle, CheckCircle2,
  Loader2, Info, Check, X, Coins, Layers, FileText, ShieldOff, Lock,
} from 'lucide-react';
import { Button, Select, Input, Field, Badge, Notice, Spinner, Card, CardHead, EmptyState } from './ui/index.jsx';
import {
  getBenefitAiPrompt, saveBenefitAiPrompt, getBenefitAiPreview,
  benefitAiStreamUrl, applyAiBenefits, getBenefitAiSkip, saveBenefitAiSkip,
} from '../lib/api.js';
import { num, dateTime } from '../lib/format.js';

const ONLY = [
  { value: 'all', label: 'Kategoriyadagi hammasi' },
  { value: 'text', label: "Faqat ro'yxat emas, matn bo'lganlar" },
  { value: 'few', label: 'Faqat kam afzallikliar' },
  { value: 'empty', label: "Faqat umuman yo'qlar" },
  { value: 'untouched', label: 'Faqat hali tegilmaganlar' },
];

/** Bitta so'rovning taxminiy token sarfi — `src/config.js` dagi o'lchov. */
const TOKENS_PER_BATCH = 2600;

export default function BenefitAiPanel({ facets, onApplied }) {
  const [category, setCategory] = useState('');
  const [only, setOnly] = useState('text');
  const [limit, setLimit] = useState('5');

  const [prompt, setPrompt] = useState('');
  const [promptMeta, setPromptMeta] = useState(null);
  const [promptDirty, setPromptDirty] = useState(false);
  const [savingPrompt, setSavingPrompt] = useState(false);

  // ── AI TEGMAYDIGAN kategoriyalar ──
  //
  // Ro'yxat SERVERDA, diskda saqlanadi va KALIT SO'ZLARNIKIDAN ALOHIDA:
  // kalit so'zlari qo'lda yozilgan kategoriyaning afzalliklari ham qo'lda
  // yozilgan bo'lishi shart emas.
  const [skip, setSkip] = useState([]);
  const [skipDraft, setSkipDraft] = useState([]);
  const [skipMeta, setSkipMeta] = useState(null);
  const [skipOpen, setSkipOpen] = useState(false);
  const [savingSkip, setSavingSkip] = useState(false);

  const [preview, setPreview] = useState(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(null);
  const [results, setResults] = useState([]);
  const [err, setErr] = useState(null);
  const [applied, setApplied] = useState(null);
  const [saving, setSaving] = useState(false);
  const esRef = useRef(null);

  // Kategoriya almashsa — o'sha kategoriyaning prompti yuklanadi
  useEffect(() => {
    let alive = true;
    getBenefitAiPrompt(category)
      .then((d) => {
        if (!alive) return;
        setPrompt(d.prompt); setPromptMeta(d); setPromptDirty(false);
      })
      .catch((e) => setErr(e.message));
    return () => { alive = false; };
  }, [category]);

  useEffect(() => {
    let alive = true;
    getBenefitAiSkip()
      .then((d) => {
        if (!alive) return;
        setSkip(d.categories); setSkipDraft(d.categories); setSkipMeta(d);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // Nechta mahsulot qamrab olinishini oldindan ko'rsatamiz.
  // `skip` ham bog'liqlikda: ro'yxat o'zgarsa son darhol yangilanadi.
  useEffect(() => {
    let alive = true;
    getBenefitAiPreview({ category, only, limit: limit || 0 })
      .then((d) => { if (alive) setPreview(d); })
      .catch(() => { if (alive) setPreview(null); });
    return () => { alive = false; };
  }, [category, only, limit, skip]);

  useEffect(() => () => esRef.current?.close(), []);

  const stop = useCallback(() => {
    esRef.current?.close();
    esRef.current = null;
    setRunning(false);
  }, []);

  const savePromptNow = async () => {
    setSavingPrompt(true); setErr(null);
    try {
      const d = await saveBenefitAiPrompt(category, prompt);
      setPromptMeta(d); setPromptDirty(false);
    } catch (e) { setErr(e.message); }
    finally { setSavingPrompt(false); }
  };

  const run = async () => {
    setErr(null); setApplied(null); setResults([]); setProgress(null);

    // Prompt saqlanmagan bo'lsa avval saqlaymiz: server oqimda aynan
    // SAQLANGAN promptni ishlatadi (uzun matnni manzilga yozib bo'lmaydi).
    if (promptDirty) {
      try { await saveBenefitAiPrompt(category, prompt); setPromptDirty(false); }
      catch (e) { return setErr(e.message); }
    }

    setRunning(true);
    const es = new EventSource(benefitAiStreamUrl({ category, only, limit: limit || undefined }));
    esRef.current = es;

    es.addEventListener('start', (ev) => setProgress({ ...JSON.parse(ev.data), index: 0 }));

    es.addEventListener('batch', (ev) => {
      const b = JSON.parse(ev.data);
      setProgress((st) => ({ ...st, index: b.index, total: b.total, stats: b.stats }));
      if (b.results?.length) {
        // Sukut bo'yicha hammasi belgilangan — ko'pincha hammasi kerak,
        // keraksizini olib tashlash oson.
        setResults((prev) => [...prev, ...b.results.map((r) => ({ ...r, take: true }))]);
      }
      if (b.error) setErr((e) => e || `Ba'zi partiyalarda xato: ${b.error}`);
    });

    es.addEventListener('done', (ev) => {
      setProgress((st) => ({ ...st, stats: JSON.parse(ev.data).stats, finished: true }));
      stop();
    });

    es.addEventListener('fail', (ev) => { setErr(JSON.parse(ev.data).error); stop(); });

    es.onerror = () => { setErr((e) => e || 'Ulanish uzildi'); stop(); };
  };

  const toggle = (id) => setResults((prev) => prev.map((r) => (r.id === id ? { ...r, take: !r.take } : r)));
  const setAll = (take) => setResults((prev) => prev.map((r) => ({ ...r, take })));

  const chosen = results.filter((r) => r.take);

  const apply = async () => {
    setSaving(true); setErr(null);
    try {
      const r = await applyAiBenefits(chosen.map(({ id, benefits }) => ({ id, benefits })));
      setApplied(r);
      setResults([]);
      onApplied?.(r);
    } catch (e) { setErr(e.message); }
    finally { setSaving(false); }
  };

  const catLabel = facets?.categories.find((c) => c.value === category)?.label;

  const toggleSkip = (id) => setSkipDraft((prev) =>
    (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const skipDirty = skipDraft.length !== skip.length
    || skipDraft.some((id) => !skip.includes(id));

  const saveSkipNow = async () => {
    setSavingSkip(true); setErr(null);
    try {
      const d = await saveBenefitAiSkip(skipDraft);
      setSkip(d.categories); setSkipDraft(d.categories); setSkipMeta(d);
    } catch (e) { setErr(e.message); }
    finally { setSavingSkip(false); }
  };

  // Hozirgi tanlov chetlangan kategoriyaga tushdimi — ochiq aytiladi,
  // aks holda "nega hech narsa topilmadi" degan savol qolardi.
  const catBlocked = Boolean(category) && skip.includes(category);

  return (
    <div className="kwai">
      {/* ── 1-qadam: sozlash ── */}
      <Card>
        <CardHead
          icon={<Sparkles size={16} />} tone="ok"
          title="Kategoriyani tanlang va ko'rsatma yozing"
          sub="Ko'rsatma kategoriya bo'yicha saqlanadi — keyingi safar qaytadan yozish shart emas"
        />
        <div className="card-body kwai-setup">
          <div className="kwai-row">
            <Field label="Kategoriya"
                   hint={skip.length ? `${skip.length} ta kategoriya chetlangan` : null}>
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">Barcha kategoriyalar</option>
                {facets?.categories.map((c) => (
                  <option key={c.value} value={c.value}>
                    {skip.includes(c.value) ? '⛔ ' : ''}{c.label} ({c.count})
                  </option>
                ))}
              </Select>
            </Field>

            <Field label="Qaysi mahsulotlar" hint="sukut — ro'yxat o'rniga matn turganlar">
              <Select value={only} onChange={(e) => setOnly(e.target.value)}>
                {ONLY.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            </Field>

            <Field label="Nechta" hint="bo'sh — hammasi">
              <Input type="number" min="0" max="500" value={limit}
                     onChange={(e) => setLimit(e.target.value)} placeholder="hammasi" />
            </Field>
          </div>

          {/* ── AI tegmaydigan kategoriyalar ──
              HIMOYA ro'yxati, shuning uchun yopiq turadi va faqat ataylab
              ochiladi. Yopiq holatida ham nechtasi tanlangani ko'rinadi. */}
          <div className={`kwai-skip ${skipOpen ? 'is-open' : ''}`}>
            <button type="button" className="kwai-skip-head" onClick={() => setSkipOpen((v) => !v)}>
              <ShieldOff size={14} />
              <span className="grow">AI tegmaydigan kategoriyalar</span>
              {skip.length > 0 && <Badge tone="warn">{skip.length} ta</Badge>}
              <span className="kwai-skip-caret">{skipOpen ? '−' : '+'}</span>
            </button>

            {skipOpen && (
              <div className="kwai-skip-body">
                <p className="kwai-skip-note">
                  Belgilangan kategoriyalarga AI <b>umuman tegmaydi</b> — na «Barcha
                  kategoriyalar» yugurtirilganda, na o'sha kategoriya alohida
                  tanlanganda. Bu ro'yxat <b>faqat afzalliklarga</b> tegishli:
                  kalit so'zlar bo'limining o'z ro'yxati bor.
                </p>

                <div className="kwai-skip-list">
                  {facets?.categories.map((c) => {
                    const on = skipDraft.includes(c.value);
                    return (
                      <label key={c.value} className={`kwai-skip-item ${on ? 'is-on' : ''}`}>
                        <input type="checkbox" checked={on} onChange={() => toggleSkip(c.value)} />
                        <span className="kwai-skip-name">{c.label}</span>
                        <span className="mut">{c.count}</span>
                      </label>
                    );
                  })}
                </div>

                <div className="kwai-skip-actions">
                  <Button variant="primary" size="sm" icon={<Save size={14} />}
                          onClick={saveSkipNow} disabled={!skipDirty || savingSkip}>
                    {savingSkip ? 'Saqlanyapti…' : 'Saqlash'}
                  </Button>
                  {skipDirty && (
                    <Button size="sm" variant="ghost" onClick={() => setSkipDraft(skip)} disabled={savingSkip}>
                      Bekor
                    </Button>
                  )}
                  {!!skipDraft.length && (
                    <Button size="sm" variant="ghost" onClick={() => setSkipDraft([])} disabled={savingSkip}>
                      Hammasini bo'shatish
                    </Button>
                  )}
                  <span className="mut kwai-skip-meta">
                    {skipDirty ? "Saqlanmagan o'zgarish bor"
                      : skipMeta?.updatedAt ? `Saqlangan · ${dateTime(skipMeta.updatedAt)}`
                      : 'Hali hech narsa chetlanmagan'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {catBlocked && (
            <Notice tone="warn" icon={<Lock size={16} />}>
              <b>«{catLabel}»</b> chetlangan kategoriyalar ro'yxatida — AI unga
              tegmaydi. Yugurtirish uchun uni yuqoridagi ro'yxatdan olib tashlang.
            </Notice>
          )}

          <Field
            label="Ko'rsatma (prompt)"
            hint={promptMeta?.own
              ? `Shu kategoriya uchun saqlangan · ${dateTime(promptMeta.updatedAt)}`
              : promptMeta?.sample
                ? "Hozir NAMUNA ko'rsatilyapti — o'zingiznikini yozing va saqlang"
                : "Umumiy ko'rsatma ishlatilyapti"}
          >
            <textarea
              className="rv-textarea kwai-prompt"
              rows={12}
              value={prompt}
              onChange={(e) => { setPrompt(e.target.value); setPromptDirty(true); }}
              placeholder="Sen … afzalliklar ro'yxatini yozayapsan. Har qator …"
            />
          </Field>

          <div className="kwai-actions">
            <div className="kwai-est">
              {preview?.count > 0 ? (
                <>
                  <Badge tone="p"><Layers size={11} />{num(preview.count)} ta mahsulot</Badge>
                  <Badge tone="mut">{preview.batches} ta so'rov</Badge>
                  <Badge tone="mut"><Coins size={11} />~{num(preview.batches * TOKENS_PER_BATCH)} token</Badge>
                  <Badge tone="mut">{preview.models?.[0]}</Badge>
                  {preview.skipped > 0 && (
                    <Badge tone="warn"><ShieldOff size={11} />{num(preview.skipped)} ta chetlandi</Badge>
                  )}
                </>
              ) : (
                <span className="mut">
                  Bu shartlarga mos mahsulot yo'q
                  {preview?.skipped > 0 && ` — ${num(preview.skipped)} tasi chetlangan kategoriyada`}
                </span>
              )}
            </div>

            <div className="row gap-2">
              <Button size="sm" icon={<Save size={14} />} onClick={savePromptNow}
                      disabled={!promptDirty || savingPrompt}>
                {savingPrompt ? 'Saqlanmoqda…' : promptDirty ? "Ko'rsatmani saqlash" : 'Saqlangan'}
              </Button>
              {running ? (
                <Button variant="danger" icon={<Square size={14} />} onClick={stop}>To'xtatish</Button>
              ) : (
                <Button variant="primary" icon={<Play size={15} />} onClick={run}
                        disabled={!preview?.count || !prompt.trim()}>
                  Yozdirish
                </Button>
              )}
            </div>
          </div>

          <Notice tone="mut" icon={<Info size={15} />}>
            Bu matn do'kon saytida <b>mijozga ko'rinadi</b>. Avval <b>3–5 ta</b>da
            sinab ko'ring: promptni to'g'rilash arzon va tez bo'ladi. Natija
            yoqqach «Nechta» maydonini bo'shatib butun kategoriyaga qo'yib yuboring.
          </Notice>
        </div>
      </Card>

      {/* ── Jarayon ── */}
      {progress && (
        <Card>
          <div className="card-body tight kwai-progress">
            <div className="kwai-prog-top">
              {running ? <Spinner /> : <CheckCircle2 size={16} className="ok-ico" />}
              <span className="grow">
                {running
                  ? `Yozilmoqda — ${progress.index} / ${progress.total} so'rov`
                  : `Tugadi — ${progress.total} ta so'rov`}
              </span>
              {progress.stats && (
                <span className="kwai-prog-stats">
                  {progress.stats.ok} ta tayyor
                  {progress.stats.skipped > 0 && ` · ${progress.stats.skipped} o'tkazildi`}
                  {progress.stats.failed > 0 && ` · ${progress.stats.failed} xato`}
                  {' · '}{num(progress.stats.tokens)} token
                  {progress.stats.model && ` · ${progress.stats.model}`}
                </span>
              )}
            </div>
            <div className="kwai-bar">
              <i style={{ width: `${progress.total ? (progress.index / progress.total) * 100 : 0}%` }} />
            </div>
          </div>
        </Card>
      )}

      {err && <Notice tone="bad" icon={<AlertTriangle size={16} />}>{err}</Notice>}

      {applied && (
        <Notice tone="ok" icon={<CheckCircle2 size={16} />}>
          <b>{applied.saved.filter((s) => s.changed).length} ta mahsulot saqlandi.</b>
          {applied.saved.filter((s) => !s.changed).length > 0 &&
            ` ${applied.saved.filter((s) => !s.changed).length} tasida o'zgarish bo'lmadi.`}
          {applied.failed.length > 0 && ` ${applied.failed.length} tasida xato.`}
          {applied.skipped?.length > 0 && (
            <> <b>{applied.skipped.length} tasi saqlanmadi</b> — chetlangan
            kategoriyada ({[...new Set(applied.skipped.map((s) => s.category))].join(', ')}).</>
          )}
        </Notice>
      )}

      {/* ── 2-qadam: natijani ko'rib chiqish ── */}
      {results.length > 0 && (
        <Card>
          <CardHead
            icon={<FileText size={16} />} tone="ok"
            title={`Natija — ${results.length} ta mahsulot`}
            sub={`${chosen.length} tasi saqlashga belgilangan · bazaga hali yozilmadi`}
            action={
              <div className="row gap-2">
                <Button size="sm" onClick={() => setAll(true)}>Hammasi</Button>
                <Button size="sm" onClick={() => setAll(false)}>Hech biri</Button>
              </div>
            }
          />
          <div className="card-body tight kwai-results">
            {results.map((r) => (
              <div key={r.id} className={`kwai-item ${r.take ? '' : 'off'}`}>
                <button className={`kwai-check ${r.take ? 'on' : ''}`} onClick={() => toggle(r.id)}
                        aria-label={r.take ? 'Belgini olib tashlash' : 'Belgilash'}>
                  {r.take ? <Check size={13} /> : <X size={13} />}
                </button>
                <div className="kwai-item-main">
                  <div className="kwai-item-title">{r.title}</div>
                  {/* Eski va yangi YONMA-YON: afzallik uzun jumla bo'lgani
                      uchun kalit so'zlardagi chip ko'rinishi bu yerda
                      o'qilmasdi — har biri alohida qator bo'lib turadi. */}
                  <div className="bfai-cols">
                    <div className="bfai-col">
                      <span className="kwai-lbl">eski {r.before.length}</span>
                      {r.before.length
                        ? r.before.map((l, i) => <span key={i} className="bfai-line old">{l}</span>)
                        : <span className="kw-empty">yo'q edi</span>}
                    </div>
                    <div className="bfai-col">
                      <span className="kwai-lbl">yangi {r.benefits.length}</span>
                      {r.benefits.map((l, i) => <span key={i} className="bfai-line new">{l}</span>)}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="card-foot kwai-foot">
            <span className="rv-foot-hint">
              <AlertTriangle size={14} />
              Saqlansa eski afzalliklar ALMASHTIRILADI va saytda darhol ko'rinadi.
              Har birini keyin qaytarish mumkin.
            </span>
            <Button
              variant="primary"
              icon={saving ? <Loader2 size={15} className="spin" /> : <Save size={15} />}
              onClick={apply} disabled={!chosen.length || saving}
            >
              {saving ? 'Saqlanmoqda…' : `${chosen.length} tasini saqlash`}
            </Button>
          </div>
        </Card>
      )}

      {!results.length && !running && !progress && (
        <Card>
          <EmptyState icon={<Sparkles size={26} />} title="Natija bu yerda ko'rinadi">
            {catLabel ? `«${catLabel}» kategoriyasi tanlangan. ` : ''}
            Ko'rsatmani yozib «Yozdirish» tugmasini bosing — natija bazaga
            yozilmasdan oldin shu yerda ko'rinadi.
          </EmptyState>
        </Card>
      )}
    </div>
  );
}
