/** Qisqa xabar — holati `useShop()` da, ko'rinishi shu yerda */
import { useShop } from '../lib/shop.jsx';

export default function Toast() {
  const { toastMsg } = useShop();
  return <div className={`toast${toastMsg ? ' show' : ''}`}>{toastMsg}</div>;
}
