/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Arial', 'Helvetica', 'sans-serif'] },
      // Dizayn ranglari (Connect Mobile buxgalteriya namunasi) — index.css dagi
      // CSS o'zgaruvchilaridan olinadi, shuning uchun yorug'/qorong'i mavzu birga ishlaydi.
      colors: {
        ...Object.fromEntries(['brand', 'ink'].map((c) => [c, Object.fromEntries(
          [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950].map((n) => [n, `rgb(var(--${c}-${n}) / <alpha-value>)`]),
        )])),
        good: 'rgb(var(--cm-good) / <alpha-value>)',
      },
      boxShadow: {
        soft: 'none',
        lift: '0 4px 12px -2px rgba(16,24,40,.08), 0 20px 40px -20px rgba(16,24,40,.28)',
      },
      keyframes: {
        'fade-up': { '0%': { opacity: 0, transform: 'translateY(8px)' }, '100%': { opacity: 1, transform: 'none' } },
        'pop': { '0%': { opacity: 0, transform: 'scale(.96)' }, '100%': { opacity: 1, transform: 'none' } },
        'slide-up': { '0%': { transform: 'translateY(100%)' }, '100%': { transform: 'none' } },
        // Ogohlantirish oynasi uchun: sekin «signal» pulsi va bir martalik silkinish
        'alarm': { '0%,100%': { opacity: 1 }, '50%': { opacity: .45 } },
        'shake': {
          '0%,100%': { transform: 'none' },
          '15%,45%,75%': { transform: 'translateX(-5px) rotate(-1.5deg)' },
          '30%,60%,90%': { transform: 'translateX(5px) rotate(1.5deg)' },
        },
      },
      animation: {
        'fade-up': 'fade-up .35s cubic-bezier(.22,1,.36,1) both',
        'pop': 'pop .18s ease-out both',
        'slide-up': 'slide-up .28s cubic-bezier(.22,1,.36,1) both',
        'alarm': 'alarm 1.6s ease-in-out infinite',
        'shake': 'shake .7s cubic-bezier(.36,.07,.19,.97) both',
      },
    },
  },
  plugins: [],
};
