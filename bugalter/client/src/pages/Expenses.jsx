/**
 * XARAJATLAR: kategoriya, jamoa bo'limi, hisob davri, hujjat, hisoblangan va
 * to'langan summa. Vazifa "Chiqimlar" bilan bitta jadval.
 */
import { useState } from 'react';
import { Receipt, Plus, Pencil, Trash2 } from 'lucide-react';
import { usePeriod } from '../lib/period.jsx';
import { useLoad } from '../lib/useLoad.js';
import { api, qs } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { fmt, dateLabel, todayStr, monthLabel } from '../lib/fmt.js';
import { PageHeader, Card, Loading, ErrorBox, Badge, Modal, Empty, Note, Field, Stat, Metrics, AccountSelect, useToast, useMeta } from '../components/UI.jsx';

function Form({ row, onClose, onDone }) {
  const toast = useToast();
  const { meta, reload: reloadMeta } = useMeta() || {};
  const [f, setF] = useState(row ? {
    category_id: row.category_id || '', amount: String(row.amount), spend_date: String(row.spend_date).slice(0, 10), note: row.note || '',
    department_id: row.department_id || '', account_id: row.account_id, accounting_period: row.accounting_period || '',
    paid_amount: row.paid_amount === null ? '' : String(row.paid_amount), document: row.document || '',
  } : { category_id: '', amount: '', spend_date: todayStr(), note: '', department_id: '', account_id: null, accounting_period: '', paid_amount: '', document: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const addCat = async () => {
    const name = prompt('Yangi kategoriya nomi'); if (!name) return;
    try { const c = await api.post('/expenses/categories', { name }); await reloadMeta?.(); setF((x) => ({ ...x, category_id: c.id })); } catch (e) { toast(e.message, 'err'); }
  };
  const submit = async () => {
    try {
      if (row) await api.put(`/expenses/${row.id}`, f); else await api.post('/expenses', f);
      toast('Saqlandi — vazifa “Chiqimlar”ida ham ko‘rinadi'); onDone(); onClose();
    } catch (e) { toast(e.message, 'err'); }
  };
  const unpaid = f.paid_amount !== '' && Number(f.paid_amount) < Number(f.amount);
  return (
    <Modal title={row ? 'Xarajatni tahrirlash' : 'Yangi xarajat'} onClose={onClose}
      footer={<><button type="button" className="btn-ghost" onClick={onClose}>Bekor</button><button type="button" className="btn-primary" disabled={!(Number(f.amount) > 0)} onClick={submit}>Saqlash</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Kategoriya" className="sm:col-span-2">
          <div className="flex gap-2">
            <select className="field" value={f.category_id} onChange={set('category_id')}><option value="">Kategoriyasiz</option>{(meta?.cats || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <button type="button" className="btn-ghost" onClick={addCat}><Plus size={14} /></button>
          </div>
        </Field>
        <Field label="Hisoblangan summa"><input className="field" inputMode="numeric" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value.replace(/\D/g, '') })} /></Field>
        <Field label="To‘langan summa" hint="Bo‘sh — to‘liq to‘langan"><input className="field" inputMode="numeric" value={f.paid_amount} onChange={(e) => setF({ ...f, paid_amount: e.target.value.replace(/\D/g, '') })} /></Field>
        <Field label="To‘lov sanasi"><input type="date" className="field" value={f.spend_date} onChange={set('spend_date')} /></Field>
        <Field label="Hisob davri" hint="Bo‘sh — to‘lov oyi"><input type="month" className="field" value={f.accounting_period} onChange={set('accounting_period')} /></Field>
        <Field label="Jamoa bo‘limi"><select className="field" value={f.department_id} onChange={set('department_id')}><option value="">Taqsimlanmagan</option>{(meta?.ccs || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Qaysi hisobdan"><AccountSelect value={f.account_id} allowEmpty onChange={(v) => setF({ ...f, account_id: v })} /></Field>
        <Field label="Hujjat"><input className="field" value={f.document} onChange={set('document')} placeholder="Chek, shartnoma №" /></Field>
        <Field label="Izoh"><input className="field" value={f.note} onChange={set('note')} /></Field>
      </div>
      {unpaid && <div className="mt-3"><Note>To‘lanmagan qism ({fmt(Number(f.amount) - Number(f.paid_amount))}) “to‘lanadigan” qarz bo‘lib turadi.</Note></div>}
    </Modal>
  );
}

export default function Expenses() {
  const P = usePeriod();
  const { can } = useAuth();
  const toast = useToast();
  const { data: d, error, loading, reload } = useLoad(`/expenses${qs(P.query)}`);
  const [modal, setModal] = useState(null);
  const [cat, setCat] = useState('');
  const del = async (x) => {
    if (!confirm(`${fmt(x.amount)} so‘mlik xarajat o‘chirilsinmi? Jurnalda teskari yozuv qoladi.`)) return;
    try { await api.del(`/expenses/${x.id}`); toast('O‘chirildi'); reload(); } catch (e) { toast(e.message, 'err'); }
  };
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Loading />;
  const rows = cat ? d.rows.filter((x) => String(x.category_id || 0) === cat) : d.rows;
  return (
    <div className={loading ? 'opacity-70' : ''}>
      <PageHeader icon={Receipt} title="Xarajatlar" sub="Hisob davri bo‘yicha · vazifa “Chiqimlar” bilan umumiy">
        {can.edit && <button type="button" className="btn-primary" onClick={() => setModal({})}><Plus size={15} />Xarajat</button>}
      </PageHeader>
      <Metrics>
        <Stat label="Hisoblangan" value={d.total} drill={{ accounts: 'exp:cat:' }} />
        <Stat label="To‘langan" value={d.paid} />
        <Stat label="To‘lanmagan" value={d.unpaid} tone={d.unpaid ? 'neg' : undefined} />
        <Stat label="Hisobi ko‘rsatilmagan" value={`${d.noAccount} ta`} sub="“Tekshirish kerak”ga tushadi" />
      </Metrics>
      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Card title="Kategoriyalar" pad={false}>
          <table className="tbl"><tbody>
            {d.byCategory.map((c) => (
              <tr key={c.id || 0} className="cursor-pointer" onClick={() => setCat(cat === String(c.id || 0) ? '' : String(c.id || 0))}>
                <td className={cat === String(c.id || 0) ? 'font-bold text-brand-600' : ''}>{c.name} <span className="text-[11px] text-ink-400">{c.n} ta</span></td>
                <td className="num">{fmt(c.amount)}</td><td className="num w-16 text-ink-400">{d.total ? Math.round((c.amount / d.total) * 100) : 0}%</td>
              </tr>
            ))}
          </tbody></table>
        </Card>
        <Card title="Jamoa bo‘limlari" pad={false}>
          <table className="tbl"><tbody>
            {d.byDepartment.map((c) => <tr key={c.id || 0}><td>{c.name} <span className="text-[11px] text-ink-400">{c.n} ta</span></td><td className="num">{fmt(c.amount)}</td></tr>)}
          </tbody></table>
        </Card>
      </div>
      <Card pad={false}>
        {!rows.length ? <Empty /> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Sana</th><th>Davr</th><th>Kategoriya</th><th>Izoh / hujjat</th><th>Bo‘lim</th><th>Hisob</th><th className="num">Summa</th><th className="num">To‘langan</th><th /></tr></thead>
              <tbody>
                {rows.map((x) => (
                  <tr key={x.id}>
                    <td className="whitespace-nowrap">{dateLabel(x.spend_date)}</td>
                    <td className="whitespace-nowrap text-ink-500">{monthLabel(x.period)}</td>
                    <td>{x.category || 'Kategoriyasiz'}</td>
                    <td className="max-w-[260px]">{x.note}{x.document && <div className="text-[11px] text-ink-400">{x.document}</div>}<div className="text-[11px] text-ink-400">{x.author}</div></td>
                    <td>{x.department || <span className="text-ink-400">—</span>}</td>
                    <td>{x.account_name || <Badge tone="amber">ko‘rsatilmagan</Badge>}</td>
                    <td className="num font-semibold">{fmt(x.amount)}</td>
                    <td className="num">{x.unpaid ? <span className="text-bad">{fmt(x.paid)}</span> : fmt(x.paid)}</td>
                    <td>
                      {can.edit && (
                        <div className="flex gap-1">
                          <button type="button" className="btn-ghost px-2 py-1.5" onClick={() => setModal({ row: x })}><Pencil size={14} /></button>
                          <button type="button" className="btn-ghost px-2 py-1.5" onClick={() => del(x)}><Trash2 size={14} /></button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {modal && <Form row={modal.row} onClose={() => setModal(null)} onDone={reload} />}
    </div>
  );
}
