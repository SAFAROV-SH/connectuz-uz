/**
 * Chat — xabar turlari va yordamchilar. Nomlanish BITTA joyda.
 *
 * Bu ro'yxat serverdagi `TYPES` (`server/src/lib/chat.js`) bilan bir xil bo'lishi
 * SHART: yangi tur qo'shilsa ikkala joyga ham yoziladi. Noma'lum tur kelsa
 * `oddiy` ga tushadi, shuning uchun sahifa hech qachon buzilmaydi.
 *
 * Har bir turda uchta ko'rinish bor: `chip` (yorliq), `edge` (kartochka chekkasi)
 * va `icon` — ular xabar pufakchasida, tur tanlashda va ro'yxatda ishlatiladi.
 */

import {
  MessageSquare, AlertTriangle, Gavel, HelpCircle, Paperclip, CheckSquare,
} from 'lucide-react';

export const MSG_TYPES = {
  oddiy: {
    label: 'Oddiy xabar', short: 'Oddiy', icon: MessageSquare, plain: true,
    chip: 'bg-ink-100 text-ink-600 dark:bg-white/10 dark:text-ink-300',
    edge: '', dot: 'bg-ink-400',
  },
  muhim: {
    label: 'Muhim xabar', short: 'Muhim', icon: AlertTriangle,
    chip: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
    edge: 'border-rose-300 bg-rose-50/80 dark:border-rose-500/30 dark:bg-rose-500/10',
    dot: 'bg-rose-500', lead: true,
  },
  qaror: {
    label: 'Qaror', short: 'Qaror', icon: Gavel,
    chip: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
    edge: 'border-violet-300 bg-violet-50/80 dark:border-violet-500/30 dark:bg-violet-500/10',
    dot: 'bg-violet-500', lead: true,
  },
  savol: {
    label: 'Savol', short: 'Savol', icon: HelpCircle,
    chip: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    edge: 'border-amber-300 bg-amber-50/80 dark:border-amber-500/30 dark:bg-amber-500/10',
    dot: 'bg-amber-500',
  },
  fayl: {
    label: 'Fayl', short: 'Fayl', icon: Paperclip,
    chip: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300',
    edge: '', dot: 'bg-cyan-500',
  },
  tasdiq: {
    label: 'Tasdiqlash so‘rovi', short: 'Tasdiq', icon: CheckSquare,
    chip: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    edge: 'border-emerald-300 bg-emerald-50/80 dark:border-emerald-500/30 dark:bg-emerald-500/10',
    dot: 'bg-emerald-500',
  },
};

export const msgType = (t) => MSG_TYPES[t] || MSG_TYPES.oddiy;

/** Composer'da tanlash mumkin bo'lgan turlar (fayl tugmasi alohida turadi) */
export const PICKABLE = ['oddiy', 'savol', 'muhim', 'qaror', 'tasdiq'];

/** «@hamma» — butun xonani chaqirish. Server ham shu so'zni kutadi. */
export const ALL_TAG = 'hamma';

/**
 * Xabar matnini @belgilashlar bo'yicha bo'laklarga ajratadi.
 *
 * Belgilangan odamlar server javobida ism bilan keladi, shuning uchun matndan
 * ularni topish ishonchli. Uzun ism qisqasining ichida bo'lib qolmasligi uchun
 * (masalan «Ali» va «Ali Valiyev») ro'yxat UZUNLIGI BO'YICHA tartiblanadi.
 *
 * Natija: `[{ text, mention }]` — `mention` true bo'lsa mijoz uni ajratib chizadi.
 */
export const splitMentions = (body, mentions = [], all = false) => {
  const text = String(body || '');
  if (!text) return [];
  const names = [...new Set(mentions.map((m) => m.name).filter(Boolean))]
    .sort((a, b) => b.length - a.length);
  const tags = [...(all ? [ALL_TAG] : []), ...names];
  if (!tags.length) return [{ text, mention: false }];

  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`@(${tags.map(escape).join('|')})`, 'g');

  const out = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), mention: false });
    out.push({ text: m[0], mention: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), mention: false });
  return out;
};

/** Tasdiqlash so'rovi natijasi — nechta rozi, nechta rad */
export const approvalTally = (list = []) => ({
  yes: list.filter((a) => a.decision === 'ha').length,
  no: list.filter((a) => a.decision === 'yoq').length,
  total: list.length,
});

/** Ro'yxatdagi oxirgi xabarning qisqa ko'rinishi */
export const lastLine = (last) => {
  if (!last) return 'Hali xabar yo‘q';
  if (last.body) return last.body;
  if (last.files) return last.files > 1 ? `${last.files} ta fayl` : 'Fayl';
  return msgType(last.type).label;
};
