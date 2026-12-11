/**
 * POCHTA VA YETKAZISH: mijoz to'lovi (D), API xarajati (A), kompaniya qoplagan
 * farq, jo'natma holati va kutilayotgan tushum; provayderdan bankka tushum.
 */
import { useState } from 'react';
import { Package, Landmark } from 'lucide-react';
import { usePeriod } from '../lib/period.jsx';
import { useLoad } from '../lib/useLoad.js';
import { api, qs } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { fmt, som, dateLabel, STATUS, DTYPE, todayStr } from '../lib/fmt.js';
import { PageHeader, Card, Loading, ErrorBox, Badge, Money, Modal, Empty, Note, Field, Stat, Metrics, AccountSelect, useToast } from '../components/UI.jsx';
import { OrderModal } from './Orders.jsx';

const PROV = { click: 'Click', uzpost: 'UzPost EKOM', bts: 'BTS EKOM' };

function SettlementModal({ providers, onClose, onDone }) {
  const toast = useToast();
  const [f, setF] = useState({ provider: 'uzpost', settlement_id: '', account_id: null, received: '', withheld_delivery: '', bank_fee: '', other_fee: '', date: todayStr(), note: '' });
  const n = (k) => Number(f[k] || 0);
  const closed = n('received') + (f.provider === 'click' ? 0 : n('withheld_delivery')) + n('bank_fee') + n('other_fee');
  const recv = providers.find((p) => p.provider === f.provider)?.receivable || 0;
  const num = (k) => ({ value: f[k], onChange: (e) => setF({ ...f, [k]: e.target.value.replace(/\D/g, '') }), inputMode: 'numeric', className: 'field' });
  const submit = async () => {
    try { await api.post('/accounts/settlements', { ...f }); toast('Tushum yozildi: olinadigan kamaydi, bank oshdi'); onDone(); onClose(); } catch (e) { toast(e.message, 'err'); }
  };
  return (
    <Modal title="Provayderdan bankka tushum" sub="Pochta (EKOM) yoki Click puli bank hisobiga tushdi" onClose={onClose}
      footer={<><button type="button" className="btn-ghost" onClick={onClose}>Bekor</button><button type="button" className="btn-primary" disabled={!f.settlement_id || !f.account_id || !n('received')} onClick={submit}>Saqlash</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Provayder" hint={`Hozir olinadigan: ${som(recv)}`}>
          <select className="field" value={f.provider} onChange={(e) => setF({ ...f, provider: e.target.value })}>
            {Object.entries(PROV).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="Hisob-kitob raqami (settlement_id)" hint="Takrorlanmaydi — bir tushum ikki marta yozilmaydi">
          <input className="field" value={f.settlement_id} onChange={(e) => setF({ ...f, settlement_id: e.target.value })} />
        </Field>
        <Field label="Qaysi bank hisobiga" className="sm:col-span-2"><AccountSelect value={f.account_id} onChange={(v) => setF({ ...f, account_id: v })} /></Field>
        <Field label="Bankka tushgan summa"><input {...num('received')} /></Field>
        {f.provider !== 'click' && <Field label="Ushlab qolingan dostavka" hint="Pochta qarzini yopadi"><input {...num('withheld_delivery')} /></Field>}
        <Field label="Bank xarajati"><input {...num('bank_fee')} /></Field>
        <Field label="Boshqa ushlanma"><input {...num('other_fee')} /></Field>
        <Field label="Sana"><input type="date" className="field" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Izoh"><input className="field" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      </div>
      <div className="mt-3"><Note>Yopiladigan olinadigan summa: <b>{som(closed)}</b>. Savdo va foyda ikkinchi marta yozilmaydi — faqat olinadigan pul bankka o‘tadi.</Note></div>
    </Modal>
  );
}

export default function Delivery() {
  const P = usePeriod();
  const { can } = useAuth();
  const [f, setF] = useState({ type: '', status: '', only: '' });
  const { data: d, error, loading, reload } = useLoad(`/delivery${qs({ ...P.query, type: f.type, status: f.status })}`);
  const [settle, setSettle] = useState(false);
  const [open, setOpen] = useState(null);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Loading />;
  const rows = d.rows.filter((o) => (f.only === 'pending' ? o.diff.pending && o.delivery_type !== 'tezkor' && (o.handed_off_at || o.status === 'delivered')
    : f.only === 'covered' ? o.diff.covered > 0 : f.only === 'tariff' ? !o.tariff_ok : true));
  const tot = d.byService.reduce((a, s) => ({ D: a.D + s.D, A: a.A + s.A, covered: a.covered + s.covered, excess: a.excess + s.excess, pending: a.pending + s.pending, exp: a.exp + s.expected_income }), { D: 0, A: 0, covered: 0, excess: 0, pending: 0, exp: 0 });
  return (
    <div className={loading ? 'opacity-70' : ''}>
      <PageHeader icon={Package} title="Pochta va yetkazish" sub="D — mijoz to‘lovi, A — API haqiqiy xarajati · farq = D − A">
        {can.edit && <button type="button" className="btn-primary" onClick={() => setSettle(true)}><Landmark size={15} />Bankka tushum</button>}
      </PageHeader>
      <Metrics>
        <Stat label="Mijoz dostavka to‘lovi (D)" value={tot.D} drill={{ accounts: 'rev:delivery' }} />
        <Stat label="Haqiqiy xarajat (A)" value={tot.A} drill={{ accounts: 'exp:delivery:' }} />
        <Stat label="Kompaniya qoplagan" value={tot.covered} tone="neg" sub="max(A − D, 0)" />
        <Stat label="Mijozdan ortiqcha" value={tot.excess} tone="pos" sub="max(D − A, 0)" />
        <Stat label="API kutilmoqda" value={`${tot.pending} ta`} sub="0 deb olinmaydi" />
        <Stat label="Kutilayotgan tushum (EKOM)" value={tot.exp} sub="Yo‘ldagi naqd buyurtmalar" />
      </Metrics>
      <div className="mb-4 grid gap-4 xl:grid-cols-3">
        <Card title="Xizmatlar kesimi" className="xl:col-span-2" pad={false}>
          <table className="tbl">
            <thead><tr><th>Xizmat</th><th className="num">Buyurtma</th><th className="num">Bepul</th><th className="num">D</th><th className="num">A</th><th className="num">Qoplangan</th><th className="num">Ortiqcha</th><th className="num">Kutilmoqda</th></tr></thead>
            <tbody>
              {d.byService.map((s) => (
                <tr key={s.service}>
                  <td>{s.label}<div className="text-[11px] text-ink-400">{d.tariffs[s.service] ? `${fmt(d.tariffs[s.service].fee)}${d.tariffs[s.service].free ? `, > ${fmt(d.tariffs[s.service].free)} bepul` : ''}` : ''}</div></td>
                  <td className="num">{s.n}</td><td className="num">{s.free}</td><td className="num">{fmt(s.D)}</td><td className="num">{fmt(s.A)}</td>
                  <td className="num text-bad">{fmt(s.covered)}</td><td className="num text-good">{fmt(s.excess)}</td>
                  <td className="num">{s.pending ? <Badge tone="amber">{s.pending}</Badge> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card title="Provayderlar" sub="Olinadigan pul mavjud pulga qo‘shilmaydi" pad={false}>
          <table className="tbl">
            <thead><tr><th>Provayder</th><th className="num">Olinadigan</th><th className="num">Pochtaga qarz</th></tr></thead>
            <tbody>
              {d.providers.map((p) => (
                <tr key={p.provider}><td>{PROV[p.provider]}</td><td className="num"><Money v={p.receivable} /></td><td className="num">{p.carrier_payable ? fmt(p.carrier_payable) : '—'}</td></tr>
              ))}
            </tbody>
          </table>
          {!!d.settlements.length && (
            <div className="mt-3 border-t border-line pt-3 text-[12px]">
              <p className="mb-1 font-semibold text-ink-400">So‘nggi tushumlar</p>
              {d.settlements.slice(0, 6).map((s) => <p key={s.id}>{dateLabel(s.op_date)} · {PROV[s.provider]} · {fmt(s.received)} → {s.account_name} <span className="text-ink-400">({s.settlement_id})</span></p>)}
            </div>
          )}
        </Card>
      </div>
      <Card pad={false} title="Jo‘natmalar" right={(
        <div className="flex flex-wrap gap-2">
          <select className="field w-auto py-1.5" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="">Hammasi</option>{Object.entries(DTYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <select className="field w-auto py-1.5" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="">Barcha holat</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>
          <select className="field w-auto py-1.5" value={f.only} onChange={(e) => setF({ ...f, only: e.target.value })}>
            <option value="">Barchasi</option><option value="pending">API kutilmoqda</option><option value="covered">Kompaniya qoplagan</option><option value="tariff">Tarifga mos emas</option>
          </select>
        </div>
      )}>
        {!rows.length ? <Empty /> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Buyurtma</th><th>Sana</th><th>Xizmat</th><th>Holat</th><th className="num">Mahsulot</th><th className="num">D</th><th className="num">A</th><th className="num">Farq</th><th>Jo‘natma</th></tr></thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.order_id} className="cursor-pointer" onClick={() => setOpen(o.order_id)}>
                    <td className="font-semibold">{o.order_number}</td>
                    <td className="whitespace-nowrap">{dateLabel(o.delivered_day || o.created_day)}</td>
                    <td>{d.tariffs[o.service]?.label || o.delivery_type}</td>
                    <td><Badge tone={STATUS[o.status]?.tone}>{STATUS[o.status]?.label || o.status}</Badge></td>
                    <td className="num">{fmt(o.total_amount - o.discount_amount)}</td>
                    <td className="num">{fmt(o.delivery_fee)}{!o.tariff_ok && <div><Badge tone="amber" title={`Tarif: ${fmt(o.expected_fee)}`}>tarif {fmt(o.expected_fee)}</Badge></div>}</td>
                    <td className="num">{o.A === null ? <Badge tone="amber">kutilmoqda</Badge> : fmt(o.A)}</td>
                    <td className="num">{o.diff.pending ? '—' : <Money v={o.diff.result} sign />}</td>
                    <td className="text-[12px] text-ink-500">{o.shipment_status || '—'}<div className="text-[11px] text-ink-400">{o.pickup_name}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {settle && <SettlementModal providers={d.providers} onClose={() => setSettle(false)} onDone={reload} />}
      {open && <OrderModal id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
