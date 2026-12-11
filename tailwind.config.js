/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { blush: '#F5DDE3', petal: '#C98598', rosewood: '#A25C73', nude: '#E9D8CC', cream: '#FAF6F2', cocoa: '#493B3B' },
      fontFamily: { display: ['Fraunces', 'Georgia', 'serif'], sans: ['"DM Sans"', 'system-ui', 'sans-serif'] },
    },
  },
}
