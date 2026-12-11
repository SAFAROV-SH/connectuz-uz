/**
 * Tailwind sozlamasi.
 *
 * ── RANGLAR BU YERDA EMAS ────────────────────────────────────────
 *
 * Ustun ranglari `src/config/board.js` da, CSS o'zgaruvchilari orqali
 * beriladi. Sabab: ustunlar ro'yxati, nomi, izohi va rangi BITTA
 * massivdan kelishi kerak. Ranglar Tailwind sozlamasida, nomlar esa
 * boshqa faylda tursa, yangi ustun qo'shish uchun ikkita joyni
 * o'zgartirish kerak bo'lardi va ular vaqt o'tib bir-biriga mos
 * kelmay qolardi.
 *
 * `darkMode: 'media'` — tizim temasiga ergashadi. Operator kun bo'yi
 * ishlaydi, temani qo'lda almashtirish tugmasi ortiqcha.
 */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'media',
  theme: {
    extend: {
      fontFamily: {
        // Buyurtma raqami monospace bo'lishi shart: raqamlar bir xil
        // kenglikda tursa, ustundagi kartalarni ko'z bilan solishtirish
        // osonlashadi.
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};
