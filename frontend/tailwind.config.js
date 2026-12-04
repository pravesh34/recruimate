/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['selector', '[data-theme="dark"]'],
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      // Two themes from one palette: every colour is a CSS variable set in index.css
      // (:root = dark, [data-theme="light"] = mist-blue light). The ink scale runs from
      // background (50) to strongest text (900) in both themes, so class names keep their
      // meaning. "white" and "black" are themed too: white is the foreground colour
      // (white on dark, navy on light) and black is the canvas.
      colors: {
        surface: 'rgb(var(--c-surface) / <alpha-value>)',
        paper: 'rgb(var(--c-paper) / <alpha-value>)',
        white: 'rgb(var(--c-white) / <alpha-value>)',
        black: 'rgb(var(--c-black) / <alpha-value>)',
        ink: { 50: 'rgb(var(--c-ink-50) / <alpha-value>)', 100: 'rgb(var(--c-ink-100) / <alpha-value>)', 200: 'rgb(var(--c-ink-200) / <alpha-value>)', 300: 'rgb(var(--c-ink-300) / <alpha-value>)', 400: 'rgb(var(--c-ink-400) / <alpha-value>)', 500: 'rgb(var(--c-ink-500) / <alpha-value>)', 600: 'rgb(var(--c-ink-600) / <alpha-value>)', 700: 'rgb(var(--c-ink-700) / <alpha-value>)', 800: 'rgb(var(--c-ink-800) / <alpha-value>)', 900: 'rgb(var(--c-ink-900) / <alpha-value>)' },
        brand: { 50: 'rgb(var(--c-brand-50) / <alpha-value>)', 100: 'rgb(var(--c-brand-100) / <alpha-value>)', 200: 'rgb(var(--c-brand-200) / <alpha-value>)', 300: 'rgb(var(--c-brand-300) / <alpha-value>)', 400: 'rgb(var(--c-brand-400) / <alpha-value>)', 500: 'rgb(var(--c-brand-500) / <alpha-value>)', 600: 'rgb(var(--c-brand-600) / <alpha-value>)', 700: 'rgb(var(--c-brand-700) / <alpha-value>)', 800: 'rgb(var(--c-brand-800) / <alpha-value>)', 900: 'rgb(var(--c-brand-900) / <alpha-value>)', 950: 'rgb(var(--c-brand-950) / <alpha-value>)' },
        emerald: { 50: 'rgb(var(--c-emerald-50) / <alpha-value>)', 100: 'rgb(var(--c-emerald-100) / <alpha-value>)', 200: 'rgb(var(--c-emerald-200) / <alpha-value>)', 500: 'rgb(var(--c-emerald-500) / <alpha-value>)', 700: 'rgb(var(--c-emerald-700) / <alpha-value>)', 800: 'rgb(var(--c-emerald-800) / <alpha-value>)' },
        amber: { 50: 'rgb(var(--c-amber-50) / <alpha-value>)', 100: 'rgb(var(--c-amber-100) / <alpha-value>)', 200: 'rgb(var(--c-amber-200) / <alpha-value>)', 600: 'rgb(var(--c-amber-600) / <alpha-value>)', 700: 'rgb(var(--c-amber-700) / <alpha-value>)', 800: 'rgb(var(--c-amber-800) / <alpha-value>)', 900: 'rgb(var(--c-amber-900) / <alpha-value>)' },
        red: { 50: 'rgb(var(--c-red-50) / <alpha-value>)', 100: 'rgb(var(--c-red-100) / <alpha-value>)', 200: 'rgb(var(--c-red-200) / <alpha-value>)', 300: 'rgb(var(--c-red-300) / <alpha-value>)', 400: 'rgb(var(--c-red-400) / <alpha-value>)', 500: 'rgb(var(--c-red-500) / <alpha-value>)', 600: 'rgb(var(--c-red-600) / <alpha-value>)', 700: 'rgb(var(--c-red-700) / <alpha-value>)' },
        rose: { 50: 'rgb(var(--c-rose-50) / <alpha-value>)', 600: 'rgb(var(--c-rose-600) / <alpha-value>)', 700: 'rgb(var(--c-rose-700) / <alpha-value>)' },
        violet: { 50: 'rgb(var(--c-violet-50) / <alpha-value>)', 100: 'rgb(var(--c-violet-100) / <alpha-value>)', 200: 'rgb(var(--c-violet-200) / <alpha-value>)', 500: 'rgb(var(--c-violet-500) / <alpha-value>)', 600: 'rgb(var(--c-violet-600) / <alpha-value>)', 700: 'rgb(var(--c-violet-700) / <alpha-value>)' },
        teal: { 100: 'rgb(var(--c-teal-100) / <alpha-value>)', 700: 'rgb(var(--c-teal-700) / <alpha-value>)' },
        sky: { 100: 'rgb(var(--c-sky-100) / <alpha-value>)', 700: 'rgb(var(--c-sky-700) / <alpha-value>)' },
        indigo: { 100: 'rgb(var(--c-indigo-100) / <alpha-value>)', 700: 'rgb(var(--c-indigo-700) / <alpha-value>)' },
        slate: { 200: 'rgb(var(--c-slate-200) / <alpha-value>)', 700: 'rgb(var(--c-slate-700) / <alpha-value>)' },
        canvas: 'rgb(var(--c-canvas) / <alpha-value>)',
        panel: 'rgb(var(--c-panel) / <alpha-value>)',
        gold: { DEFAULT: 'rgb(var(--c-gold) / <alpha-value>)', soft: 'rgb(var(--c-gold-soft) / <alpha-value>)' },
        // Fixed white for text on solid accent fills (buttons, badges); does not flip with the theme.
        onaccent: '#FFFFFF',
        mint: { 500: '#12b981', 600: '#0e9f6e' },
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
