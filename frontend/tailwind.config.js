/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // RAKSHA AI custom colors
        'raksha-bg': '#080c14',
        'raksha-card': '#0d1420',
        'raksha-border': '#1e2d45',
        'raksha-red': '#ff3b5c',
        'raksha-amber': '#f5a623',
        'raksha-green': '#00e5a0',
        'raksha-blue': '#2dd4f5',
        'raksha-purple': '#a78bfa',
      },
      fontFamily: {
        'rajdhani': ['Rajdhani', 'sans-serif'],
        'mono': ['Space Mono', 'monospace'],
      }
    },
  },
  plugins: [],
}