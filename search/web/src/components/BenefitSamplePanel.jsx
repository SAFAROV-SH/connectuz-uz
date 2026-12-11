/**
 * Namuna — mahsulot NOMIDAN karta matnini yozdirish.
 *
 * ── Bu bo'limchaning o'rni ───────────────────────────────────────
 *
 * «Ro'yxat» va «AI bilan yozdirish» bazadagi mahsulotni tuzatadi.
 * Bu yerda mahsulot HALI YO'Q: xodim yangi tovar qo'shayotganda uning
 * nomidan boshqa hech narsa bo'lmaydi («Hk-5 Pro»). Shu nomdan
 * kartaning uchala matni birdan yoziladi va NUSXA OLINADI — keyin
 * do'kon admin panelidagi maydonlarga qo'yiladi.
 *
 * Shu sababli bu yerda «saqlash» tugmasi ATAYLAB YO'Q: bu bo'limcha
 * bazaga umuman tegmaydi va tegishi ham kerak emas.
 *
 * ── Nima ko'rsatiladi ────────────────────────────────────────────
 *
 * Natijadan oldin AI nimani topganini aytadi (`identified`, `sources`)
 * va nimaga ishonchi komil emasligini (`confidence`, `notes`). Bu
 * bezak emas: model «Hk-5 Pro» ni boshqa mahsulot deb o'ylagan bo'lsa,
 * matnning o'zi mukammal ko'rinadi va xato faqat shu qatordan bilinadi.
 */
import { useEffect, useRef, useState } from 'react';
import {
  Wand2, Search, Play, Square, Copy, Check, AlertTriangle, Globe, Info,
  Sparkles, Tag, ListChecks, FileText, Loader2, ShieldCheck, X,
} from 'lucide-react';
import { Button, Card, CardHead, Badge, Notice, EmptyState, Field } from './ui/index.jsx';
import { benefitSampleUrl } from '../lib/api.js';

/**
 * Matnni buferga oladi.
 *
 * `navigator.clipboard` faqat xavfsiz kontekstda (HTTPS) ishlaydi va
 * foydalanuvchi rad etishi mumkin — shuning uchun eski usul zaxirada
 * qoladi (LinksPage dagi «nusxa olish» tugmasidagi kabi).
 */
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { /* qo'ldan kelmadi */ }
    document.body.removeChild(el);
    return ok;
  }
}

/** Nusxa olish tugmasi — bosilgach 1.4 soniya «olindi» bo'lib turadi. */
function CopyBtn({ text, label = 'Nusxa olish', size = 'sm' }) {
  const [done, setDone] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <Button
      size={size}
      variant={done ? 'primary' : 'default'}
      icon={done ? <Check size={14} /> : <Copy size={14} />}
      disabled={!text}
      onClick={async () => {
        if (!(await copyText(text))) return;
        setDone(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setDone(false), 1400);
      }}
    >
      {done ? 'Olindi' : label}
    </Button>
  );
}

const CONF = {
  high:   { tone: 'ok',   text: 'mahsulot aniq topildi' },
  medium: { tone: 'warn', text: "o'xshashi topildi — tekshiring" },
  low:    { tone: 'bad',  text: 'mahsulot aniqlanmadi' },
};

export default function BenefitSamplePanel() {
  const [q, setQ] = useState('');
  const [web, setWeb] = useState(true);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [err, setErr] = useState(null);
  // O'tgan soniyalar — javob 60 soniyagacha cho'zilishi mumkin va jim
  // turgan spinner «osilib qoldi» degan taassurot berardi.
  const [secs, setSecs] = useState(0);

  const esRef = useRef(null);
  const tickRef = useRef(null);

  const stop = () => {
    esRef.current?.close();
    esRef.current = null;
    clearInterval(tickRef.current);
    setRunning(false);
  };
  useEffect(() => stop, []);   // sahifa almashsa oqim yopiladi

  const run = () => {
    const query = q.trim();
    if (!query || running) return;

    stop();
    setErr(null);
    setResult(null);
    setSecs(0);
    setRunning(true);
    tickRef.current = setInterval(() => setSecs((s) => s + 1), 1000);

    const es = new EventSource(benefitSampleUrl({ q: query, web: web ? undefined : '0' }));
    esRef.current = es;

    es.addEventListener('done', (ev) => { setResult(JSON.parse(ev.data)); stop(); });
    es.addEventListener('fail', (ev) => { setErr(JSON.parse(ev.data).error); stop(); });
    es.onerror = () => { setErr((e) => e || 'Ulanish uzildi'); stop(); };
  };

  // Uchala matn birdan — do'kon admin panelida ular ketma-ket
  // to'ldiriladi, shuning uchun sarlavhalar bilan beriladi.
  const allText = result && [
    `NOM:\n${result.title}`,
    `AFZALLIKLAR:\n${result.benefits.join('\n')}`,
    `BATAFSIL TAVSIF:\n${result.about}`,
  ].join('\n\n');

  const conf = result ? CONF[result.confidence] || CONF.medium : null;

  return (
    <div className="kwai bfs">
      <Card>
        <CardHead
          icon={<Wand2 size={16} />} tone="p"
          title="Mahsulot nomidan karta matnini yozdirish"
          sub="nom · afzalliklar · batafsil tavsif — bazaga yozilmaydi, nusxa olinadi"
        />
        <div className="card-body kwai-setup">
          <Field
            label="Mahsulot nomi"
            hint="Qanday bilsangiz shunday yozing — brend, model yoki qisqa nom yetadi"
          >
            <div className="bfs-ask">
              <div className="search-input">
                <Search size={16} />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') run(); }}
                  placeholder="Hk-5 Pro · iPhone orginal kabel 1m · WIWU T29 quloqchin"
                  maxLength={200}
                  autoFocus
                />
                {q && (
                  <button className="search-clear" onClick={() => setQ('')} aria-label="Tozalash">
                    <X size={14} />
                  </button>
                )}
              </div>
              {running ? (
                <Button variant="danger" icon={<Square size={15} />} onClick={stop}>
                  To'xtatish
                </Button>
              ) : (
                <Button variant="primary" icon={<Play size={15} />} onClick={run} disabled={!q.trim()}>
                  Yozdirish
                </Button>
              )}
            </div>
          </Field>

          {/* Internetdan qidirish — tizimda yagona joy, shuning uchun
              yoqib-o'chirish ochiq turadi. O'chirilsa model faqat o'z
              bilimidan yozadi: tezroq, lekin xususiyatlar taxminiy. */}
          <label className={`bfs-web ${web ? 'is-on' : ''}`}>
            <input type="checkbox" checked={web} onChange={(e) => setWeb(e.target.checked)}
                   disabled={running} />
            <Globe size={15} />
            <span className="grow">
              <b>Internetdan tekshirish</b>
              <i>
                {web
                  ? "ishlab chiqaruvchi sayti va yirik marketpleyslardan ma'lumot olinadi — sekinroq, lekin aniq"
                  : "model faqat o'z bilimidan yozadi — tezroq, lekin xususiyatlar taxminiy bo'ladi"}
              </i>
            </span>
          </label>

          <Notice tone="mut" icon={<Info size={15} />}>
            Matn <b>katalog uslubida</b> yoziladi: nom ~60 belgi, 5–6 ta afzallik
            qatori, tavsif esa <code>Mos qurilmalar</code> · <code>Afzalliklari</code> ·
            <code> Komplekt</code> bo'limlari bilan. AI topa olmagan ko'rsatkichni
            (quvvat, sig'im, uzunlik) <b>o'ylab topmaydi</b> — pastda nimani
            topmaganini aytadi.
          </Notice>
        </div>
      </Card>

      {running && (
        <Card>
          <div className="card-body tight bfs-run">
            <Loader2 size={17} className="spin" />
            <span className="grow">
              {web ? "Internetdan qidirilmoqda va matn yozilmoqda…" : 'Matn yozilmoqda…'}
            </span>
            <span className="bfs-secs">{secs} s</span>
          </div>
        </Card>
      )}

      {err && <Notice tone="bad" icon={<AlertTriangle size={16} />}>{err}</Notice>}

      {result && (
        <>
          {/* ── AI nimani topgani ──
              Matndan OLDIN turadi: model boshqa mahsulotni tasvirlagan
              bo'lsa, buni faqat shu qatordan bilib olish mumkin. */}
          <Card>
            <div className="card-body tight bfs-found">
              <div className="bfs-found-top">
                <ShieldCheck size={16} className={`bfs-conf-ico ${conf.tone}`} />
                <span className="grow">
                  <b>{result.identified || result.query}</b>
                  <i>{conf.text}</i>
                </span>
                <Badge tone={conf.tone}>{result.confidence}</Badge>
              </div>

              {result.sources.length > 0 && (
                <div className="bfs-src">
                  <span className="kwai-lbl">manba</span>
                  {result.sources.map((s, i) => <span key={i} className="bfs-src-i">{s}</span>)}
                </div>
              )}

              {result.notes && (
                <p className="bfs-notes"><Info size={13} /> {result.notes}</p>
              )}

              {result.warnings.length > 0 && (
                <div className="bfs-warn">
                  {result.warnings.map((w, i) => (
                    <span key={i} className="bfs-warn-i"><AlertTriangle size={12} />{w}</span>
                  ))}
                </div>
              )}

              <div className="bfs-meta">
                <Badge tone="mut">{result.meta.model}</Badge>
                <Badge tone="mut">{Math.round(result.meta.ms / 100) / 10} s</Badge>
                <Badge tone="mut">{result.meta.tokens} token</Badge>
                {result.meta.webSearch && <Badge tone="info"><Globe size={11} />internet</Badge>}
                <span className="grow" />
                <CopyBtn text={allText} label="Hammasini nusxalash" />
              </div>
            </div>
          </Card>

          {/* ── 1. Nom ── */}
          <Card>
            <CardHead
              icon={<Tag size={16} />} tone="p" title="Nom"
              sub={`${result.title.length} belgi · katalogda o'rtacha 62`}
              action={<CopyBtn text={result.title} />}
            />
            <div className="card-body tight">
              <div className="bfs-title">{result.title}</div>
            </div>
          </Card>

          {/* ── 2. Afzalliklar ──
              Bu aynan `description` maydoniga tushadigan matn, shuning
              uchun nusxa olishda qatorlar `\n` bilan ajratiladi. */}
          <Card>
            <CardHead
              icon={<ListChecks size={16} />} tone="ok" title="Afzalliklar"
              sub={`${result.benefits.length} ta qator · mahsulot kartasidagi ro'yxat (description)`}
              action={<CopyBtn text={result.benefits.join('\n')} />}
            />
            <div className="card-body tight bfs-lines">
              {result.benefits.length
                ? result.benefits.map((l, i) => (
                  <span key={i} className="bfs-line">{l}<i>{l.length}</i></span>
                ))
                : <span className="kw-empty">afzallik yozilmadi</span>}
            </div>
          </Card>

          {/* ── 3. Batafsil tavsif ── */}
          <Card>
            <CardHead
              icon={<FileText size={16} />} tone="info" title="Batafsil tavsif"
              sub={`${result.about.length} belgi · uzun tavsif maydoni (about)`}
              action={<CopyBtn text={result.about} />}
            />
            <div className="card-body tight">
              <div className="bfs-about">{result.about}</div>
            </div>
          </Card>
        </>
      )}

      {!result && !running && !err && (
        <Card>
          <EmptyState icon={<Sparkles size={26} />} title="Natija shu yerda ko'rinadi">
            Mahsulot nomini yozing — AI uni internetdan topib, katalog uslubidagi
            nom, afzalliklar ro'yxati va batafsil tavsif yozib beradi. Har birini
            alohida nusxalab olasiz.
          </EmptyState>
        </Card>
      )}
    </div>
  );
}
