/**
 * Bildirishnomalar va ilova qilib o'rnatish — bitta joyda.
 *
 * Uch xil holat bir-biridan farq qiladi va ularni chalkashtirmaslik kerak:
 *   • `permission` — brauzer ruxsati ('default' | 'granted' | 'denied');
 *   • `subscribed` — shu qurilma serverga obuna bo'lganmi (ruxsat bor, lekin
 *     obuna bo'lmagan holat ham bo'ladi: masalan boshqa hisobdan chiqilgan);
 *   • `installed` — ilova bosh ekranga qo'yilganmi.
 *
 * MUHIM: iPhone'da push FAQAT ilova bosh ekranga qo'shilgandan keyin ishlaydi
 * (Safari cheklovi). Shu sababli iOS'da avval o'rnatish taklif qilinadi.
 */

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, BASE } from './api.js';
import { useAuth } from './auth.jsx';

const Ctx = createContext(null);
export const usePush = () => useContext(Ctx);

const DISMISS_KEY = 'cm-install-hidden';   // o'rnatish taklifi qachongacha yashirilgan
const ASK_KEY = 'cm-push-hidden';          // ruxsat taklifi qachongacha yashirilgan
const REMIND_DAYS = 7;                     // «Keyinroq» bosilsa — shuncha kundan keyin yana

/** Taklif yashirilganmi (muddati o'tgan bo'lsa — yana ko'rinadi) */
const hidden = (key) => {
  const till = Number(localStorage.getItem(key) || 0);
  return Number.isFinite(till) && till > Date.now();
};
const hideFor = (key, days = REMIND_DAYS) =>
  localStorage.setItem(key, String(Date.now() + days * 86400000));

/** Ilova bosh ekrandan ochilganmi */
const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone === true;

export const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent)
  // iPadOS 13+ o'zini Mac deb ko'rsatadi — sensorli ekran bo'yicha ajratamiz
  || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** VAPID kaliti base64url ko'rinishida keladi — brauzer bayt massivini kutadi */
const toBytes = (b64) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
};

const swSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export function PushProvider({ children }) {
  const { user } = useAuth();
  const [permission, setPermission] = useState(() => (('Notification' in window) ? Notification.permission : 'unsupported'));
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [installed, setInstalled] = useState(isStandalone);
  const [installEvent, setInstallEvent] = useState(null);
  const [tick, setTick] = useState(0); // taklif yopilganda qayta hisoblash uchun

  const supported = swSupported();

  /* Service worker — ilova ochilishi bilan ro'yxatdan o'tadi. Bu ruxsat SO'RAMAYDI:
     ruxsat faqat foydalanuvchi tugmani bosganda so'raladi. */
  useEffect(() => {
    if (!supported) return;
    navigator.serviceWorker.register(`${BASE}/sw.js`, { scope: `${BASE}/` })
      .then(async (reg) => {
        const sub = await reg.pushManager.getSubscription();
        setSubscribed(Boolean(sub));

        /**
         * Brauzerda obuna bor, lekin serverda yozuv yo'qolgan bo'lishi mumkin:
         * bir qurilmadan boshqa hisobga kirilgan, xodim o'chirilib qayta
         * qo'shilgan yoki o'lik deb tozalangan. Bunday holda UI «yoqilgan» deb
         * turadi-yu bildirishnoma kelmaydi. Shuning uchun mavjud obuna har
         * ochilishda serverga qayta yuboriladi — yozuv `endpoint` bo'yicha
         * yangilanadi, takrorlanmaydi.
         */
        if (sub && user) {
          api.post('/notifications/subscribe', { subscription: sub.toJSON() }).catch(() => {});
        }
      })
      .catch((e) => console.warn('[push] service worker:', e.message));
    // `user` — kirgandan keyin ham obuna serverga yetib borsin
  }, [supported, user]);

  /* Brauzer «o'rnatish mumkin» deganda shu hodisa keladi — uni ushlab turamiz,
     chunki taklifni O'ZIMIZ kerakli paytda ko'rsatishimiz kerak. */
  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); setInstallEvent(e); };
    const onInstalled = () => { setInstalled(true); setInstallEvent(null); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    const mq = window.matchMedia?.('(display-mode: standalone)');
    const onMode = (e) => setInstalled(e.matches);
    mq?.addEventListener?.('change', onMode);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      mq?.removeEventListener?.('change', onMode);
    };
  }, []);

  /** Ruxsat so'rash + qurilmani serverga obuna qilish */
  const enable = useCallback(async () => {
    if (!supported) return { ok: false, error: 'Brauzeringiz bildirishnomalarni qo‘llab-quvvatlamaydi' };
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== 'granted') return { ok: false, error: 'Ruxsat berilmadi' };

      const { key, enabled } = await api.get('/notifications/key');
      if (!enabled || !key) return { ok: false, error: 'Server tomonda push sozlanmagan' };

      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription()
        || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) });

      await api.post('/notifications/subscribe', { subscription: sub.toJSON() });
      setSubscribed(true);
      localStorage.removeItem(ASK_KEY);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message || 'Bildirishnomani yoqib bo‘lmadi' };
    } finally { setBusy(false); }
  }, [supported]);

  /** Shu qurilmada o'chirish — brauzer ruxsati saqlanadi, obuna esa olib tashlanadi */
  const disable = useCallback(async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await api.post('/notifications/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
        await sub.unsubscribe();
      }
      setSubscribed(false);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e.message };
    } finally { setBusy(false); }
  }, []);

  /** Ilovani o'rnatish oynasi (Android/desktop). iOS'da bu hodisa bo'lmaydi. */
  const install = useCallback(async () => {
    if (!installEvent) return { ok: false };
    installEvent.prompt();
    const { outcome } = await installEvent.userChoice;
    setInstallEvent(null);
    if (outcome === 'accepted') setInstalled(true);
    else hideFor(DISMISS_KEY);
    setTick((t) => t + 1);
    return { ok: outcome === 'accepted' };
  }, [installEvent]);

  const snoozeInstall = useCallback(() => { hideFor(DISMISS_KEY); setTick((t) => t + 1); }, []);
  const snoozeAsk = useCallback(() => { hideFor(ASK_KEY); setTick((t) => t + 1); }, []);

  /**
   * Taklif ko'rsatilsinmi?
   *   • ruxsat — hali so'ralmagan bo'lsa (`default`) va yashirilmagan bo'lsa;
   *   • o'rnatish — hali o'rnatilmagan bo'lsa. Android/desktopda brauzer
   *     tayyorligini bildirgan bo'lishi kerak, iOS'da esa qo'lda ko'rsatma beramiz.
   */
  const askVisible = supported && permission === 'default' && !hidden(ASK_KEY);
  const installVisible = !installed && !hidden(DISMISS_KEY) && (Boolean(installEvent) || isIOS());

  const value = {
    supported, permission, subscribed, busy, installed, installable: Boolean(installEvent),
    enable, disable, install, snoozeInstall, snoozeAsk,
    askVisible, installVisible, ios: isIOS(),
    // `tick` — taklif yopilganda qayta render bo'lishi uchun
    _tick: tick,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
