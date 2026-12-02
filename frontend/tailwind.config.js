/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#EEF6FF',
          100: '#D9EBFF',
          200: '#B4D7FF',
          300: '#7DBBFF',
          400: '#3C9BFF',
          500: '#0D84F2',
          600: '#0A6CD4',
          700: '#0857AD',
          800: '#0B4688',
          900: '#1E1E1E',
          950: '#141414',
        },
        ink: {
          50: '#F6F5F2',
          100: '#EEEDE9',
          200: '#E3E3E3',
          300: '#CDCDCD',
          400: '#8F8F8F',
          500: '#6B6B6B',
          600: '#555555',
          700: '#3D3D3D',
          800: '#2C2C2C',
          900: '#1E1E1E',
        },
        paper: '#FCFBF8',
        violet: {
          500: '#9747FF',
          600: '#7B2FE0',
        },
        mint: {
          500: '#12b981',
          600: '#0e9f6e',
        },
      },
      fontFamily: {
        display: ['"Instrument Serif"', 'Georgia', 'Cambria', '"Times New Roman"', 'serif'],
        sans: [
          'Inter',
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
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.35s ease-out both',
      },
    },
  },
  plugins: [],
}
