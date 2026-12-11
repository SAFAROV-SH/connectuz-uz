/**
 * PUL HISOBLARI: bank, kassa, biznes kartalar, kuryerlar; olinadigan va
 * to'lanadigan pullar. Ichki o'tkazma, egasi mablag'i, kredit va boshqalar.
 */
import { useState } from 'react';
import { Wallet, Plus, ArrowLeftRight, Pencil } from 'lucide-react';
import { useLoad } from '../lib/useLoad.js';
import { api } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { fmt, dateLabel, todayStr } from '../lib/fmt.js';
import { PageHeader, Card, Loading, ErrorBox, Badge, Modal, Empty, Note, Field, Stat, Metrics, AccountSelect, Money, useToast, useMeta, DrillModal } from '../components/UI.jsx';

const OPS = {
  otkazma: 'Ichki o‘tkazma', egasi_kiritdi: 'Egasi mablag‘ kiritdi', egasi_oldi: 'Egasi mablag‘ oldi',
  kredit_olindi: 'Kredit olindi', kredit_qaytarildi: 'Kredit qaytarildi (asosiy qarz)', boshqa_daromad: 'Boshqa daromad',
  mijozga_qaytarish: 'Mijozga pul qaytarish', pochtaga_tolov: 'Pochta xizmatiga to‘lov', soliq_tolov: 'Soliq to‘lash',
};
const FROM = ['otkazma', 'egasi_oldi', 'kredit_qaytarildi', 'mijozga_qaytarish', 'pochtaga_tolov', 'soliq_tolov'];
const TO = ['otkazma', 'egasi_kiritdi', 'kredit_olindi', 'boshqa_daromad'];

function OpModal({ onClose, onDone }) {
  const toast = useToast();
  const [f, setF] = useState({ kind: 'otkazma', from_account: null, to_account: null, amount: '', date: todayStr(), note: '', order: '', carrier: 'uzpost' });
  const submit = async () => { try { await api.post('/accounts/ops', f); toast('Saqlandi'); onDone(); onClose(); } catch (e) { toast(e.message, 'err'); } };
  return (
    <Modal title="Pul operatsiyasi" onClose={onClose}
      footer={<><button type="button" className="btn-ghost" onClick={onClose}>Bekor</button><button type="button" className="btn-primary" disabled={!(Number(f.amount) > 0)} onClick={submit}>Saqlash</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Operatsiya" className="sm:col-span-2"><select className="field" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{Object.entries(OPS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        {FROM.includes(f.kind) && <Field label="Qaysi hisobdan"><AccountSelect value={f.from_account} onChange={(v) => setF({ ...f, from_account: v })} /></Field>}
        {TO.includes(f.kind) && <Field label="Qaysi hisobga"><AccountSelect value={f.to_account} onChange={(v) => setF({ ...f, to_account: v })} /></Field>}
        {f.kind === 'mijozga_qaytarish' && <Field label="Buyurtma (ORD-…)"><input className="field" value={f.order} onChange={(e) => setF({ ...f, order: e.target.value })} /></Field>}
        {f.kind === 'pochtaga_tolov' && <Field label="Pochta xizmati"><select className="field" value={f.carrier} onChange={(e) => setF({ ...f, carrier: e.target.value })}><option value="uzpost">UzPost</option><option value="bts">BTS</option></select></Field>}
        <Field label="Summa"><input className="field" inputMode="numeric" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/\D/g, '') })} /></Field>
        <Field label="Sana"><input type="date" className="field" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Izoh" className="sm:col-span-2"><input className="field" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      </div>
      <div className="mt-3"><Note>
        {f.kind === 'otkazma' && 'Kassa, bank va karta orasidagi o‘tkazma foydani ham, kompaniyaning umumiy pulini ham o‘zgartirmaydi.'}
        {['egasi_kiritdi', 'egasi_oldi'].includes(f.kind) && 'Egasining mablag‘i savdo daromadi yoki operatsion xarajat sifatida yozilmaydi.'}
        {['kredit_olindi', 'kredit_qaytarildi'].includes(f.kind) && 'Kreditning asosiy qarzi daromad ham, xarajat ham emas. Foizini “Xarajatlar”da kiriting.'}
        {f.kind === 'boshqa_daromad' && 'Asosiy savdodan tashqari daromad — sof foydaga qo‘shiladi.'}
        {f.kind === 'mijozga_qaytarish' && 'Bekor qilingan yoki qaytarilgan buyurtma uchun mijozga qaytarilgan pul. Savdo tuzatishi buyurtma holatidan avtomatik keladi.'}
        {f.kind === 'pochtaga_tolov' && 'Pochta xizmatiga dostavka qarzini to‘lash — xarajat emas (xarajat API narxi kelganda yozilgan).'}
        {f.kind === 'soliq_tolov' && 'Hisoblangan soliqni to‘lash — soliq qarzini yopadi.'}
      </Note></div>
    </Modal>
  );
}

function AccModal({ acc, onClose, onDone }) {
  const toast = useToast();
  const { reload } = useMeta() || {};
  const [f, setF] = useState(acc ? { ...acc, opening_balance: String(acc.opening_balance), opening_date: String(acc.opening_date || todayStr()).slice(0, 10) } : { name: '', type: 'bank', opening_balance: '0', opening_date: todayStr(), note: '', active: 1 });
  const submit = async () => {
    try {
      if (acc) await api.put(`/accounts/${acc.id}`, f); else await api.post('/accounts', f);
      toast('Saqlandi'); reload?.(); onDone(); onClose();
    } catch (e) { toast(e.message, 'err'); }
  };
  return (
    <Modal title={acc ? 'Hisobni tahrirlash' : 'Yangi hisob'} onClose={onClose}
      footer={<><button type="button" className="btn-ghost" onClick={onClose}>Bekor</button><button type="button" className="btn-primary" onClick={submit}>Saqlash</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nomi" className="sm:col-span-2"><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Turi"><select className="field" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}><option value="bank">Bank</option><option value="kassa">Kassa</option><option value="karta">Biznes karta</option><option value="boshqa">Boshqa</option></select></Field>
        <Field label="Holati"><select className="field" value={f.active ? 1 : 0} onChange={(e) => setF({ ...f, active: Number(e.target.value) })}><option value={1}>Faol</option><option value={0}>Yopilgan</option></select></Field>
        <Field label="Boshlang‘ich qoldiq"><input className="field" inputMode="numeric" value={f.opening_balance} onChange={(e) => setF({ ...f, opening_balance: e.target.value.replace(/[^\d-]/g, '') })} /></Field>
        <Field label="Qoldiq sanasi"><input type="date" className="field" value={f.opening_date} onChange={(e) => setF({ ...f, opening_date: e.target.value })} /></Field>
        <Field label="Izoh" className="sm:col-span-2"><input className="field" value={f.note || ''} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
      </div>
      <div className="mt-3"><Note>Boshlang‘ich qoldiq jurnalga “Boshlang‘ich qoldiq” sifatida yoziladi. O‘zgartirilsa yangi versiya yoziladi, eskisi tarixda qoladi.</Note></div>
    </Modal>
  );
}

function BalanceTable({ rows, sign = 1 }) {
  const [drill, setDrill] = useState(null);
  if (!rows.length) return <Empty />;
  return (
    <>
      <table className="tbl"><tbody>
        {rows.map((r) => (
          <tr key={r.account} className="cursor-pointer" onClick={() => setDrill(r)}>
            <td>{r.label}</td><td className="num"><Money v={r.balance * sign} /></td>
          </tr>
        ))}
      </tbody></table>
      {drill && <DrillModal accounts={drill.account} exact mode="balance" title={drill.label} onClose={() => setDrill(null)} />}
    </>
  );
}

export default function Accounts() {
  const { can } = useAuth();
  const { data: d, error, loading, reload } = useLoad('/accounts');
  const [modal, setModal] = useState(null);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Loading />;
  return (
    <div className={loading ? 'opacity-70' : ''}>
      <PageHeader icon={Wallet} title="Pul hisoblari" sub={`${dateLabel(d.date)} holatiga · pochta/to‘lov xizmatidan kutilayotgan pul mavjud pulga qo‘shilmaydi`}>
        {can.edit && <button type="button" className="btn-primary" onClick={() => setModal({ t: 'op' })}><ArrowLeftRight size={15} />Operatsiya</button>}
        {can.founder && <button type="button" className="btn-outline" onClick={() => setModal({ t: 'acc' })}><Plus size={15} />Hisob</button>}
      </PageHeader>
      <Metrics>
        <Stat label="Mavjud pul (jami)" value={d.totals.money} drill={{ accounts: 'cash:,courier:', mode: 'balance' }} />
        <Stat label="Kompaniya hisoblari" value={d.totals.company} drill={{ accounts: 'cash:', mode: 'balance' }} />
        <Stat label="Kuryerlar" value={d.totals.couriers} drill={{ accounts: 'courier:', mode: 'balance' }} />
        <Stat label="Olinadigan" value={d.totals.receivable} drill={{ accounts: 'ar:,clearing:', mode: 'balance' }} />
        <Stat label="To‘lanadigan" value={d.totals.payable} tone="neg" drill={{ accounts: 'ap:,tax:,loan', mode: 'balance' }} />
      </Metrics>
      {d.suspense !== 0 && <div className="mb-4"><Note tone="warn">Manbasi aniqlanmagan pul harakati: <b>{fmt(d.suspense)}</b> — vazifa’da kiritilgan yozuvlarga qaysi hisobdan ekanini “Tekshirish kerak” sahifasida belgilang. Shungacha kompaniya hisoblari qoldig‘i to‘liq emas.</Note></div>}
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Kompaniya hisoblari" pad={false}>
          <table className="tbl">
            <thead><tr><th>Hisob</th><th>Turi</th><th className="num">Boshlang‘ich</th><th className="num">Qoldiq</th><th /></tr></thead>
            <tbody>
              {d.company.map((a) => (
                <tr key={a.id} className={a.active ? '' : 'opacity-50'}>
                  <td className="font-semibold">{a.name}<div className="text-[11px] font-normal text-ink-400">{a.note}</div></td>
                  <td><Badge>{a.type}</Badge></td>
                  <td className="num text-ink-500">{fmt(a.opening_balance)}<div className="text-[11px]">{dateLabel(a.opening_date)}</div></td>
                  <td className="num font-bold"><Money v={a.balance} /></td>
                  <td>{can.founder && <button type="button" className="btn-ghost px-2 py-1" onClick={() => setModal({ t: 'acc', acc: a })}><Pencil size={14} /></button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card title="Kuryerlar hamyoni" pad={false}><BalanceTable rows={d.couriers} /></Card>
        <Card title="Olinadigan pullar" pad={false}><BalanceTable rows={d.receivable} /></Card>
        <Card title="To‘lanadigan pullar" pad={false}><BalanceTable rows={d.payable} sign={-1} /></Card>
      </div>
      <Card title="So‘nggi pul operatsiyalari" className="mt-4" pad={false}>
        {!d.ops.length ? <Empty /> : (
          <table className="tbl"><thead><tr><th>Sana</th><th>Operatsiya</th><th>Qayerdan → qayerga</th><th>Izoh</th><th className="num">Summa</th></tr></thead>
            <tbody>{d.ops.map((o) => <tr key={o.id}><td>{dateLabel(o.op_date)}</td><td>{OPS[o.kind] || o.kind}</td><td>{o.from_name || '—'} → {o.to_name || '—'}</td><td className="text-ink-500">{o.note}</td><td className="num">{fmt(o.amount)}</td></tr>)}</tbody>
          </table>
        )}
      </Card>
      {modal?.t === 'op' && <OpModal onClose={() => setModal(null)} onDone={reload} />}
      {modal?.t === 'acc' && <AccModal acc={modal.acc} onClose={() => setModal(null)} onDone={reload} />}
    </div>
  );
}
