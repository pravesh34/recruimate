/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      // Dark only theme. Canvas and surfaces use the dark palette from the design rules
      // (#000 · #181818 · #1F1F1F · #272727 · #313131). The ink scale is inverted, so
      // "ink-900" is still "strongest text" and every existing class keeps its meaning.
      colors: {
        surface: '#181818',
        paper: '#181818',
        ink: {
          50: '#1F1F1F',
          100: '#272727',
          200: '#2E2E2E',
          300: '#3D3D3D',
          400: '#6B6B6B',
          500: '#8F8F8F',
          600: '#A8A8A8',
          700: '#CDCDCD',
          800: '#E3E3E3',
          900: '#F5F5F5',
        },
        brand: {
          50: '#0B1A2E',
          100: '#10284A',
          200: '#173C6B',
          300: '#5AAAFF',
          400: '#3C9BFF',
          500: '#2B8CF5',
          600: '#1A7FE8',
          700: '#7DBBFF',
          800: '#B4D7FF',
          900: '#D9EBFF',
          950: '#EEF6FF',
        },
        emerald: {
          50: '#0B2219',
          100: '#0E3324',
          200: '#14532D',
          700: '#34D399',
          800: '#6EE7B7',
        },
        amber: {
          50: '#2A1F06',
          100: '#3D2C08',
          200: '#5C420C',
          600: '#FBBF24',
          700: '#FCD34D',
          800: '#FDE68A',
          900: '#FEF3C7',
        },
        red: {
          50: '#2A0F10',
          100: '#3D1416',
          200: '#5C1D20',
          600: '#F87171',
          700: '#FCA5A5',
        },
        rose: { 50: '#2A0F16', 600: '#FB7185', 700: '#FDA4AF' },
        violet: {
          50: '#1C1130',
          100: '#2A1A47',
          200: '#3B2563',
          500: '#9747FF',
          600: '#B57BFF',
          700: '#C9A0FF',
        },
        teal: { 100: '#0E2F2C', 700: '#5EEAD4' },
        sky: { 100: '#0C2533', 700: '#7DD3FC' },
        indigo: { 100: '#1A1C3D', 700: '#A5B4FC' },
        slate: { 200: '#2E2E2E', 700: '#CDCDCD' },
        mint: {
          500: '#12b981',
          600: '#0e9f6e',
        },
      },
      fontFamily: {
        display: ['Geist', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"Geist Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
        sans: [
          'Geist',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'Segoe UI',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
      },
      boxShadow: {
          card: '0 1px 2px rgba(0, 0, 0, 0.04)',
          lift: '0 4px 16px -4px rgba(0, 0, 0, 0.12), 0 1px 3px rgba(0, 0, 0, 0.06)',
        },
        borderRadius: {
          xl: '0.5rem',
          '2xl': '0.75rem',
          '3xl': '1rem',
        },
      // One weighted, decelerating curve for every transition (no browser defaults).
      transitionTimingFunction: {
        DEFAULT: 'cubic-bezier(0.22, 1, 0.36, 1)',
        out: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      transitionDuration: {
        DEFAULT: '300ms',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        rise: {
          '0%': { opacity: '0', transform: 'translateY(32px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(100%)' },
        },
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 500ms cubic-bezier(0.22, 1, 0.36, 1) both',
        rise: 'rise 700ms cubic-bezier(0.22, 1, 0.36, 1) both',
        shimmer: 'shimmer 1.6s cubic-bezier(0.22, 1, 0.36, 1) infinite',
        'scale-in': 'scale-in 300ms cubic-bezier(0.22, 1, 0.36, 1) both',
      },
    },
  },
  plugins: [],
}
