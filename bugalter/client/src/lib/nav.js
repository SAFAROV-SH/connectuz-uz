import {
  LayoutDashboard, Settings, ShoppingBag, Handshake, Bike, Truck, Users, Receipt, Package, Wallet, Layers,
  ChartNoAxesCombined, ClipboardCheck,
} from 'lucide-react';

/** Menyu — dizayndagi tartib va guruhlar (group — shu banddan oldin chiqadigan sarlavha) */
export const NAV = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true, sub: 'Biznes natijasi, pul va qarzlar bir joyda' },
  { to: '/sozlamalar', label: 'Tariflar va hisob', icon: Settings, sub: 'Stavkalar, tariflar va hisob davrlari' },
  { to: '/buyurtmalar', label: 'Buyurtmalar', icon: ShoppingBag, group: 'HISOB BO‘LIMLARI', sub: 'Har bir buyurtmaning moliyaviy natijasi' },
  { to: '/hamkorlar', label: 'Hamkorlar', icon: Handshake, sub: 'Hamkorlar bilan tovar, avans va qarz hisobi' },
  { to: '/kuryerlar', label: 'Kuryerlar', icon: Bike, sub: 'Balans berish, pul olish va tezkordan yig‘ilgan tushum' },
  { to: '/pochta', label: 'Pochta va yetkazish', icon: Truck, sub: 'Tezkor, UzPost va BTS hisoblari' },
  { to: '/xodimlar', label: 'Xodimlar', icon: Users, sub: 'Hisoblangan ish haqi va haqiqiy to‘lovlar' },
  { to: '/xarajatlar', label: 'Xarajatlar', icon: Receipt, sub: 'Bo‘limlar bo‘yicha hisoblangan umumiy xarajatlar' },
  { to: '/ombor', label: 'Ombor', icon: Package, sub: 'Mahsulot qoldig‘i va saqlangan tannarx' },
  { to: '/pul', label: 'Pul hisoblari', icon: Wallet, sub: 'Pul qayerda va kimdan kutilmoqda' },
  { to: '/bolimlar', label: 'Bo‘limlar kesimi', icon: Layers, rahbar: true, group: 'TAHLIL VA NAZORAT', sub: 'Har bir jamoa bo‘limining budjeti va sarfi' },
  { to: '/hisobot', label: 'Hisobotlar', icon: ChartNoAxesCombined, sub: 'Foyda, pul oqimi, qoldiqlar va operatsiyalar jurnali' },
  { to: '/tekshirish', label: 'Tekshiruv va tuzatish', icon: ClipboardCheck, badge: true, sub: 'Yetishmayotgan ma’lumot va xato yozuvlar' },
];

export const currentNav = (pathname) => NAV.find((n) => (n.end ? pathname === n.to : pathname.startsWith(n.to)));
