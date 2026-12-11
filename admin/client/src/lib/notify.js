/**
 * Brauzer bildirishnomasi + ovozli signal.
 *
 * Chrome ikkalasini ham foydalanuvchi harakatisiz ishga tushirmaydi: ruxsat
 * so'rash ham, ovoz chalish ham "user gesture" talab qiladi. Shuning uchun
 * `enableNotifications()` faqat qo'ng'iroq tugmasi bosilganda chaqiriladi —
 * o'sha bosishda AudioContext ham ochilib qoladi va keyin fon rejimida ham
 * ovoz chala oladi.
 */

const STORAGE_KEY = 'connect_notify';
const ICON = '/admin/logo.png';

let ctx = null;

export const isSupported = () => typeof Notification !== 'undefined';
export const permission = () => (isSupported() ? Notification.permission : 'unsupported');

export const isEnabled = () => localStorage.getItem(STORAGE_KEY) === 'on';
export const setEnabled = (v) => localStorage.setItem(STORAGE_KEY, v ? 'on' : 'off');

/** Ikki tovushli qisqa signal — tashqi audio fayl kerak emas */
export function chime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!ctx) ctx = new AudioCtx();
    if (ctx.state === 'suspended') ctx.resume();

    const now = ctx.currentTime;
    for (const [freq, at] of [[880, 0], [1318, 0.15]]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      // Eksponensial pasayish — "chirillash" o'rniga yumshoq signal
      gain.gain.setValueAtTime(0.0001, now + at);
      gain.gain.exponentialRampToValueAtTime(0.22, now + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + at + 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + at);
      osc.stop(now + at + 0.34);
    }
  } catch {
    /* ovoz chalinmasa ham bildirishnoma ishlayveradi */
  }
}

/** Qo'ng'iroq tugmasidan chaqiriladi — ruxsat so'raydi va audioni ochadi */
export async function enableNotifications() {
  chime();
  if (!isSupported()) {
    setEnabled(true);
    return 'unsupported';
  }
  let perm = Notification.permission;
  if (perm === 'default') perm = await Notification.requestPermission();
  setEnabled(perm === 'granted');
  return perm;
}

/**
 * Bildirishnoma ko'rsatadi. Ovoz har doim chalinadi — brauzer bildirishnomani
 * bloklagan bo'lsa ham foydalanuvchi voqeani eshitadi (ilova ichida toast ham
 * ko'rsatiladi).
 */
export function notify(title, body, tag) {
  chime();
  if (!isSupported() || Notification.permission !== 'granted') return;
  try {
    const n = new Notification(title, { body, tag, icon: ICON, badge: ICON });
    n.onclick = () => { window.focus(); n.close(); };
  } catch {
    /* mobil Chrome Notification konstruktorini qo'llamaydi — toast qoladi */
  }
}
