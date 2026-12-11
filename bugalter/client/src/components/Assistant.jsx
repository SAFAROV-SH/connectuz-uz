/**
 * AI yordamchi — o'ng pastdagi tugma va suhbat paneli.
 * Model raqamlarni panelning o'z API'sidan (shu foydalanuvchi huquqi bilan) o'qiydi;
 * har javob ostida qaysi hisobotlar o'qilgani ko'rsatiladi.
 */
import { Fragment, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Sparkles, X, Send, Loader2, RotateCcw } from 'lucide-react';
import { api } from '../lib/api.js';
import { usePeriod } from '../lib/period.jsx';
import { currentNav } from '../lib/nav.js';

const STORE = 'bg-ai-chat';
const SUGGEST = [
  'Bu oy sof foyda qanday shakllandi?',
  'Mavjud pul qayerdan olinyapti?',
  'Nega natija vaqtinchalik?',
  'Eng zararli buyurtmalar qaysilar?',
];
const PATH_LABEL = {
  '/dashboard': 'Dashboard', '/drill': 'Raqam tarkibi', '/reports/pnl': 'Foyda va zarar', '/reports/cashflow': 'Pul oqimi',
  '/reports/balances': 'Qoldiq va qarz', '/journal': 'Jurnal', '/orders': 'Buyurtmalar', '/couriers': 'Kuryerlar',
  '/delivery': 'Pochta', '/accounts': 'Pul hisoblari', '/partners': 'Hamkorlar', '/staff': 'Xodimlar', '/expenses': 'Xarajatlar',
  '/stock': 'Ombor', '/departments': 'Bo‘limlar', '/issues': 'Tekshirish kerak', '/periods': 'Hisob davrlari',
  '/settings': 'Sozlamalar', '/meta': 'Ma’lumotnoma',
};
const stepLabel = (s) => {
  const base = Object.keys(PATH_LABEL).find((k) => s.path === k || s.path?.startsWith(`${k}/`));
  const extra = s.query?.accounts || s.query?.q || s.query?.order || '';
  return `${PATH_LABEL[base] || s.path}${extra ? ` · ${extra}` : ''}`;
};

/* ——— Kichik markdown: sarlavha, ro'yxat, jadval, **qalin**, `kod` ——— */
function inline(text) {
  return String(text).split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, i) => {
    if (p.startsWith('**') && p.endsWith('**')) return <b key={i}>{p.slice(2, -2)}</b>;
    if (p.startsWith('`') && p.endsWith('`')) return <code key={i} className="rounded bg-page px-1 text-[11px]">{p.slice(1, -1)}</code>;
    return <Fragment key={i}>{p}</Fragment>;
  });
}
function Markdown({ text }) {
  const lines = text.split('\n'); const out = []; let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^\s*\|/.test(l)) {
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) { rows.push(lines[i]); i += 1; }
      const cells = rows.filter((r) => !/^\s*\|[\s:|-]+\|\s*$/.test(r)).map((r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
      const [head, ...body] = cells;
      out.push(
        <div key={i} className="my-2 overflow-x-auto">
          <table className="tbl"><thead><tr>{head.map((c, k) => <th key={k}>{inline(c)}</th>)}</tr></thead>
            <tbody>{body.map((r, k) => <tr key={k}>{r.map((c, n) => <td key={n} className={/^[−\-+]?[\d\s.,]+(so[‘'’]m)?$/.test(c.replace(/\*/g, '')) ? 'num' : ''}>{inline(c)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
      const ordered = /^\s*\d+\./.test(l); const items = [];
      while (i < lines.length && (/^\s*([-*]|\d+\.)\s+/.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
        if (/^\s*([-*]|\d+\.)\s+/.test(lines[i]) && !/^\s{3,}/.test(lines[i])) items.push(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ''));
        else items[items.length - 1] += `\n${lines[i].trim().replace(/^[-*]\s+/, '• ')}`;
        i += 1;
      }
      const Tag = ordered ? 'ol' : 'ul';
      out.push(<Tag key={i} className={`my-1.5 space-y-1 pl-5 ${ordered ? 'list-decimal' : 'list-disc'}`}>{items.map((t, k) => <li key={k} className="whitespace-pre-line">{inline(t)}</li>)}</Tag>);
      continue;
    }
    const h = l.match(/^#{1,4}\s+(.*)/);
    if (h) out.push(<div key={i} className="mb-1 mt-3 text-[13px] font-bold">{inline(h[1])}</div>);
    else if (l.trim()) out.push(<p key={i} className="my-1.5">{inline(l)}</p>);
    i += 1;
  }
  return <div className="text-[12.5px] leading-relaxed">{out}</div>;
}

export default function Assistant() {
  const loc = useLocation();
  const P = usePeriod();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState(() => { try { return JSON.parse(sessionStorage.getItem(STORE) || '[]'); } catch { return []; } });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const end = useRef(null);
  useEffect(() => { sessionStorage.setItem(STORE, JSON.stringify(msgs.slice(-30))); }, [msgs]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, busy, open]);

  const ask = async (q) => {
    const question = (q ?? text).trim();
    if (!question || busy) return;
    const next = [...msgs, { role: 'user', content: question }];
    setMsgs(next); setText(''); setBusy(true); setErr(null);
    try {
      const d = await api.post('/ai/chat', {
        messages: next.map(({ role, content }) => ({ role, content })),
        context: { page: currentNav(loc.pathname)?.label || loc.pathname, period: P?.period, from: P?.from, to: P?.to },
      });
      setMsgs([...next, { role: 'assistant', content: d.answer, steps: d.steps }]);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-primary fixed bottom-5 right-5 z-40 rounded-full px-4 shadow-lift" title="AI yordamchi">
        <Sparkles size={16} />AI yordamchi
      </button>
    );
  }
  return (
    <div className="card fixed bottom-5 right-5 z-40 flex h-[min(680px,calc(100vh-40px))] w-[min(460px,calc(100vw-24px))] flex-col shadow-lift max-[520px]:bottom-3 max-[520px]:right-3">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <span className="grid h-7 w-7 place-items-center rounded-lg bg-soft text-brand-600"><Sparkles size={15} /></span>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-bold">AI yordamchi</div>
          <div className="text-[11px] text-sub">Raqamlarni panel hisobotlaridan o‘qiydi · faqat ko‘radi</div>
        </div>
        {!!msgs.length && <button type="button" className="icon-btn" title="Yangi suhbat" onClick={() => { setMsgs([]); setErr(null); }}><RotateCcw size={14} /></button>}
        <button type="button" className="icon-btn" title="Yopish" onClick={() => setOpen(false)}><X size={16} /></button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {!msgs.length && (
          <div>
            <p className="mb-3 text-[12px] text-sub">Buxgalteriya bo‘yicha savol bering: raqam qayerdan kelgani, hisobot, nomuvofiqlik sababi. Javob tanlangan davr ({P?.label}) bo‘yicha.</p>
            <div className="flex flex-col gap-2">
              {SUGGEST.map((s) => <button key={s} type="button" className="btn justify-start text-left" onClick={() => ask(s)}>{s}</button>)}
            </div>
          </div>
        )}
        {msgs.map((m, i) => (m.role === 'user' ? (
          <div key={i} className="ml-8 rounded-lg bg-brand-600 px-3 py-2 text-[12.5px] text-white">{m.content}</div>
        ) : (
          <div key={i} className="mr-2">
            <Markdown text={m.content} />
            {!!m.steps?.length && (
              <div className="mt-2 flex flex-wrap gap-1">
                <span className="text-[10.5px] text-sub">Manbalar:</span>
                {m.steps.map((s, k) => <span key={k} className="chip bg-page text-sub">{stepLabel(s)}</span>)}
              </div>
            )}
          </div>
        )))}
        {busy && <div className="flex items-center gap-2 text-[12px] text-sub"><Loader2 size={14} className="animate-spin text-brand-600" />Hisobotlar o‘qilmoqda va tahlil qilinmoqda… (20–60 soniya)</div>}
        {err && <div className="notice text-bad">{err}</div>}
        <div ref={end} />
      </div>

      <form className="flex items-end gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); ask(); }}>
        <textarea className="field max-h-32 min-h-[40px] resize-none" rows={1} placeholder="Savolingizni yozing…" value={text} disabled={busy}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(); } }} />
        <button type="submit" className="btn-primary shrink-0 px-3" disabled={busy || !text.trim()} title="Yuborish"><Send size={15} /></button>
      </form>
    </div>
  );
}
