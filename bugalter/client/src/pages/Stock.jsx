/** OMBOR: sotilmagan tovar qiymati (saqlangan tannarx bo'yicha), kirim va chiqim */
import { Warehouse } from 'lucide-react';
import { usePeriod } from '../lib/period.jsx';
import { useLoad } from '../lib/useLoad.js';
import { qs } from '../lib/api.js';
import { fmt, dateLabel } from '../lib/fmt.js';
import { PageHeader, Card, Loading, ErrorBox, Empty, Note, Stat, Metrics, Badge } from '../components/UI.jsx';

export default function Stock() {
  const P = usePeriod();
  const { data: d, error, loading, reload } = useLoad(`/stock${qs(P.query)}`);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Loading />;
  const inn = d.moves.reduce((s, m) => s + (m.account === 'inventory' ? m.inn : 0), 0);
  const out = d.moves.reduce((s, m) => s + (m.account === 'inventory' ? m.outt : 0), 0);
  return (
    <div className={loading ? 'opacity-70' : ''}>
      <PageHeader icon={Warehouse} title="Ombor" sub="Ombor va kuryerdagi sotilmagan tovar · xarid xarajat emas, sotilganda tannarxga o‘tadi" />
      <Metrics>
        <Stat label="Davr boshi" value={d.opening.goods} />
        <Stat label="Kirim" value={inn} tone="pos" drill={{ accounts: 'inventory', exact: true }} />
        <Stat label="Chiqim (sotildi / qaytdi)" value={out} tone="neg" />
        <Stat label="Davr oxiri" value={d.closing.goods} drill={{ accounts: 'inventory', mode: 'balance', exact: true }} />
        <Stat label="Qadoq materiallari" value={d.closing.packaging} sub="Manfiy — qadoq xaridi yozilmagan" />
      </Metrics>
      {d.closing.goods < 0 && <div className="mb-4"><Note tone="warn">{d.note}</Note></div>}
      <div className="mb-4 grid gap-4 xl:grid-cols-2">
        <Card title="Harakatlar" pad={false}>
          {!d.moves.length ? <Empty /> : (
            <table className="tbl"><thead><tr><th>Turi</th><th className="num">Kirim</th><th className="num">Chiqim</th></tr></thead>
              <tbody>{d.moves.map((m, i) => <tr key={i}><td>{m.label}</td><td className="num">{m.inn ? fmt(m.inn) : '—'}</td><td className="num">{m.outt ? fmt(m.outt) : '—'}</td></tr>)}</tbody>
            </table>
          )}
        </Card>
        <Card title="Kirim: kuryer xaridlaridagi mahsulotlar" pad={false}>
          {!d.bought.length ? <Empty text="Kuryer xaridlarida mahsulot ro‘yxati kiritilmagan" /> : (
            <table className="tbl"><thead><tr><th>Mahsulot</th><th className="num">Soni</th><th className="num">Summa</th></tr></thead>
              <tbody>{d.bought.map((b) => <tr key={b.name}><td>{b.name}</td><td className="num">{fmt(b.qty)}</td><td className="num">{fmt(b.total)}</td></tr>)}</tbody>
            </table>
          )}
        </Card>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="Chiqim: sotilgan mahsulotlar (saqlangan tannarx)" pad={false}>
          {!d.sold.length ? <Empty /> : (
            <div className="max-h-[480px] overflow-y-auto">
              <table className="tbl"><thead><tr><th>Mahsulot</th><th className="num">Soni</th><th className="num">Tannarx</th></tr></thead>
                <tbody>{d.sold.map((s) => <tr key={s.product_id}><td>{s.title}{s.missing > 0 && <Badge tone="amber">{s.missing} ta tannarxsiz</Badge>}</td><td className="num">{s.qty}</td><td className="num">{fmt(s.cost)}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </Card>
        <Card title="Kuryer xaridlari (tovar)" pad={false}>
          {!d.purchases.length ? <Empty /> : (
            <div className="max-h-[480px] overflow-y-auto">
              <table className="tbl"><thead><tr><th>Sana</th><th>Hamkor</th><th>Kuryer</th><th className="num">Summa</th></tr></thead>
                <tbody>{d.purchases.map((p) => <tr key={p.id}><td className="whitespace-nowrap">{dateLabel(p.entry_date)}</td><td>{p.partner}<div className="text-[11px] text-ink-400">{p.note}</div></td><td>{p.courier}</td><td className="num">{fmt(p.amount)}</td></tr>)}</tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
