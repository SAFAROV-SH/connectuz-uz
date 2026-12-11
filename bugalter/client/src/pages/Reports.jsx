/**
 * HISOBOT VA JURNAL: foyda va zarar, pul oqimi, qoldiq va qarz; operatsiya
 * manbasi va tuzatish tarixi.
 */
import { useState } from 'react';
import { FileBarChart, CheckCircle2, AlertTriangle, Plus, Trash2 } from 'lucide-react';
import { usePeriod } from '../lib/period.jsx';
import { useLoad } from '../lib/useLoad.js';
import { api, qs } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { fmt, dateLabel, todayStr } from '../lib/fmt.js';
import { PageHeader, Card, Loading, ErrorBox, Badge, Money, Modal, Empty, Note, Field, Tabs, useToast, EntryModal, DrillModal } from '../components/UI.jsx';

function Pnl() {
  const P = usePeriod();
  const { data: d, error } = useLoad(`/reports/pnl${qs(P.query)}`);
  const [drill, setDrill] = useState(null);
  if (error) return <ErrorBox error={error} />;
  if (!d) return <Loading />;
  const p = d.pnl;
  const revenue = d.lines.filter((l) => l.group === 'revenue');
  const direct = d.lines.filter((l) => l.group === 'expense' && l.direct);
  const op = d.lines.filter((l) => l.group === 'expense' && !l.direct);
  const Sec = ({ title, rows, total, neg }) => (
    <>
      <tr className="bg-page"><td className="font-bold">{title}</td><td className="num font-bold">{fmt(neg ? -total : total)}</td></tr>
      {rows.map((l) => <tr key={l.account} className="cursor-pointer" onClick={() => setDrill(l)}><td className="pl-7">{l.label}</td><td className="num">{fmt(neg ? -l.display : l.display)}</td></tr>)}
    </>
  );
  return (
    <Card title="Foyda va zarar" sub={P.label} pad={false}>
      <table className="tbl"><tbody>
        <Sec title="Daromad" rows={revenue} total={p.revenue} />
        <Sec title="Buyurtmaga bevosita xarajatlar" rows={direct} total={p.cogs + p.directTotal} neg />
        <tr><td className="font-bold">Buyurtmalardan qolgan</td><td className="num font-bold"><Money v={p.orderResult} sign /></td></tr>
        <Sec title="Umumiy xarajatlar" rows={op} total={p.opTotal} neg />
        <tr className="border-t-2"><td className="text-[15px] font-bold">Sof foyda</td><td className="num text-[15px] font-bold"><Money v={p.net} sign /></td></tr>
      </tbody></table>
      {drill && <DrillModal accounts={drill.account} exact title={drill.label} onClose={() => setDrill(null)} />}
    </Card>
  );
}

function Cashflow() {
  const P = usePeriod();
  const { data: d, error } = useLoad(`/reports/cashflow${qs(P.query)}`);
  if (error) return <ErrorBox error={error} />;
  if (!d) return <Loading />;
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card title="Pul oqimi" sub="Bank, kassa, karta va kuryer hamyonlari" pad={false}
        right={d.check ? <Badge tone="emerald"><CheckCircle2 size={13} />Boshi + harakat = oxiri</Badge> : <Badge tone="rose"><AlertTriangle size={13} />Mos emas</Badge>}>
        <table className="tbl">
          <thead><tr><th>Manba</th><th className="num">Kirim</th><th className="num">Chiqim</th><th className="num">Soni</th></tr></thead>
          <tbody>
            <tr className="bg-page"><td className="font-bold">Davr boshidagi qoldiq</td><td className="num font-bold" colSpan={3}>{fmt(d.opening)}</td></tr>
            {d.groups.map((g) => (
              <tr key={g.key} className={g.internal ? 'text-ink-400' : ''}>
                <td>{g.label}</td><td className="num">{g.inflow ? fmt(g.inflow) : '—'}</td><td className="num">{g.outflow ? fmt(g.outflow) : '—'}</td><td className="num">{g.n}</td>
              </tr>
            ))}
            <tr><td className="font-bold">Sof harakat</td><td className="num font-bold" colSpan={3}><Money v={d.net} sign /></td></tr>
            <tr className="bg-page"><td className="font-bold">Davr oxiridagi qoldiq</td><td className="num font-bold" colSpan={3}>{fmt(d.closing)}</td></tr>
          </tbody>
        </table>
      </Card>
      <Card title="Hisoblar bo‘yicha" pad={false}>
        <table className="tbl"><thead><tr><th>Hisob</th><th className="num">Boshi</th><th className="num">Oxiri</th></tr></thead>
          <tbody>{d.accounts.map((a) => <tr key={a.account}><td>{a.label}</td><td className="num">{fmt(a.opening)}</td><td className="num font-semibold">{fmt(a.balance)}</td></tr>)}</tbody>
        </table>
      </Card>
    </div>
  );
}

function Balances() {
  const P = usePeriod();
  const to = P.to || (P.period ? `${P.period}-31`.slice(0, 10) : todayStr());
  const end = P.to || (P.period && P.period < todayStr().slice(0, 7) ? new Date(Date.UTC(Number(P.period.slice(0, 4)), Number(P.period.slice(5)), 0)).toISOString().slice(0, 10) : todayStr());
  const { data: d, error } = useLoad(`/reports/balances${qs({ to: end })}`);
  const [drill, setDrill] = useState(null);
  void to;
  if (error) return <ErrorBox error={error} />;
  if (!d) return <Loading />;
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {d.groups.map((g) => (
        <Card key={g.group} title={g.label} sub={`${dateLabel(d.date)} holatiga`} right={<b className="tabular-nums">{fmt(g.total)}</b>} pad={false}>
          <table className="tbl"><tbody>
            {g.rows.map((r) => <tr key={r.account} className="cursor-pointer" onClick={() => setDrill(r)}><td>{r.label}<span className="ml-1 text-[11px] text-ink-400">{r.account}</span></td><td className="num">{fmt(r.display)}</td></tr>)}
          </tbody></table>
        </Card>
      ))}
      <Card title="Taqsimlanmagan foyda (butun tarix)"><p className="text-[20px] font-bold tabular-nums"><Money v={d.retained} sign /></p></Card>
      {drill && <DrillModal accounts={drill.account} exact mode="balance" title={drill.label} onClose={() => setDrill(null)} />}
    </div>
  );
}

const SRC = { '': 'Barcha manba', mongo_order: 'Buyurtma', mongo_payment: 'To‘lov', vazifa_courier: 'Kuryer', vazifa_expense: 'Chiqim', vazifa_salary: 'Maosh', bugalter: 'Buxgalteriya' };

function ManualModal({ onClose, onDone }) {
  const toast = useToast();
  const [f, setF] = useState({ date: todayStr(), memo: '', reason: '', order_id: '' });
  const [lines, setLines] = useState([{ account: '', amount: '' }, { account: '', amount: '' }]);
  const sum = lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const submit = async () => {
    try { await api.post('/journal/manual', { ...f, lines }); toast('Tuzatish yozildi'); onDone(); onClose(); } catch (e) { toast(e.message, 'err'); }
  };
  return (
    <Modal wide title="Vakolatli tuzatish (qo‘lda jurnal yozuvi)" onClose={onClose}
      footer={<><button type="button" className="btn-ghost" onClick={onClose}>Bekor</button><button type="button" className="btn-primary" disabled={sum !== 0 || f.reason.trim().length < 3} onClick={submit}>Yozish</button></>}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Sana"><input type="date" className="field" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Izoh"><input className="field" value={f.memo} onChange={(e) => setF({ ...f, memo: e.target.value })} /></Field>
        <Field label="Sabab (majburiy)"><input className="field" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
      </div>
      <p className="label mt-3">Qatorlar (musbat — debet, manfiy — kredit; yig‘indi 0 bo‘lishi shart)</p>
      {lines.map((l, i) => (
        <div key={i} className="mb-1.5 flex gap-1.5">
          <input className="field flex-1 py-1.5 font-mono text-[12px]" placeholder="hisob kodi, masalan cash:1, exp:other, rev:other" value={l.account} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, account: e.target.value.trim() } : x)))} />
          <input className="field w-40 py-1.5 text-right" placeholder="summa" value={l.amount} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, amount: e.target.value.replace(/[^\d-]/g, '') } : x)))} />
          <button type="button" className="btn-ghost px-2" onClick={() => setLines(lines.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
        </div>
      ))}
      <div className="flex items-center gap-3">
        <button type="button" className="btn-ghost py-1.5" onClick={() => setLines([...lines, { account: '', amount: '' }])}><Plus size={14} />Qator</button>
        <span className={`text-[12px] ${sum ? 'text-bad' : 'text-good'}`}>Yig‘indi: {fmt(sum)}</span>
      </div>
      <div className="mt-3"><Note>Faqat asoschi uchun. Odatda tuzatish manbaning o‘zida (buyurtma, vazifa yozuvi) qilinadi — bu oyna boshqa yo‘l bo‘lmaganda.</Note></div>
    </Modal>
  );
}

function Journal() {
  const P = usePeriod();
  const { can } = useAuth();
  const [f, setF] = useState({ source: '', order: '', q: '', account: '', corrections: '', page: 1 });
  const { data: d, error, reload } = useLoad(`/journal${qs({ ...P.query, ...f })}`);
  const [entry, setEntry] = useState(null);
  const [manual, setManual] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value, page: 1 });
  return (
    <Card pad={false} title="Jurnal" sub="Yozuvlar o‘chirilmaydi — tuzatish teskari yozuv va sabab bilan"
      right={can.founder && <button type="button" className="btn-outline py-1.5" onClick={() => setManual(true)}><Plus size={14} />Tuzatish</button>}>
      <div className="flex flex-wrap gap-2 border-b border-ink-100 px-4 py-2 dark:border-white/5">
        <select className="field w-auto py-1.5" value={f.source} onChange={set('source')}>{Object.entries(SRC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <input className="field w-40 py-1.5" placeholder="ORD-…" value={f.order} onChange={set('order')} />
        <input className="field w-44 py-1.5" placeholder="hisob: cash:1, exp:" value={f.account} onChange={set('account')} />
        <input className="field w-48 py-1.5" placeholder="izohda qidirish" value={f.q} onChange={set('q')} />
        <label className="flex items-center gap-1.5 text-[12px]"><input type="checkbox" checked={!!f.corrections} onChange={(e) => setF({ ...f, corrections: e.target.checked ? '1' : '', page: 1 })} />Faqat tuzatishlar</label>
      </div>
      {error && <ErrorBox error={error} />}
      {!d ? <Loading /> : !d.rows.length ? <Empty /> : (
        <>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>#</th><th>Sana</th><th>Manba</th><th>Hodisa</th><th>Izoh</th><th className="num">Summa</th><th>Kim</th></tr></thead>
              <tbody>
                {d.rows.map((e) => (
                  <tr key={e.id} className="cursor-pointer" onClick={() => setEntry(e.id)}>
                    <td className="text-ink-400">{e.id}</td>
                    <td className="whitespace-nowrap">{dateLabel(e.accounting_date)}</td>
                    <td><Badge>{SRC[e.source_system] || e.source_system}</Badge></td>
                    <td className="whitespace-nowrap">{e.event_type}{e.version > 1 && <Badge tone="amber">v{e.version}</Badge>}{e.reversed_by && <Badge tone="rose">bekor</Badge>}{e.reversal_of && <Badge tone="violet">teskari</Badge>}</td>
                    <td className="max-w-[380px]"><span className="line-clamp-1">{e.memo}</span>{e.reason && <span className="text-[11px] text-warn">{e.reason}</span>}</td>
                    <td className="num">{fmt(e.total)}</td>
                    <td className="text-[12px] text-ink-400">{e.created_by_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between px-4 py-2 text-[12px]">
            <span className="text-ink-400">Jami {d.total} ta</span>
            <div className="flex gap-2">
              <button type="button" className="btn-ghost py-1" disabled={f.page <= 1} onClick={() => setF({ ...f, page: f.page - 1 })}>←</button>
              <span>{f.page}</span>
              <button type="button" className="btn-ghost py-1" disabled={f.page * 100 >= d.total} onClick={() => setF({ ...f, page: f.page + 1 })}>→</button>
            </div>
          </div>
        </>
      )}
      {entry && <EntryModal id={entry} onClose={() => setEntry(null)} onChanged={reload} />}
      {manual && <ManualModal onClose={() => setManual(false)} onDone={reload} />}
    </Card>
  );
}

export default function Reports() {
  const [tab, setTab] = useState('pnl');
  return (
    <div>
      <PageHeader icon={FileBarChart} title="Hisobot va jurnal" sub="Foyda va zarar, pul oqimi, qoldiq va qarz, operatsiyalar manbasi">
        <Tabs value={tab} onChange={setTab} items={[{ key: 'pnl', label: 'Foyda va zarar' }, { key: 'cash', label: 'Pul oqimi' }, { key: 'bal', label: 'Qoldiq va qarz' }, { key: 'jur', label: 'Jurnal' }]} />
      </PageHeader>
      {tab === 'pnl' && <Pnl />}
      {tab === 'cash' && <Cashflow />}
      {tab === 'bal' && <Balances />}
      {tab === 'jur' && <Journal />}
    </div>
  );
}
