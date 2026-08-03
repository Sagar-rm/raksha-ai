/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // RAKSHA AI custom colors
        'raksha-bg': '#080c14',
        'raksha-bg-mid': '#0d1420',
        'raksha-card': '#0d1420',
        'raksha-card-light': '#111928',
        'raksha-border': '#1e2d45',
        'raksha-border-light': '#2a3a55',
        'raksha-red': '#ff3b5c',
        'raksha-amber': '#f5a623',
        'raksha-green': '#00e5a0',
        'raksha-blue': '#2dd4f5',
        'raksha-purple': '#a78bfa',
        'raksha-text': '#e2e8f0',
        'raksha-text-secondary': '#94a3b8',
        'raksha-text-muted': '#64748b',
      },
      fontFamily: {
        'rajdhani': ['Rajdhani', 'sans-serif'],
        'inter': ['Inter', 'sans-serif'],
        'mono': ['Space Mono', 'monospace'],
      },
      animation: {
        'pulse-red': 'pulse-red 2s ease-in-out infinite',
        'pulse-green': 'pulse-green 2.5s ease-in-out infinite',
        'fade-in': 'fadeIn 0.5s ease-out forwards',
        'slide-up': 'slideUp 0.6s ease-out forwards',
        'ticker': 'ticker 30s linear infinite',
        'radar': 'radarSweep 3s linear infinite',
        'glow': 'glowPulse 2s ease-in-out infinite',
      },
      keyframes: {
        'pulse-red': {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(255, 59, 92, 0.5)' },
          '50%': { boxShadow: '0 0 0 12px rgba(255, 59, 92, 0)' },
        },
        'pulse-green': {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(0, 229, 160, 0.4)' },
          '50%': { boxShadow: '0 0 0 8px rgba(0, 229, 160, 0)' },
        },
        fadeIn: {
          from: { opacity: '0', transform: 'translateY(12px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        slideUp: {
          from: { opacity: '0', transform: 'translateY(30px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        ticker: {
          '0%': { transform: 'translateX(100%)' },
          '100%': { transform: 'translateX(-100%)' },
        },
        radarSweep: {
          from: { transform: 'rotate(0deg)' },
          to: { transform: 'rotate(360deg)' },
        },
        glowPulse: {
          '0%, 100%': { opacity: '0.5' },
          '50%': { opacity: '1' },
        },
      },
      backdropBlur: {
        xs: '2px',
      },
    },
  },
  plugins: [],
}