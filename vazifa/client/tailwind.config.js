/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'] },
      colors: {
        brand: {
          50: '#eef4ff', 100: '#dae4ff', 200: '#bccdff', 300: '#8faaff',
          400: '#5c7cfa', 500: '#3b5bfd', 600: '#2540e8', 700: '#1e33c4',
          800: '#1d2e9e', 900: '#1d2d7d',
        },
        ink: {
          50: '#f6f7fb', 100: '#eceef5', 200: '#d7dbe8', 300: '#b3bad0',
          400: '#8992b1', 500: '#667096', 600: '#4f587b', 700: '#414864',
          800: '#2c3145', 900: '#1a1d2b', 950: '#111321',
        },
      },
      boxShadow: {
        soft: '0 1px 2px rgba(16,24,40,.04), 0 8px 24px -12px rgba(16,24,40,.14)',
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
