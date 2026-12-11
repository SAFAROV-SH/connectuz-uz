/**
 * BUYURTMALAR: bazadan buyurtmalar; tannarx, dostavka, komissiya, soliq va
 * moliyaviy natija. O'qish va tafsilotlar; tannarx (xarid narxi) kiritish.
 */
import { useEffect, useMemo, useState } from 'react';
import { ShoppingBag, Search, CheckCheck } from 'lucide-react';
import { usePeriod } from '../lib/period.jsx';
import { useLoad } from '../lib/useLoad.js';
import { api, qs } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { fmt, dateLabel, dtLabel, STATUS, DTYPE, PAY } from '../lib/fmt.js';
import { PageHeader, Stat, Metrics, Card, Loading, ErrorBox, Badge, Money, Modal, Empty, Note, useToast, EntryModal } from '../components/UI.jsx';

function TCell({ f }) {
  if (f.T === null) return <Badge tone="rose" title={`${f.costs_total - f.costs_known} ta mahsulot tannarxi yo‘q`}>yo‘q {f.T_known ? fmt(f.T_known) : ''}</Badge>;
  if (f.costs_confirmed < f.costs_total) return <span title="Katalogdan — taxminiy"><Money v={f.T} /> <Badge tone="amber">taxm.</Badge></span>;
  return <Money v={f.T} />;
}

export function OrderModal({ id, onClose, onChanged }) {
  const { can } = useAuth();
  const toast = useToast();
  const { data: d, error, reload } = useLoad(`/orders/${id}`);
  const [costs, setCosts] = useState({});
  const [entry, setEntry] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (d) setCosts(Object.fromEntries(d.items.map((i) => [i.idx, i.cost?.unit_cost ?? ''])));
  }, [d]);
  const save = async () => {
    setBusy(true);
    try {
      const r = await api.put(`/orders/${d.order.order_id}/costs`, { items: d.items.map((i) => ({ idx: i.idx, unit_cost: costs[i.idx] })) });
      toast(r.posting?.result === 'blocked' ? 'Saqlandi, lekin davr yopiq — tuzatish kerak' : 'Tannarx saqlandi, buyurtma natijasi yangilandi');
      reload(); onChanged?.();
    } catch (e) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  const o = d?.order; const f = d?.fin;
  return (
    <Modal wide title={o ? `${o.order_number}` : 'Buyurtma'} sub={o ? `${STATUS[o.status]?.label || o.status} · ${DTYPE[o.delivery_type] || o.delivery_type}${o.pickup_type ? ` (${o.pickup_type === 'home' ? 'uygacha' : 'punkt'})` : ''} · ${PAY[o.payment_method] || o.payment_method}` : ''} onClose={onClose}
      footer={can.edit && d && <button type="button" className="btn-primary" disabled={busy} onClick={save}>Tannarxni saqlash</button>}>
      {error && <ErrorBox error={error} />}
      {!d && !error && <Loading />}
      {d && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 text-[12px] sm:grid-cols-4">
            <div><span className="text-ink-400">Yaratilgan</span><br />{dtLabel(o.created_at)}</div>
            <div><span className="text-ink-400">Topshirilgan</span><br />{dtLabel(o.delivered_at)}</div>
            <div><span className="text-ink-400">Qabul qiluvchi</span><br />{o.recipient_name || '—'}</div>
            <div><span className="text-ink-400">Punkt / kuryer</span><br />{o.pickup_name || d.courier?.name || '—'}</div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
            {[
              ['P savdo', f.P], ['T tannarx', f.T ?? (f.T_known ? `${fmt(f.T_known)}+?` : null)], ['D dostavka', f.D], ['A haqiqiy', f.A],
              ['C komissiya', f.C], ['B bank', f.B], ['Q qadoq', f.Q], ['Natija', f.result ? (f.result.final ? f.result.value : `≈ ${fmt(f.result.partial)}`) : null],
            ].map(([l, v]) => (
              <div key={l} className="rounded-lg bg-soft px-3 py-2">
                <p className="text-[11px] text-ink-400">{l}</p>
                <p className="font-bold tabular-nums">{v === null || v === undefined ? <span className="text-warn">kutilmoqda</span> : typeof v === 'number' ? fmt(v) : v}</p>
              </div>
            ))}
          </div>
          {f.result && !f.result.final && <Note tone="warn">Natija vaqtinchalik — yetishmaydi: {f.result.missing.join(', ')}. Noma’lum qiymat 0 deb olinmaydi.</Note>}
          {d.expectedDelivery !== null && d.expectedDelivery !== f.D && <Note tone="warn">Tarif bo‘yicha dostavka {fmt(d.expectedDelivery)} bo‘lishi kerak edi, bazada {fmt(f.D)}.</Note>}

          <div>
            <p className="mb-1 text-[12px] font-bold text-ink-900 dark:text-ink-100">Mahsulotlar va tannarx (snapshot)</p>
            <table className="tbl">
              <thead><tr><th>Mahsulot</th><th className="num">Soni</th><th className="num">Savdodagi ulush</th><th>Manba</th><th className="num">Bitta tannarxi</th><th className="num">Jami</th></tr></thead>
              <tbody>
                {d.items.map((i) => (
                  <tr key={i.idx}>
                    <td>{i.title}<span className="text-[11px] text-ink-400">{[i.color, i.model].filter(Boolean).length ? ` · ${[i.color, i.model].filter(Boolean).join(' / ')}` : ''}</span></td>
                    <td className="num">{i.qty}</td>
                    <td className="num">{fmt(i.share)}</td>
                    <td>{!i.cost || i.cost.unit_cost === null ? <Badge tone="rose">yo‘q</Badge> : <Badge tone={i.cost.confirmed ? 'emerald' : 'amber'}>{i.cost.source}{i.cost.confirmed ? '' : ' (taxminiy)'}</Badge>}</td>
                    <td className="num">
                      {can.edit ? <input className="field w-28 py-1 text-right" inputMode="numeric" value={costs[i.idx] ?? ''} onChange={(e) => setCosts({ ...costs, [i.idx]: e.target.value.replace(/\D/g, '') })} placeholder="so‘m" />
                        : fmt(i.cost?.unit_cost)}
                    </td>
                    <td className="num">{costs[i.idx] !== '' && costs[i.idx] !== undefined ? fmt(Number(costs[i.idx]) * i.qty) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-[11px] text-ink-400">Tannarx birinchi ko‘rilganda saqlanadi — katalog narxi keyin o‘zgarsa ham eski buyurtma foydasi o‘zgarmaydi. Saqlanganda yozuv yangi versiyaga o‘tadi, eskisi tarixda qoladi.</p>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-1 text-[12px] font-bold text-ink-900 dark:text-ink-100">To‘lovlar</p>
              {!d.payments.length ? <p className="text-[12px] text-ink-400">To‘lov yo‘q</p> : (
                <table className="tbl">
                  <thead><tr><th>Usul</th><th>Holat</th><th className="num">Summa</th><th className="num">Komissiya</th></tr></thead>
                  <tbody>
                    {d.payments.map((p) => (
                      <tr key={p.payment_id}>
                        <td>{p.provider === 'cash' ? (o.delivery_type === 'tezkor' ? 'Naqd (kuryer)' : 'Naqd — EKOM') : 'Click'}<div className="text-[11px] text-ink-400">{dtLabel(p.paid_at || p.created_at)} · {p.payment_id}</div></td>
                        <td><Badge tone={p.state === 'paid' ? 'emerald' : p.state === 'pending' ? 'amber' : 'rose'}>{p.state}</Badge></td>
                        <td className="num">{fmt(p.amount)}</td>
                        <td className="num">{p.state === 'paid' ? `${fmt(p.charges.fee)}${p.charges.bank ? ` + ${fmt(p.charges.bank)}` : ''}` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {d.recordedToWallet && <p className="mt-1 text-[12px] text-good">Kuryer hamyoniga yozilgan (vazifa yozuvi #{d.recordedToWallet})</p>}
            </div>
            <div>
              <p className="mb-1 text-[12px] font-bold text-ink-900 dark:text-ink-100">Jo‘natma</p>
              <p className="text-[12px]">{o.shipment_status || '—'} {o.shipment_barcode && <span className="text-ink-400">· {o.shipment_barcode}</span>}</p>
              {!!d.shipmentHistory.length && (
                <ul className="mt-1 text-[12px] text-ink-500">
                  {d.shipmentHistory.map((h, i) => <li key={i}>{dtLabel(h.seen_at)} — API: {h.cost === null ? 'null' : fmt(h.cost)} {h.ref && `(${h.ref})`}</li>)}
                </ul>
              )}
            </div>
          </div>

          <div>
            <p className="mb-1 text-[12px] font-bold text-ink-900 dark:text-ink-100">Jurnal yozuvlari</p>
            {!d.entries.length ? <p className="text-[12px] text-ink-400">Hali yozuv yo‘q (buyurtma topshirilmagan yoki to‘lanmagan)</p> : (
              <ul className="space-y-1 text-[12px]">
                {d.entries.map((e) => (
                  <li key={e.id} className="flex cursor-pointer flex-wrap items-center gap-2 rounded-lg px-2 py-1 hover:bg-soft" onClick={() => setEntry(e.id)}>
                    <span className="text-ink-400">#{e.id}</span>{dateLabel(e.accounting_date)} · {e.memo}
                    {e.reversed_by && <Badge tone="rose">bekor</Badge>}{e.reversal_of && <Badge tone="violet">teskari</Badge>}
                    {e.version > 1 && <Badge tone="amber">v{e.version}</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
      {entry && <EntryModal id={entry} onClose={() => setEntry(null)} />}
    </Modal>
  );
}

export default function Orders() {
  const P = usePeriod();
  const { can } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ by: 'delivered', status: '', type: '', pay: '', flag: '', q: '' });
  const [search, setSearch] = useState('');
  const { data: d, error, loading, reload } = useLoad(`/orders${qs({ ...P.query, ...f })}`);
  const [open, setOpen] = useState(null);
  const [sel, setSel] = useState(new Set());
  useEffect(() => { const t = setTimeout(() => setF((x) => ({ ...x, q: search })), 350); return () => clearTimeout(t); }, [search]);
  useEffect(() => setSel(new Set()), [d]);
  const confirmable = useMemo(() => (d?.rows || []).filter((o) => o.status === 'delivered' && o.fin.T !== null && o.fin.costs_confirmed < o.fin.costs_total), [d]);
  const confirm = async () => {
    try { const r = await api.post('/orders/confirm-costs', { order_ids: [...sel] }); toast(`${r.confirmed} ta tannarx tasdiqlandi`); reload(); } catch (e) { toast(e.message, 'err'); }
  };
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const t = d?.totals;
  return (
    <div>
      <PageHeader icon={ShoppingBag} title="Buyurtmalar" sub="Do‘kon bazasidan · P − T + D − A − C − B − Q" />
      {error && <ErrorBox error={error} onRetry={reload} />}
      {t && (
        <>
          <Metrics>
            <Stat label="Mahsulot savdosi" value={t.P} sub={`Topshirilgan: ${t.delivered} / ${t.n} ta buyurtma`} />
            <Stat label="Tannarx" value={t.T} sub="Sotilgan mahsulotlar · ma’lum qismi" />
            <Stat label="Buyurtmalardan qolgan" value={t.result} tone={t.result < 0 ? 'neg' : undefined} sub="Barcha bevosita xarajatlardan keyin" />
          </Metrics>
          <section className="panel">
            <div className="panel-title mb-[15px]">Buyurtma hisobining tarkibi</div>
            <div className="mini-flow">
              <span>Mahsulot daromadi: {fmt(t.P)}</span><span>− Tannarx: {fmt(t.T)}</span><span>+ Mijoz dostavkasi: {fmt(t.D)}</span>
              <span>− Haqiqiy dostavka: {fmt(t.A)}</span><span>− Komissiya: {fmt(t.C + t.B)}</span><span>− Qadoq: {fmt(t.Q)}</span><span>Qolgan: {fmt(t.result)}</span>
            </div>
          </section>
        </>
      )}
      {t?.provisional > 0 && <div className="mb-4"><Note tone="warn">{t.provisional} ta buyurtma natijasi vaqtinchalik (tannarx yoki API dostavka to‘liq emas).</Note></div>}
      {can.edit && confirmable.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-[12px]">
          <button type="button" className="btn-ghost" onClick={() => setSel(sel.size ? new Set() : new Set(confirmable.map((o) => o.order_id)))}>
            {sel.size ? 'Tanlovni bekor qilish' : `Taxminiy tannarxli ${confirmable.length} tasini tanlash`}
          </button>
          {sel.size > 0 && <button type="button" className="btn-primary" onClick={confirm}><CheckCheck size={15} />{sel.size} ta katalog tannarxini haqiqiy deb tasdiqlash</button>}
        </div>
      )}
      <Card title="Buyurtmalar hisobi">
        <div className="mb-[14px] flex flex-wrap items-center gap-[10px]">
          <div className="relative w-[230px] max-w-full">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-sub" />
            <input className="field py-[9px] pl-9 text-[12px]" placeholder="Ro‘yxatdan qidirish…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <select className="field w-auto py-[9px] text-[12px]" value={f.by} onChange={set('by')}>
            <option value="delivered">Topshirilgan sana bo‘yicha</option><option value="created">Yaratilgan sana bo‘yicha</option>
          </select>
          <select className="field w-auto py-[9px] text-[12px]" value={f.status} onChange={set('status')}>
            <option value="">Barcha holat</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
          <select className="field w-auto py-[9px] text-[12px]" value={f.type} onChange={set('type')}>
            <option value="">Barcha yetkazish</option>{Object.entries(DTYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select className="field w-auto py-[9px] text-[12px]" value={f.pay} onChange={set('pay')}>
            <option value="">Barcha to‘lov</option>{Object.entries(PAY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select className="field w-auto py-[9px] text-[12px]" value={f.flag} onChange={set('flag')}>
            <option value="">Hammasi</option><option value="tannarx">Tannarx yo‘q</option><option value="taxminiy">Tannarx taxminiy</option>
            <option value="api">API dostavka kutilmoqda</option><option value="zarar">Zararli</option>
          </select>
          {d && <span className="count ml-auto">{d.rows.length} ta yozuv</span>}
        </div>
        {!d ? <Loading /> : !d.rows.length ? <Empty /> : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="tbl">
              <thead>
                <tr>
                  {can.edit && <th />}
                  <th>Buyurtma</th><th>Sana</th><th>Holat</th><th>Yetkazish</th>
                  <th className="num">P</th><th className="num">T</th><th className="num">D</th><th className="num">A</th><th className="num">C+B</th><th className="num">Q</th><th className="num">Natija</th>
                </tr>
              </thead>
              <tbody>
                {d.rows.map((o) => {
                  const fn = o.fin;
                  return (
                    <tr key={o.order_id} className="cursor-pointer" onClick={() => setOpen(o.order_id)}>
                      {can.edit && (
                        <td onClick={(e) => e.stopPropagation()}>
                          {confirmable.includes(o) && <input type="checkbox" checked={sel.has(o.order_id)} onChange={() => { const n = new Set(sel); n.has(o.order_id) ? n.delete(o.order_id) : n.add(o.order_id); setSel(n); }} />}
                        </td>
                      )}
                      <td className="font-semibold">{o.order_number}<div className="text-[11px] font-normal text-ink-400">{o.recipient_name}</div></td>
                      <td className="whitespace-nowrap">{dateLabel(f.by === 'created' ? o.created_day : o.delivered_day)}</td>
                      <td><Badge tone={STATUS[o.status]?.tone}>{STATUS[o.status]?.label || o.status}</Badge></td>
                      <td className="whitespace-nowrap">{DTYPE[o.delivery_type]}{o.pickup_type === 'home' ? ' 🏠' : ''}<div className="text-[11px] text-ink-400">{PAY[o.payment_method]}</div></td>
                      <td className="num">{fmt(fn.P)}</td>
                      <td className="num">{o.status === 'delivered' ? <TCell f={fn} /> : '—'}</td>
                      <td className="num">{fmt(fn.D)}</td>
                      <td className="num">{fn.A === null ? (['uzpost', 'bts'].includes(o.delivery_type) && (o.handed_off_at || o.status === 'delivered') ? <Badge tone="amber">kutilmoqda</Badge> : '—') : fmt(fn.A)}</td>
                      <td className="num">{fn.C + fn.B ? fmt(fn.C + fn.B) : '—'}</td>
                      <td className="num">{fn.Q ? fmt(fn.Q) : '—'}</td>
                      <td className="num font-semibold">
                        {fn.result ? (fn.result.final ? <Money v={fn.result.value} sign /> : <span className="text-warn" title="Vaqtinchalik">≈{fmt(fn.result.partial)}</span>)
                          : fn.cancelledCost ? <span className="text-bad" title="Bekor qilingan, dostavka xarajati qoldi">{fmt(fn.cancelledCost)}</span> : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {open && <OrderModal id={open} onClose={() => setOpen(null)} onChanged={reload} />}
    </div>
  );
}
