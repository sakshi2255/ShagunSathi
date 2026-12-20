/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        mango: {
          50: '#FFFBEB',
          100: '#FEF3C7',
          200: '#FDE68A',
          300: '#FCD34D',
          400: '#FBBF24',
          500: '#F59E0B',
          600: '#D97706',
          700: '#B45309',
        },
        gulabi: {
          50: '#FDF2F8',
          100: '#FCE7F3',
          200: '#FBCFE8',
          300: '#F9A8D4',
          400: '#F472B6',
          500: '#EC4899',
          600: '#DB2777',
        },
        jamun: {
          50: '#F5F0FA',
          100: '#EAE0F5',
          200: '#D5C2EB',
          400: '#9B74C7',
          500: '#7950A8',
          600: '#633D8E',
          700: '#4F2E74',
        },
        leaf: {
          50: '#EEF8F3',
          100: '#D4EFE2',
          200: '#A9DFC5',
          400: '#54B588',
          500: '#38966B',
          600: '#2B7754',
          700: '#225E43',
        },
        cream: {
          50: '#FFFCF5',
          100: '#FFF7E8',
          200: '#FCEFD6',
          300: '#F5E1BC',
        },
        ink: {
          DEFAULT: '#302B35',
          soft: '#554E5E',
          muted: '#787082',
          light: '#A199AB',
        },
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', '"Poppins"', 'system-ui', 'sans-serif'],
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        warm: '0 8px 30px -12px rgba(48, 43, 53, 0.14)',
        card: '0 2px 12px -4px rgba(121, 80, 168, 0.10)',
        pop: '0 10px 25px -10px rgba(245, 158, 11, 0.35)',
      },
      borderRadius: {
        '2xl': '1.1rem',
        '3xl': '1.5rem',
      },
    },
  },
  plugins: [],
};
