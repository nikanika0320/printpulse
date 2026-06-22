/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { DEFAULT: '#1D9E75', dark: '#0F6E56' },
        'pw-base':  'var(--pw-base)',
        'pw-card':  'var(--pw-card)',
        'pw-hover': 'var(--pw-hover)',
        'pw-text':  'var(--pw-text)',
        'pw-input': 'var(--pw-input)',
      },
    },
  },
  plugins: [],
}
