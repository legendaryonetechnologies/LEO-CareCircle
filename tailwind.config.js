/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#f0f3f8',
          100: '#dce3ee',
          200: '#bcc9de',
          300: '#8fa5c8',
          400: '#5f7eae',
          500: '#3f5f91',
          600: '#2d4772',
          700: '#233759',
          800: '#1e2d4a',
          900: '#142038',
          950: '#0d1526',
        },
        peach: {
          50: '#fff6f0',
          100: '#fde8da',
          200: '#f9ceb3',
          300: '#f4ae82',
          400: '#ed8952',
          500: '#e06e38',
          600: '#c85426',
          700: '#a33f1f',
          800: '#82341e',
          900: '#6a2d1d',
        },
        teal: {
          50: '#effaf8',
          100: '#d7f2ed',
          200: '#b1e4dc',
          300: '#7ccfc4',
          400: '#49b4a8',
          500: '#2a9d8f',
          600: '#207d73',
          700: '#1d645d',
          800: '#1b504c',
          900: '#1a423f',
        },
        surface: {
          DEFAULT: 'var(--bg-surface)',
          muted: 'var(--bg-muted)',
          card: 'var(--bg-card)',
          elevated: 'var(--bg-elevated)',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Inter"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 2px 12px -2px rgba(20, 32, 56, 0.06), 0 1px 3px rgba(20, 32, 56, 0.04)',
        card: '0 1px 3px rgba(20, 32, 56, 0.05), 0 4px 16px -4px rgba(20, 32, 56, 0.06)',
      },
    },
  },
  plugins: [],
};
