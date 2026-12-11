/**
 * HISOBLAR REJASI (chart of accounts) — yagona jurnal shu kodlar bilan yuritiladi.
 *
 * IKKI TOMONLAMA YOZUV. Har bir jurnal yozuvining qatorlari yig'indisi 0:
 * musbat — debet, manfiy — kredit. Shuning uchun:
 *   · kuryerga 100 000 berish  → kuryer +100 000, bank −100 000 — kompaniya
 *     jami puli ham, foydasi ham o'zgarmaydi (ikkalasi "pul" guruhida);
 *   · xarid → tovar (aktiv) oshadi, xarajat emas; tannarx sotilganda
 *     (mijozga topshirilganda) xarajatga o'tadi.
 *
 * Kod — "guruh:tur:parametr". Parametr (hisob id, kuryer id, hamkor id) kod
 * ichida turadi, shuning uchun alohida "hisob ochish" kerak emas.
 */

export const A = {
  cash: (id) => `cash:${id}`,                         // bank, kassa, biznes karta (accounts jadvali)
  courier: (uid, m) => `courier:${uid}:${m === 'karta' ? 'karta' : 'naqd'}`, // kuryer hamyoni (vazifa user id)
  arCustomer: 'ar:customer',                          // mijozdan olinadigan (− : mijoz avansi)
  arProvider: (p) => `ar:${p}`,                       // click | uzpost | bts — provayderdan olinadigan
  clearing: (c) => `clearing:courier:${c}`,           // kuryer yig'gan, lekin hamyonga yozmagan tezkor pul
  inventory: 'inventory',                             // tovar (ombor + kuryerdagi)
  packaging: 'inventory:packaging',                   // qadoq materiallari
  suspense: 'suspense',                               // manbasi aniqlanmagan — Tekshirish kerak
  apPartner: (id) => `ap:partner:${id}`,              // yetkazib beruvchiga qarz (− : avans)
  apCarrier: (p) => `ap:carrier:${p}`,                // pochta xizmatiga qarz
  apSalary: (uid) => `ap:salary:${uid}`,              // xodimga oylik qarzi
  apOther: 'ap:other',                                // boshqa to'lanmagan xarajat
  taxPayable: 'tax:payable',
  loan: 'loan',
  equityOwner: 'equity:owner',
  equityOpening: 'equity:opening',
  revSales: 'rev:sales',
  revDelivery: 'rev:delivery',
  revOther: 'rev:other',
  cogs: 'exp:cogs',
  expDelivery: (p) => `exp:delivery:${p}`,
  expCommission: (p) => `exp:commission:${p}`,
  expPackaging: 'exp:packaging',
  expTax: 'exp:tax',
  expSalary: 'exp:salary',
  expCat: (id) => `exp:cat:${id || 0}`,               // vazifa chiqim kategoriyasi
  expCourierOther: 'exp:courier_other',
  expOther: 'exp:other',
};

/** Hisob qaysi guruhga kiradi */
export const groupOf = (code) => {
  const c = String(code);
  if (c.startsWith('cash:') || c.startsWith('courier:')) return 'money';
  if (c.startsWith('ar:') || c.startsWith('clearing:')) return 'receivable';
  if (c.startsWith('inventory')) return 'inventory';
  if (c === 'suspense') return 'suspense';
  if (c.startsWith('ap:') || c === 'tax:payable' || c === 'loan') return 'payable';
  if (c.startsWith('equity:')) return 'equity';
  if (c.startsWith('rev:')) return 'revenue';
  if (c.startsWith('exp:')) return 'expense';
  return 'other';
};

/** Buyurtmaga bevosita tegishli xarajatlar — umumiy (bo'lim) xarajatlaridan ajratiladi */
export const isOrderDirect = (code) => {
  const c = String(code);
  return c === 'exp:cogs' || c.startsWith('exp:delivery:') || c.startsWith('exp:commission:')
    || c === 'exp:packaging' || c === 'exp:tax';
};

export const GROUP_LABEL = {
  money: 'Pul', receivable: 'Olinadigan', inventory: 'Tovar', suspense: 'Tekshirish kerak',
  payable: 'To‘lanadigan', equity: 'Kapital', revenue: 'Daromad', expense: 'Xarajat', other: 'Boshqa',
};

const PROV = { click: 'Click', uzpost: 'UzPost', bts: 'BTS', tezkor: 'Tezkor', bank: 'Aloqabank' };

/**
 * Hisob nomi. `names` — { accounts: {id: name}, users: {id: name}, partners: {id: name}, cats: {id: name} }
 */
export const labelOf = (code, names = {}) => {
  const c = String(code);
  const [g, t, p, m] = c.split(':');
  const nm = (map, id) => names?.[map]?.[id] || `#${id}`;
  switch (g) {
    case 'cash': return nm('accounts', t);
    case 'courier': return `${nm('users', t)} — ${p === 'karta' ? 'karta' : 'naqd'}`;
    case 'ar': return t === 'customer' ? 'Mijozlardan olinadigan' : `${PROV[t] || t} — olinadigan`;
    case 'clearing': return `Tezkor tushum (yozilmagan) — ${String(p).startsWith('m') ? 'bog‘lanmagan kuryer' : nm('users', p)}`;
    case 'inventory': return t === 'packaging' ? 'Qadoq materiallari' : 'Tovar qoldig‘i';
    case 'suspense': return 'Manbasi aniqlanmagan';
    case 'ap':
      if (t === 'partner') return `Hamkorga qarz — ${nm('partners', p)}`;
      if (t === 'carrier') return `${PROV[p] || p} — pochta xizmatiga qarz`;
      if (t === 'salary') return `Oylik qarzi — ${nm('users', p)}`;
      return 'Boshqa to‘lanmagan xarajatlar';
    case 'tax': return 'Soliq (to‘lanadigan)';
    case 'loan': return 'Kredit';
    case 'equity': return t === 'opening' ? 'Boshlang‘ich qoldiq' : 'Egasining mablag‘i';
    case 'rev':
      return { sales: 'Mahsulot savdosi', delivery: 'Mijoz dostavka to‘lovi', other: 'Boshqa daromad' }[t] || c;
    case 'exp':
      if (t === 'cogs') return 'Sotilgan mahsulot tannarxi';
      if (t === 'delivery') return `Dostavka xarajati — ${PROV[p] || p}`;
      if (t === 'commission') return `Komissiya — ${PROV[p] || p}`;
      if (t === 'packaging') return 'Qadoq';
      if (t === 'tax') return 'Soliq';
      if (t === 'salary') return 'Ish haqi';
      if (t === 'cat') return p === '0' ? 'Kategoriyasiz chiqim' : nm('cats', p);
      if (t === 'courier_other') return 'Kuryer — boshqa xarajatlar';
      return 'Boshqa xarajat';
    default: return c;
  }
  void m;
};

/** Hisob qoldig'i ko'rsatishda qaysi ishorada — kredit tabiatli guruhlar teskari */
export const displaySign = (code) => (['payable', 'equity', 'revenue'].includes(groupOf(code)) ? -1 : 1);
