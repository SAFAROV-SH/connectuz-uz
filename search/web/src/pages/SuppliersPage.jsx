/**
 * Yetkazib beruvchilarimiz — hamkorlar tahlili.
 *
 * Hamkor = do'kon bazasidagi `locations` hujjati: har bir mahsulotda
 * `location` bor va u mahsulot qaysi hamkordan kelishini bildiradi.
 * Tahlil (mahsulot, brend, qoldiq, sotuv) bazadan FAQAT O'QILADI.
 * Telefon, mas'ul shaxs, manzil kabi karta ma'lumotlari esa panel
 * serveridagi faylda saqlanadi — do'kon bazasiga yozilmaydi.
 *
 * Uch ko'rinish (`?view=`): hamkorlar · brendlar · muammolar.
 * Filtr va ochiq hamkor manzilga yoziladi (`?id=`) — havolani ulashsa
 * aynan o'sha karta ochiladi.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Search, X, RefreshCw, Truck, Package, Tags, ShoppingBag, ClipboardCheck, Phone,
  MapPin, AlertTriangle, ArrowUp, ArrowDown, Database, GitMerge, ChevronRight,
} from 'lucide-react';
import { Button, Stat, EmptyState, Notice, Spinner, Badge } from '../components/ui/index.jsx';
import SupplierModal from '../components/SupplierModal.jsx';
import { getSuppliers } from '../lib/api.js';
import { num, agoText } from '../lib/format.js';
import { STATUS, short } from '../lib/suppliers.js';

const COLUMNS = [
  { key: 'name',         label: 'Hamkor' },
  { key: 'products',     label: 'Mahsulot',  num: true },
  { key: 'brandCount',   label: 'Brendlar' },
  { key: 'stockValue',   label: 'Qoldiq qiymati', num: true },
  { key: 'sold',         label: 'Sotildi',   num: true },
  { key: 'views',        label: "Ko'rish",   num: true },
  { key: 'completeness', label: 'Karta',     num: true },
];

export default function SuppliersPage() {
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);

  const view = ['brands', 'issues'].includes(params.get('view')) ? params.get('view') : 'list';
  const q = params.get('q') || '';
  const status = params.get('status') || 'working';
  const sortKey = params.get('sort') || 'products';
  const sortDir = params.get('dir') || 'desc';
  const openId = params.get('id');

  const patch = useCallback((next) => setParams((prev) => {
    const p = new URLSearchParams(prev);
    for (const [k, v] of Object.entries(next)) (v === '' || v == null) ? p.delete(k) : p.set(k, String(v));
    return p;
  }, { replace: true }), [setParams]);

  const load = useCallback(async (fresh = false) => {
    setBusy(true);
    try { const d = await getSuppliers(fresh); setData(d); setErr(null); }
    catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const rows = useMemo(() => {
    if (!data) return [];
    const needle = q.trim().toLowerCase();
    const list = data.rows.filter((r) =>
      (status === 'all' || (status === 'working' ? r.status !== 'archived' : r.status === status))
      && (!needle || [r.name, r.dbName, r.address, r.card.landmark, r.card.contactName, ...r.card.phones,
        ...r.brands.map((b) => b.title), ...r.members.map((m) => m.name)]
        .some((s) => s && String(s).toLowerCase().includes(needle))));
    const dir = sortDir === 'asc' ? 1 : -1;
    return list.sort((a, b) => (sortKey === 'name'
      ? a.name.localeCompare(b.name) * dir
      : ((a[sortKey] ?? -1) - (b[sortKey] ?? -1)) * dir));
  }, [data, q, status, sortKey, sortDir]);

  if (err && !data) {
    return (
      <EmptyState icon={<Database size={26} />} title="Do'kon bazasiga ulanib bo'lmadi">
        <p className="mut" style={{ marginBottom: 12 }}>{err}</p>
        <Button variant="primary" onClick={() => load()} icon={<RefreshCw size={14} />}>Qaytadan urinish</Button>
      </EmptyState>
    );
  }

  const o = data?.overview;
  const issueCount = data ? data.rows.filter((r) => r.status !== 'archived').reduce((s, r) => s + r.issues.length, 0) : 0;
  const sort = (key) => patch({
    sort: key,
    dir: sortKey === key ? (sortDir === 'asc' ? 'desc' : 'asc') : (key === 'name' ? 'asc' : 'desc'),
  });

  return (
    <div className="sp-page">
      <Kpi o={o} />

      <div className="filter-bar">
        <div className="segment">
          <button className={view === 'list' ? 'on brand' : ''} onClick={() => patch({ view: '' })}>
            <Truck size={14} /> Hamkorlar
          </button>
          <button className={view === 'brands' ? 'on brand' : ''} onClick={() => patch({ view: 'brands' })}>
            <Tags size={14} /> Brendlar
          </button>
          <button className={view === 'issues' ? 'on brand' : ''} onClick={() => patch({ view: 'issues' })}>
            <AlertTriangle size={14} /> Muammolar {issueCount > 0 && <span className="sp-count">{issueCount}</span>}
          </button>
        </div>

        <div className="search-input sm">
          <Search size={15} className="mut" />
          <input value={q} onChange={(e) => patch({ q: e.target.value })} type="search"
                 placeholder={view === 'brands' ? 'Brend yoki hamkor' : 'Nom, telefon, brend, manzil'} autoComplete="off" />
          {q && <button type="button" className="search-clear" onClick={() => patch({ q: '' })}><X size={13} /></button>}
        </div>

        {view === 'list' && (
          <select className="sp-select" value={status} onChange={(e) => patch({ status: e.target.value === 'working' ? '' : e.target.value })}>
            <option value="working">Arxivdan tashqari</option>
            <option value="active">Faqat faol</option>
            <option value="paused">To'xtatilgan</option>
            <option value="archived">Arxiv</option>
            <option value="all">Hammasi</option>
          </select>
        )}

        <span className="grow" />
        <Button variant="default" size="sm" onClick={() => load(true)} disabled={busy}
                icon={busy ? <Spinner className="sm" /> : <RefreshCw size={13} />} title="Bazadan qaytadan o'qish">
          Yangilash
        </Button>
      </div>

      {err && data && <Notice tone="bad" icon={<AlertTriangle size={16} />}>Yangilash muvaffaqiyatsiz: {err}</Notice>}

      {!data ? <div className="table-wrap"><div className="skeleton" style={{ height: 320 }} /></div>
        : view === 'brands' ? <BrandsView brands={data.brands} q={q} onOpen={(id) => patch({ id })} dup={o.dupBrands} />
        : view === 'issues' ? <IssuesView rows={data.rows} o={o} onOpen={(id) => patch({ id })} />
        : !rows.length ? (
          <EmptyState icon={<Search size={26} />} title="Mos hamkor topilmadi">Qidiruv yoki holat filtrini o'zgartirib ko'ring.</EmptyState>
        ) : (
          <SuppliersTable rows={rows} total={o.products} sortKey={sortKey} sortDir={sortDir}
                          onSort={sort} onOpen={(id) => patch({ id })} />
        )}

      {data && (
        <p className="sp-foot mut">
          Tahlil do'kon bazasidan o'qiladi ({agoText(data.cachedAt)} yangilangan). Telefon, manzil va boshqa
          karta ma'lumotlari panel serverida saqlanadi — do'kon bazasi o'zgartirilmaydi.
        </p>
      )}

      {openId && (
        <SupplierModal id={openId} onClose={() => patch({ id: '' })}
                       onSaved={() => load()} onOpen={(id) => patch({ id })} />
      )}
    </div>
  );
}

/* ── KPI ────────────────────────────────────────────────────────── */
function Kpi({ o }) {
  if (!o) {
    return <div className="stat-grid">{Array.from({ length: 5 }, (_, i) =>
      <div className="stat" key={i}><div className="skeleton" style={{ height: 44 }} /></div>)}</div>;
  }
  return (
    <div className="stat-grid sp-kpi">
      <Stat accent tone="p" icon={<Truck size={14} />} label="Hamkorlar" value={num(o.suppliers)}
            note={`${o.active} tasi faol sotuvda · bazada ${o.locations} ta nuqta`} />
      <Stat tone="info" icon={<Package size={14} />} label="Mahsulotlar" value={num(o.products)}
            note={o.top ? `eng ko'pi: ${o.top.name} (${o.top.share}%)` : ''} />
      <Stat tone="gold" icon={<Tags size={14} />} label="Brendlar" value={num(o.brands)}
            note={`${o.exclusiveBrands} tasi bitta hamkordan · ${o.sharedBrands} tasi bir nechtadan`} />
      <Stat tone="ok" icon={<ShoppingBag size={14} />} label="Sotildi (yetkazilgan)" value={`${num(o.sold)} dona`}
            note={`${short(o.soldSum)} so'm · qoldiq ${short(o.stockValue)} so'm`} />
      <Stat tone={o.withPhone < o.suppliers ? 'warn' : 'ok'} icon={<ClipboardCheck size={14} />} label="Karta to'liqligi"
            value={`${o.completeness}%`} valueTone={o.completeness < 50 ? 'bad' : ''}
            note={`${o.withPhone} / ${o.suppliers} hamkorning telefoni bor`} />
    </div>
  );
}

/* ── Hamkorlar jadvali ──────────────────────────────────────────── */
function SuppliersTable({ rows, total, sortKey, sortDir, onSort, onOpen }) {
  return (
    <div className="table-wrap">
      <table className="data sp-table">
        <thead>
          <tr>
            <th className="col-n">#</th>
            {COLUMNS.map((c) => (
              <th key={c.key} className={`sortable ${c.num ? 'col-num' : 'col-l'}`} onClick={() => onSort(c.key)}
                  aria-sort={sortKey === c.key ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                {c.label}
                {sortKey === c.key && (sortDir === 'asc' ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
              </th>
            ))}
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const share = total ? (r.products / total) * 100 : 0;
            const bad = r.issues.filter((x) => x.level === 'bad').length;
            return (
              <tr key={r.id} className="sp-row" onClick={() => onOpen(r.id)} tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter') onOpen(r.id); }}>
                <td className="col-n rank">{i + 1}</td>
                <td className="col-l">
                  <div className="sp-name">
                    <b>{r.name}</b>
                    {r.status !== 'active' && <Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge>}
                    {r.members.length > 0 && (
                      <span className="sp-merged" title={`Biriktirilgan: ${r.members.map((m) => m.name).join(', ')}`}>
                        <GitMerge size={11} /> +{r.members.length}
                      </span>
                    )}
                  </div>
                  <div className="sp-sub">
                    {r.card.phones[0]
                      ? <span><Phone size={11} /> {r.card.phones[0]}</span>
                      : <span className="sp-miss"><Phone size={11} /> telefon yo'q</span>}
                    {(r.card.landmark || r.address) && <span><MapPin size={11} /> {r.card.landmark || r.address}</span>}
                  </div>
                </td>
                <td className="col-num">
                  <b>{num(r.products)}</b>
                  <div className="sp-bar" title={`Katalogning ${share.toFixed(1)}%`}><span style={{ width: `${Math.max(share, r.products ? 2 : 0)}%` }} /></div>
                  {r.hidden > 0 && <div className="sp-sub-r">{r.hidden} yashirin</div>}
                </td>
                <td className="col-l">
                  <div className="sp-chips">
                    {r.brands.slice(0, 3).map((b) => <span key={b.title} className="sp-chip">{b.title} <i>{b.count}</i></span>)}
                    {r.brandCount > 3 && <span className="sp-chip more">+{r.brandCount - 3}</span>}
                    {!r.brandCount && <span className="mut">—</span>}
                  </div>
                </td>
                <td className="col-num">{short(r.stockValue)}<div className="sp-sub-r">{num(r.stock)} dona</div></td>
                <td className="col-num"><b>{num(r.sold)}</b>{r.transit > 0 && <div className="sp-sub-r">+{r.transit} yo'lda</div>}</td>
                <td className="col-num">{num(r.views)}</td>
                <td className="col-num">
                  <span className={`sp-pct ${r.completeness >= 80 ? 'ok' : r.completeness >= 40 ? 'warn' : 'bad'}`}>{r.completeness}%</span>
                  {bad > 0 && <div className="sp-sub-r bad">{r.issues.length} muammo</div>}
                </td>
                <td className="col-go"><ChevronRight size={15} /></td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <td className="col-n" />
            <td className="col-l"><b>Jami — {rows.length} ta hamkor</b></td>
            <td className="col-num"><b>{num(rows.reduce((s, r) => s + r.products, 0))}</b></td>
            <td />
            <td className="col-num"><b>{short(rows.reduce((s, r) => s + r.stockValue, 0))}</b></td>
            <td className="col-num"><b>{num(rows.reduce((s, r) => s + r.sold, 0))}</b></td>
            <td className="col-num"><b>{num(rows.reduce((s, r) => s + r.views, 0))}</b></td>
            <td colSpan={2} />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/* ── Brendlar kesimi ────────────────────────────────────────────── */
//
// Savol: «bu brendni kimdan olamiz?». Brend bir nechta hamkordan kelsa —
// narx va shartlarni solishtirish imkoniyati; bitta hamkordan kelsa —
// o'sha hamkorga bog'liqlik.
function BrandsView({ brands, q, onOpen, dup }) {
  const needle = q.trim().toLowerCase();
  const list = brands.filter((b) => !needle || b.title.toLowerCase().includes(needle)
    || b.suppliers.some((s) => s.name?.toLowerCase().includes(needle)));
  return (
    <>
      {dup?.length > 0 && (
        <Notice tone="warn" icon={<AlertTriangle size={16} />}>
          Bazada bir xil nomli brend ikki marta kiritilgan: <b>{dup.join(', ')}</b>. Tahlilda ular bitta brend deb hisoblandi.
        </Notice>
      )}
      <div className="table-wrap">
        <table className="data sp-table">
          <thead>
            <tr>
              <th className="col-n">#</th>
              <th className="col-l">Brend</th>
              <th className="col-num">Mahsulot</th>
              <th className="col-l">Qaysi hamkordan olinadi</th>
            </tr>
          </thead>
          <tbody>
            {list.map((b, i) => (
              <tr key={b.title}>
                <td className="col-n rank">{i + 1}</td>
                <td className="col-l">
                  <b>{b.title}</b>
                  <div className="sp-sub">{b.suppliers.length === 1 ? 'yagona manba' : `${b.suppliers.length} ta manba`}</div>
                </td>
                <td className="col-num"><b>{num(b.total)}</b></td>
                <td className="col-l">
                  <div className="sp-split">
                    {b.suppliers.map((s) => (
                      <button key={s.id} type="button" className="sp-split-item" onClick={() => onOpen(s.id)}
                              title={`${s.name}: ${s.count} ta mahsulot (${s.share}%)`}>
                        <span className="sp-split-bar"><span style={{ width: `${s.share}%` }} /></span>
                        <span className="sp-split-txt">{s.name} <i>{s.count}</i></span>
                      </button>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ── Muammolar ──────────────────────────────────────────────────── */
function IssuesView({ rows, o, onOpen }) {
  const list = rows.filter((r) => r.status !== 'archived' && r.issues.length);
  return (
    <>
      {o.unassigned > 0 && (
        <Notice tone="warn" icon={<AlertTriangle size={16} />}>
          Bazada <b>{o.unassigned} ta mahsulot</b> hech bir hamkorga bog'lanmagan (<code>location</code> bo'sh) — u
          tahlilga kirmadi. Uni do'kon admin panelidan tuzatish kerak.
        </Notice>
      )}
      {!list.length ? (
        <EmptyState icon={<ClipboardCheck size={26} />} title="Muammo yo'q">Barcha hamkorlarning kartasi to'liq.</EmptyState>
      ) : (
        <div className="sp-issues">
          {list.map((r) => (
            <button key={r.id} type="button" className="sp-issue" onClick={() => onOpen(r.id)}>
              <div className="sp-issue-head">
                <b>{r.name}</b>
                <span className="mut">{num(r.products)} ta mahsulot</span>
                <span className="grow" />
                <span className="sp-issue-go">Kartani ochish <ChevronRight size={13} /></span>
              </div>
              <ul>
                {r.issues.map((x) => <li key={x.code} className={x.level}>{x.text}</li>)}
              </ul>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
