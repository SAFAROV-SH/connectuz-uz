/**
 * TEKSHIRISH KERAK — sinxron topgan muammolar: tannarx yo'q yoki taxminiy,
 * API dostavka kutilmoqda, manbasi ko'rsatilmagan pul, bog'lanmagan kuryer,
 * yopiq davrga kech kelgan o'zgarish va h.k. Ular yopilmaguncha natija vaqtinchalik.
 */
import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLoad } from '../lib/useLoad.js';
import { api, qs } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { fmt, dtLabel } from '../lib/fmt.js';
import { PageHeader, Card, Loading, ErrorBox, Badge, Empty, Note, Tabs, AccountSelect, useToast } from '../components/UI.jsx';
import { OrderModal } from './Orders.jsx';

const KIND = {
  tannarx_yoq: ['Tannarx yo‘q', 'rose', 'Topshirilgan buyurtmada mahsulot tannarxi yo‘q — buyurtmani ochib xarid narxini kiriting.'],
  tannarx_taxminiy: ['Tannarx taxminiy', 'amber', 'Tannarx katalogdan olingan. Haqiqiy xarid narxi bilan tasdiqlang (Buyurtmalar → tanlab tasdiqlash).'],
  dostavka_kutilmoqda: ['API dostavka kutilmoqda', 'amber', 'Pochta API haqiqiy narxni hali bermagan. 0 deb olinmaydi; API kelganda o‘zi yangilanadi.'],
  hisob_korsatilmagan: ['Hisob ko‘rsatilmagan', 'rose', 'Vazifa’da kiritilgan pul harakati qaysi kompaniya hisobidan ekani noma’lum. Hisobni tanlang yoki Sozlamalarda sukut hisobini belgilang.'],
  kuryer_boglanmagan: ['Kuryer bog‘lanmagan', 'amber', 'Do‘kon kuryeri vazifa xodimiga bog‘lanmagan — Kuryerlar → Bog‘lash.'],
  dostavka_tarif: ['Tarifga mos emas', 'ink', 'Bazadagi dostavka summasi tarif bo‘yicha hisoblanganidan farq qiladi (ma’lumot uchun).'],
  mijoz_qaytarish: ['Mijozga qaytarish', 'violet', 'Bekor qilingan buyurtma to‘langan. Pul qaytarilgan bo‘lsa — Pul hisoblari → “Mijozga pul qaytarish”.'],
  tolov_buyurtmasiz: ['To‘lov buyurtmasiz', 'rose', 'To‘lov bor, lekin buyurtmasi topilmadi — boshqa buyurtmaga taxminan bog‘lanmaydi.'],
  yopiq_davr: ['Yopiq davrga o‘zgarish', 'rose', 'Manba o‘zgardi, lekin yozuv yopilgan davrda. Asoschi tuzatish kiritadi yoki davrni ochadi.'],
};

function SuspenseFix({ x, onDone }) {
  const toast = useToast();
  const [acc, setAcc] = useState(null);
  const d = x.data || {};
  const url = d.source_system === 'vazifa_courier' ? `/couriers/entries/${d.source_id}/meta`
    : d.source_system === 'vazifa_expense' ? `/expenses/${d.source_id}` : d.source_system === 'vazifa_salary' ? `/staff/entries/${d.source_id}/meta` : null;
  if (!url) return null;
  const save = async () => {
    try { await api.put(url, { account_id: acc }); toast('Hisob biriktirildi'); onDone(); } catch (e) { toast(e.message, 'err'); }
  };
  return (
    <div className="flex gap-1">
      <AccountSelect className="py-1" value={acc} onChange={setAcc} />
      <button type="button" className="btn-primary py-1" disabled={!acc} onClick={save}>OK</button>
    </div>
  );
}

export default function Issues() {
  const { can } = useAuth();
  const [kind, setKind] = useState('');
  const { data: d, error, reload } = useLoad(`/issues${qs({ kind })}`);
  const [open, setOpen] = useState(null);
  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!d) return <Loading />;
  const counts = Object.fromEntries(d.counts.map((c) => [c.kind, Number(c.n)]));
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const isOrder = (k) => ['tannarx_yoq', 'tannarx_taxminiy', 'dostavka_kutilmoqda', 'dostavka_tarif', 'mijoz_qaytarish'].includes(k);
  return (
    <div>
      <PageHeader icon={AlertTriangle} title="Tekshirish kerak" sub="Har sinxronda qayta quriladi · yopilmaguncha davr natijasi vaqtinchalik" />
      <div className="mb-3"><Tabs value={kind} onChange={setKind} items={[{ key: '', label: 'Hammasi', count: total }, ...Object.keys(KIND).filter((k) => counts[k]).map((k) => ({ key: k, label: KIND[k][0], count: counts[k] }))]} /></div>
      {kind && <div className="mb-3"><Note>{KIND[kind]?.[2]}</Note></div>}
      {kind === 'hisob_korsatilmagan' && <div className="mb-3"><Note>Ko‘p yozuv bo‘lsa: <Link className="link" to="/sozlamalar">Sozlamalar</Link> → “Sukut hisoblar” — vazifa’dagi barcha manbasiz yozuvlar shu hisobga tushadi.</Note></div>}
      <Card pad={false}>
        {!d.rows.length ? <Empty text="Hammasi joyida" /> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Turi</th><th>Tavsif</th><th>Birinchi ko‘rilgan</th><th /></tr></thead>
              <tbody>
                {d.rows.map((x) => (
                  <tr key={x.k}>
                    <td><Badge tone={KIND[x.kind]?.[1]}>{KIND[x.kind]?.[0] || x.kind}</Badge></td>
                    <td className="max-w-[560px]">{x.message}{x.data?.amount !== undefined && x.kind === 'hisob_korsatilmagan' && <span className="text-ink-400"> · {fmt(Math.abs(x.data.amount))}</span>}</td>
                    <td className="whitespace-nowrap text-[12px] text-ink-400">{dtLabel(x.first_seen)}</td>
                    <td>
                      {isOrder(x.kind) && <button type="button" className="btn-ghost py-1" onClick={() => setOpen(x.ref)}>Ochish</button>}
                      {x.kind === 'hisob_korsatilmagan' && can.edit && <SuspenseFix x={x} onDone={reload} />}
                      {x.kind === 'kuryer_boglanmagan' && <Link to="/kuryerlar" className="btn-ghost py-1">Bog‘lash</Link>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {open && <OrderModal id={open} onClose={() => setOpen(null)} onChanged={reload} />}
    </div>
  );
}
