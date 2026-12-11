/**
 * HAMKORLAR: tovar kirimi, xarid uchun to'lov, avans, qaytarish va yetkazib
 * beruvchiga qarz. Ro'yxat vazifa bilan umumiy (kuryer ham shu ro'yxatdan tanlaydi).
 */
import { useState } from 'react';
import { Handshake, Plus, PackagePlus, Banknote, Undo2, History } from 'lucide-react';
import { usePeriod } from '../lib/period.jsx';
import { useLoad } from '../lib/useLoad.js';
import { api, qs } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { fmt, som, dateLabel, todayStr } from '../lib/fmt.js';
import { PageHeader, Card, Loading, ErrorBox, Badge, Modal, Empty, Note, Field, Stat, Metrics, AccountSelect, useToast, useMeta } from '../components/UI.jsx';

const KIND = { kirim: 'Tovar kirimi (qarzga)', tolov: 'To‘lov / avans', qaytarish: 'Tovar qaytarish' };

function OpModal({ partner, kind, onClose, onDone }) {
  const toast = useToast();
  const [f, setF] = useState({ amount: '', account_id: null, date: todayStr(), document: '', note: '' });
  const [items, setItems] = useState([]);
  const sum = items.reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0);
  const submit = async () => {
    try {
      await api.post(`/partners/${partner.id}/ops`, { kind, ...f, items: items.filter((i) => i.name) });
      toast('Saqlandi'); onDone(); onClose();
    } catch (e) { toast(e.message, 'err'); }
  };
  const amount = items.length ? sum : Number(f.amount);
  return (
    <Modal title={`${partner.name} — ${KIND[kind]}`} onClose={onClose}
      footer={<><button type="button" className="btn-ghost" onClick={onClose}>Bekor</button><button type="button" className="btn-primary" disabled={!(amount > 0) || (kind === 'tolov' && !f.account_id)} onClick={submit}>Saqlash</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        {kind === 'tolov' && <Field label="Qaysi hisobdan" className="sm:col-span-2"><AccountSelect value={f.account_id} onChange={(v) => setF({ ...f, account_id: v })} /></Field>}
        {!items.length && <Field label="Summa"><input className="field" inputMode="numeric" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/\D/g, '') })} /></Field>}
        <Field label="Sana"><input type="date" className="field" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Hujjat (nakladnoy, chek)"><input className="field" value={f.document} onChange={(e) => setF({ ...f, document: e.target.value })} /></Field>
        <Field label="Izoh"><input className="field" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      </div>
      {kind !== 'tolov' && (
        <div className="mt-3">
          <p className="label">Mahsulotlar (ixtiyoriy — summa ulardan hisoblanadi)</p>
          {items.map((it, i) => (
            <div key={i} className="mb-1.5 flex gap-1.5">
              <input className="field flex-1 py-1.5" placeholder="Nomi" value={it.name} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <input className="field w-16 py-1.5" placeholder="Soni" inputMode="numeric" value={it.qty} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, qty: e.target.value.replace(/\D/g, '') } : x)))} />
              <input className="field w-28 py-1.5" placeholder="Narxi" inputMode="numeric" value={it.price} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, price: e.target.value.replace(/\D/g, '') } : x)))} />
              <button type="button" className="btn-ghost px-2" onClick={() => setItems(items.filter((_, j) => j !== i))}>×</button>
            </div>
          ))}
          <button type="button" className="btn-ghost py-1.5" onClick={() => setItems([...items, { name: '', qty: '1', price: '' }])}><Plus size={14} />Mahsulot</button>
          {!!items.length && <p className="mt-1 text-[12px]">Jami: <b>{som(sum)}</b></p>}
        </div>
      )}
      <div className="mt-3"><Note>{kind === 'kirim' ? 'Tovar qoldig‘i oshadi va hamkorga qarz ochiladi. Bu xarajat EMAS — tannarx tovar sotilganda yoziladi.' : kind === 'tolov' ? 'Hamkorga qarz kamayadi. Qarzdan ko‘p to‘lansa — avans bo‘lib turadi.' : 'Tovar qoldig‘i va hamkorga qarz kamayadi.'}</Note></div>
    </Modal>
  );
}

function OpsModal({ partner, onClose }) {
  const { data: d, error } = useLoad(`/partners/${partner.id}/ops`);
  return (
    <Modal wide title={`${partner.name} — tarix`} onClose={onClose}>
      {error && <ErrorBox error={error} />}
      {!d ? <Loading /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <p className="mb-1 text-[12px] font-bold text-ink-900 dark:text-ink-100">Buxgalteriya amallari</p>
            {!d.ops.length ? <Empty /> : d.ops.map((o) => (
              <div key={o.id} className="border-b border-ink-100 py-1.5 text-[12px] dark:border-white/5">
                {dateLabel(o.op_date)} · <Badge>{KIND[o.kind]}</Badge> <b>{fmt(o.amount)}</b> {o.account_name && <span className="text-ink-400">← {o.account_name}</span>}
                {(o.document || o.note) && <div className="text-[12px] text-ink-400">{[o.document, o.note].filter(Boolean).join(' · ')}</div>}
              </div>
            ))}
          </div>
          <div>
            <p className="mb-1 text-[12px] font-bold text-ink-900 dark:text-ink-100">Kuryer to‘lagan xaridlar</p>
            {!d.courier.length ? <Empty /> : d.courier.map((c) => (
              <div key={c.id} className="border-b border-ink-100 py-1.5 text-[12px] dark:border-white/5">
                {dateLabel(c.entry_date)} · {c.courier} · <b>{fmt(c.amount)}</b> <span className="text-ink-400">({c.method})</span>
                {c.note && <div className="text-[12px] text-ink-400">{c.note}</div>}
              </div>
            ))}
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function Partners() {
  const P = usePeriod();
  const { can } = useAuth();
  const { reload: reloadMeta } = useMeta() || {};
  const toast = useToast();
  const { data: d, error, loading, reload } = useLoad(`/partners${qs(P.query)}`);
  const [modal, setModal] = useState(null);
  const add = async () => {
    const name = prompt('Yangi hamkor nomi');
    if (!name) return;
    try { await api.post('/partners', { name }); toast('Hamkor qo‘shildi'); reload(); reloadMeta?.(); } catch (e) { toast(e.message, 'err'); }
  };
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Loading />;
  const t = d.totals;
  return (
    <div className={loading ? 'opacity-70' : ''}>
      <PageHeader icon={Handshake} title="Hamkorlar" sub="Yetkazib beruvchilar: kirim, to‘lov, avans, qaytarish va qarz">
        {can.edit && <button type="button" className="btn-outline" onClick={add}><Plus size={15} />Yangi hamkor</button>}
      </PageHeader>
      <Metrics>
        <Stat label="Kuryer to‘lab olgan" value={t.courier_paid} sub={P.label} />
        <Stat label="Qarzga kirim" value={t.kirim} sub={P.label} />
        <Stat label="Hamkorga to‘lov" value={t.tolov} sub={P.label} />
        <Stat label="Hamkorlarga qarz" value={t.debt} tone={t.debt ? 'neg' : undefined} drill={{ accounts: 'ap:partner:', mode: 'balance' }} />
        <Stat label="Berilgan avans" value={t.advance} />
      </Metrics>
      <Card pad={false}>
        {!d.rows.length ? <Empty /> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Hamkor</th><th className="num">Kuryer to‘lagan</th><th className="num">Kirim (qarzga)</th><th className="num">To‘lov</th><th className="num">Qaytarish</th><th className="num">Qarz</th><th className="num">Avans</th><th /></tr></thead>
              <tbody>
                {d.rows.map((p) => (
                  <tr key={p.id}>
                    <td className="font-semibold">{p.name}{p.phone && <div className="text-[11px] font-normal text-ink-400">{p.phone}</div>}</td>
                    <td className="num">{fmt(p.courier_paid)}<div className="text-[11px] text-ink-400">{p.courier_n} ta</div></td>
                    <td className="num">{fmt(p.kirim)}</td><td className="num">{fmt(p.tolov)}</td><td className="num">{fmt(p.qaytarish)}</td>
                    <td className="num font-semibold">{p.debt ? <span className="text-bad">{fmt(p.debt)}</span> : '—'}</td>
                    <td className="num">{p.advance ? fmt(p.advance) : '—'}</td>
                    <td>
                      <div className="flex gap-1">
                        {can.edit && <button type="button" title="Tovar kirimi" className="btn-ghost px-2 py-1.5" onClick={() => setModal({ t: 'op', kind: 'kirim', p })}><PackagePlus size={15} /></button>}
                        {can.edit && <button type="button" title="To‘lov / avans" className="btn-ghost px-2 py-1.5" onClick={() => setModal({ t: 'op', kind: 'tolov', p })}><Banknote size={15} /></button>}
                        {can.edit && <button type="button" title="Qaytarish" className="btn-ghost px-2 py-1.5" onClick={() => setModal({ t: 'op', kind: 'qaytarish', p })}><Undo2 size={15} /></button>}
                        <button type="button" title="Tarix" className="btn-ghost px-2 py-1.5" onClick={() => setModal({ t: 'ops', p })}><History size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {modal?.t === 'op' && <OpModal partner={modal.p} kind={modal.kind} onClose={() => setModal(null)} onDone={reload} />}
      {modal?.t === 'ops' && <OpsModal partner={modal.p} onClose={() => setModal(null)} />}
    </div>
  );
}
