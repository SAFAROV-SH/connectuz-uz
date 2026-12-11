/**
 * Linklar — kuzatuv havolalari statistikasi.
 *
 * Manba: `getter` bazasidagi `refs` jadvali. Har bir qator — bitta kuzatuv
 * havolasi (`…/getter/index.php?r=<nom>`) va unga necha marta kirilgani.
 * Hisoblagichni o'sha PHP oshiradi, panel esa FAQAT O'QIYDI.
 *
 * Bu ko'rinish `getter/stat.php` ning aynan o'zini beradi — o'sha KPI'lar,
 * o'sha tartib (so'rovi ko'pi tepada, teng bo'lsa avval kelgani yuqorida)
 * va o'sha vaqt zonasi (Toshkent). Farqi: saralash, sahifalash va filtr
 * SERVERDA bajariladi, ya'ni jadval o'sib ketsa ham sahifa og'irlashmaydi.
 *
 * Filtrlar manzilga yoziladi — havolani ulashish va «orqaga» tugmasi
 * kutilganidek ishlaydi (analitika, sharhlar va kalit so'zlar sahifalaridagi kabi).
 *
 * Bo'limga keyinchalik boshqa ko'rinish qo'shilsa (masalan havola yasash),
 * u shu yerga `view` parametri bilan qo'shiladi — KeywordsPage dagi kabi.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search, X, RefreshCw, ChevronLeft, ChevronRight, ArrowUp, ArrowDown,
  MousePointerClick, Hash, Trophy, Clock, Copy, Check, Database, AlertTriangle,
} from 'lucide-react';
import { Button, Stat, EmptyState, Notice, Spinner } from '../components/ui/index.jsx';
import { getLinks } from '../lib/api.js';
import { num, tzTime, agoText } from '../lib/format.js';

/** Jadval ustunlari. `sort` — serverdagi saralash kaliti (yo'q bo'lsa saralanmaydi). */
const COLUMNS = [
  { key: 'ref',     label: 'Nom',      sort: 'ref' },
  { key: 'count',   label: "So'rov",   sort: 'count',   num: true },
  { key: 'share',   label: 'Ulush',                     cls: 'col-share' },
  { key: 'firstAt', label: 'Birinchi', sort: 'firstAt', cls: 'col-date first' },
  { key: 'lastAt',  label: 'Oxirgi',   sort: 'lastAt',  cls: 'col-date' },
];

export default function LinksPage() {
  const [params, setParams] = useSearchParams();

  const [data, setData] = useState(null);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  const [q, setQ] = useState(params.get('q') || '');
  const qRef = useRef(q);

  const page = Number(params.get('page')) || 1;
  const filters = useMemo(() => ({
    q: params.get('q') || '',
    sortKey: params.get('sortKey') || '',
    sortDir: params.get('sortDir') || '',
  }), [params]);

  const patch = useCallback((next, { keepPage = false } = {}) => {
    setParams((prev) => {
      const p = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(next)) {
        if (v === '' || v == null) p.delete(k); else p.set(k, String(v));
      }
      if (!keepPage && !('page' in next)) p.delete('page');
      return p;
    }, { replace: true });
  }, [setParams]);

  // Qidiruv maydoni — har harfda so'rov ketmasin
  useEffect(() => {
    qRef.current = q;
    const t = setTimeout(() => {
      if (qRef.current !== (params.get('q') || '')) patch({ q: qRef.current });
    }, 400);
    return () => clearTimeout(t);
  }, [q]);   // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback((opts = {}) => {
    let alive = true;
    if (!opts.quiet) setLoading(true);
    getLinks({ page, ...filters })
      .then((d) => { if (alive) { setData(d.data); setOverview(d.overview); setErr(null); } })
      .catch((e) => { if (alive) { setErr(e.message); if (!opts.quiet) setData(null); } })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [page, filters]);

  useEffect(() => load(), [load]);

  const onRefresh = async () => {
    setBusy(true);
    try {
      const d = await getLinks({ page, ...filters });
      setData(d.data); setOverview(d.overview); setErr(null);
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  // Baza umuman ochilmadi — sabab va qaytadan urinish
  if (err && !data) return <ConnectionError error={err} onRetry={() => load()} />;

  const sort = (key) => patch({
    sortKey: key,
    // Bir ustunga qayta bosilsa yo'nalish almashadi. Birinchi bosishda
    // matn A→Z, raqam va sana esa kattadan kichikka — kutilgani shu.
    sortDir: data?.sortKey === key && data?.sortDir === 'desc' ? 'asc'
      : data?.sortKey === key ? 'desc'
      : (key === 'ref' ? 'asc' : 'desc'),
  });

  return (
    <div className="links-page">
      <Kpi o={overview} />

      <div className="filter-bar">
        <div className="search-input sm">
          <Search size={15} className="mut" />
          <input value={q} onChange={(e) => setQ(e.target.value)} type="search"
                 placeholder="Havola nomi bo'yicha qidirish" autoComplete="off" />
          {q && <button type="button" className="search-clear" onClick={() => setQ('')}><X size={13} /></button>}
        </div>

        <span className="grow" />

        {filters.q && (
          <Button variant="default" size="sm" icon={<X size={13} />}
                  onClick={() => { setQ(''); patch({ q: '' }); }}>
            Tozalash
          </Button>
        )}
        <Button variant="default" size="sm" onClick={onRefresh} disabled={busy}
                icon={busy ? <Spinner className="sm" /> : <RefreshCw size={13} />}
                title="Bazadan qaytadan o'qish">
          Yangilash
        </Button>
      </div>

      {/* Ulanish uzilgan, lekin eski ma'lumot ekranda — uni olib tashlamaymiz,
          faqat ogohlantiramiz. */}
      {err && data && (
        <Notice tone="bad" icon={<AlertTriangle size={16} />}>
          Yangilash muvaffaqiyatsiz: {err}
        </Notice>
      )}

      {loading && !data ? <TableSkeleton />
        : !data ? null
        : !data.rows.length ? (
          <EmptyState icon={<Search size={26} />}
                      title={filters.q ? 'Bu nomga mos havola yo\'q' : 'Hali birorta so\'rov kelmagan'}>
            {filters.q
              ? 'Qidiruv so\'zini qisqartirib ko\'ring.'
              : 'Kuzatuv havolasi ochilishi bilan u shu yerda paydo bo\'ladi.'}
          </EmptyState>
        ) : (
          <>
            <div className="table-head-row">
              <div>
                <b>Kuzatuv havolalari</b>
                <span className="mut"> — so'rovlar soni bo'yicha</span>
              </div>
              <span className="mut">
                {num(data.total)} ta havola · {data.pageSize} tadan · {data.page}/{data.pages}-sahifa
              </span>
            </div>

            <LinksTable data={data} loading={loading} onSort={sort} />

            <Pager page={data.page} pages={data.pages}
                   onGo={(p) => patch({ page: p }, { keepPage: true })} />
          </>
        )}
    </div>
  );
}

/* ── Umumiy ko'rsatkichlar ──────────────────────────────────────── */
//
// To'rttasi ham `getter/stat.php` dagi kartalar bilan bir xil — panelda
// va o'sha sahifada bir xil raqam ko'rinsin.
function Kpi({ o }) {
  if (!o) {
    return <div className="stat-grid">{Array.from({ length: 4 }, (_, i) =>
      <div className="stat" key={i}><div className="skeleton" style={{ height: 44 }} /></div>)}</div>;
  }
  return (
    <div className="stat-grid links-kpi">
      <Stat accent tone="p" icon={<MousePointerClick size={14} />} label="Jami so'rov"
            value={num(o.total)} note="barcha havolalar bo'yicha" />
      <Stat tone="info" icon={<Hash size={14} />} label="Havolalar" value={num(o.refs)}
            note={o.firstAt ? `kuzatuv ${tzTime(o.firstAt).slice(0, 10)} dan` : 'noyob nom soni'} />
      <Stat tone="gold" icon={<Trophy size={14} />} label="Yetakchi"
            value={o.top ? o.top.ref : '—'}
            note={o.top ? `${num(o.top.count)} ta so'rov · o'rtacha ${num(o.avg)}` : "hali ma'lumot yo'q"} />
      <Stat tone="ok" icon={<Clock size={14} />} label="Oxirgi so'rov"
            value={o.lastAt ? agoText(o.lastAt) : '—'}
            note={o.lastAt ? `${tzTime(o.lastAt)} (Toshkent)` : ''} />
    </div>
  );
}

/* ── Jadval ─────────────────────────────────────────────────────── */
function LinksTable({ data, loading, onSort }) {
  return (
    <div className={`table-wrap ${loading ? 'is-loading' : ''}`}>
      <table className="data links-table">
        <thead>
          <tr>
            <th className="col-n">#</th>
            {COLUMNS.map((c) => {
              const active = data.sortKey === c.sort;
              return (
                <th key={c.key}
                    className={`${c.num ? 'col-num' : ''} ${c.cls || ''} ${c.sort ? 'sortable' : ''}`}
                    onClick={c.sort ? () => onSort(c.sort) : undefined}
                    aria-sort={active ? (data.sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
                    title={c.sort ? 'Saralash uchun bosing' : undefined}>
                  {c.label}
                  {active && (data.sortDir === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
                </th>
              );
            })}
            <th className="col-copy"><span className="sr-only">Havoladan nusxa olish</span></th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((r) => (
            <tr key={r.ref} data-rank={r.rank}>
              <td className="col-n rank">{r.rank}</td>
              <td className="col-ref">
                <span className="ref-name" title={r.ref}>{r.ref}</span>
                <span className="ref-url" title={r.url}>?r={r.ref}</span>
              </td>
              <td className="col-num count">{num(r.count)}</td>
              <td className="col-share">
                <div className="ref-bar"><span style={{ width: `${r.bar}%` }} /></div>
                <div className="ref-share">{r.share}%</div>
              </td>
              <td className="col-date first"><b>{tzTime(r.firstAt)}</b></td>
              <td className="col-date">
                <b>{tzTime(r.lastAt)}</b>
                <span className="mut">{agoText(r.lastAt)}</span>
              </td>
              <td className="col-copy"><CopyButton url={r.url} /></td>
            </tr>
          ))}
        </tbody>
        {/* Jamlanma — joriy sahifa emas, butun natija bo'yicha (panelning
            boshqa jadvallaridagi kabi). */}
        <tfoot>
          <tr>
            <td className="col-n" />
            <td className="col-ref"><b>Jami — {num(data.total)} ta havola</b></td>
            <td className="col-num count"><b>{num(data.filteredCount)}</b></td>
            <td className="col-share" />
            <td className="col-date first" />
            <td className="col-date" />
            <td className="col-copy" />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/* ── Havoladan nusxa olish ──────────────────────────────────────── */
//
// Nom manzilda kodlangan holda turadi (`?r=Yangi%20yil`), shuning uchun
// uni qo'lda yozib olish xatoga olib kelardi — to'liq manzil beriladi.
function CopyButton({ url }) {
  const [done, setDone] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard API yo'q yoki rad etildi — eski usul bilan
      const el = document.createElement('textarea');
      el.value = url;
      el.setAttribute('readonly', '');
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      try { document.execCommand('copy'); } catch { /* qo'ldan kelmadi */ }
      document.body.removeChild(el);
    }
    setDone(true);
    setTimeout(() => setDone(false), 1400);
  };

  return (
    <button type="button" className={`ref-copy ${done ? 'done' : ''}`} onClick={copy}
            title={done ? 'Nusxa olindi' : url} aria-label="Havoladan nusxa olish">
      {done ? <Check size={13} /> : <Copy size={13} />}
    </button>
  );
}

/* ── Sahifalash ─────────────────────────────────────────────────── */
function Pager({ page, pages, onGo }) {
  if (pages <= 1) return null;

  const win = [];
  const from = Math.max(1, Math.min(page - 2, pages - 4));
  const to = Math.min(pages, Math.max(page + 2, 5));
  for (let i = from; i <= to; i++) win.push(i);

  return (
    <nav className="pager" aria-label="Sahifalash">
      <Button variant="default" size="sm" disabled={page <= 1} onClick={() => onGo(page - 1)}
              icon={<ChevronLeft size={14} />}>Oldingi</Button>
      {from > 1 && (<>
        <button className="pg" onClick={() => onGo(1)}>1</button>
        {from > 2 && <span className="pg-gap">…</span>}
      </>)}
      {win.map((p) => (
        <button key={p} className={`pg ${p === page ? 'on' : ''}`} onClick={() => onGo(p)}>{p}</button>
      ))}
      {to < pages && (<>
        {to < pages - 1 && <span className="pg-gap">…</span>}
        <button className="pg" onClick={() => onGo(pages)}>{pages}</button>
      </>)}
      <Button variant="default" size="sm" disabled={page >= pages} onClick={() => onGo(page + 1)}>
        Keyingi <ChevronRight size={14} />
      </Button>
    </nav>
  );
}

/* ── Ulanish xatosi ─────────────────────────────────────────────── */
function ConnectionError({ error, onRetry }) {
  return (
    <EmptyState icon={<Database size={26} />} title="Getter bazasiga ulanib bo'lmadi">
      <p className="mut" style={{ marginBottom: 12 }}>{error}</p>
      <p className="mut" style={{ fontSize: 12.5 }}>
        Hisoblagich shu serverdagi MySQL <code>getter</code> bazasida.
        Panel unga faqat o'qish uchun ulanadi — statistika ko'rinmasa ham
        havolalarning o'zi ishlayveradi.
      </p>
      <Button variant="primary" onClick={onRetry} icon={<RefreshCw size={14} />}
              style={{ marginTop: 14 }}>Qaytadan urinish</Button>
    </EmptyState>
  );
}

function TableSkeleton() {
  return (
    <div className="table-wrap">
      <table className="data links-table">
        <tbody>
          {Array.from({ length: 8 }, (_, i) => (
            <tr key={i}><td colSpan={7}><div className="skeleton" style={{ height: 34 }} /></td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
