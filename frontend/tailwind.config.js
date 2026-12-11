/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#172033',
        muted: '#667085',
        brand: '#5b5bd6',
        canvas: '#f6f7fb',
        line: '#e7e9f0',
      },
    },
  },
  plugins: [],
};
