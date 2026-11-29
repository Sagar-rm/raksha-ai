/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // ── Background Surfaces (Dark slate/navy default) ──────
        'rs-bg':        '#0F1419',   // main page background
        'rs-surface':   '#161D26',   // card / panel surface
        'rs-surface-2': '#1E2733',   // slightly recessed surface

        // ── Borders ────────────────────────────────────────────
        'rs-border':    '#2A3544',   // default border
        'rs-border-2':  '#384659',   // stronger border

        // ── Primary (Professional Blue) ────────────────────────
        'rs-blue':      '#3B82F6',   // CTA, primary actions
        'rs-blue-light':'#1E3A8A',   // blue tinted bg (dark)
        'rs-blue-dark': '#1D4ED8',   // hover / pressed

        // ── Secondary Accent (Teal) ────────────────────────────
        'rs-teal':      '#14B8A6',
        'rs-teal-light':'#0F766E',

        // ── Semantic ───────────────────────────────────────────
        'rs-success':   '#16A34A',
        'rs-success-bg':'#064E3B',
        'rs-warning':   '#D97706',
        'rs-warning-bg':'#451A03',
        'rs-danger':    '#DC2626',
        'rs-danger-bg': '#450A0A',
        'rs-info':      '#0284C7',
        'rs-info-bg':   '#0B3A52',

        // ── Severity (for alert/SOS badges) ────────────────────
        'rs-critical':  '#B91C1C',
        'rs-high':      '#B45309',
        'rs-moderate':  '#B45309',
        'rs-low':       '#15803D',

        // ── Typography ─────────────────────────────────────────
        'rs-text':      '#F1F5F9',   // primary text
        'rs-text-2':    '#CBD5E1',   // body
        'rs-text-3':    '#94A3B8',   // secondary / muted
        'rs-text-4':    '#64748B',   // placeholders / disabled

        // ── Legacy aliases kept for backward compat (dark) ─────
        'raksha-bg':          '#0F1419',
        'raksha-bg-mid':      '#1E2733',
        'raksha-card':        '#161D26',
        'raksha-card-light':  '#1E2733',
        'raksha-border':      '#2A3544',
        'raksha-border-light':'#384659',
        'raksha-red':         '#DC2626',
        'raksha-amber':       '#D97706',
        'raksha-green':       '#16A34A',
        'raksha-blue':        '#3B82F6',
        'raksha-purple':      '#7C3AED',
        'raksha-text':        '#F1F5F9',
        'raksha-text-secondary':'#94A3B8',
        'raksha-text-muted':  '#64748B',
      },
      fontFamily: {
        'rajdhani': ['Rajdhani', 'sans-serif'],
        'inter':    ['Inter', 'sans-serif'],
        'mono':     ['JetBrains Mono', 'Space Mono', 'monospace'],
      },
      boxShadow: {
        'card':   '0 1px 3px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.04)',
        'card-md':'0 4px 12px rgba(0,0,0,0.08)',
        'card-lg':'0 8px 24px rgba(0,0,0,0.10)',
        'sos':    '0 0 0 0 rgba(220,38,38,0.4)',
        'sos-pulse':'0 0 0 16px rgba(220,38,38,0)',
      },
      animation: {
        // Keep existing ones (some pages reference them)
        'pulse-red':  'pulseRed 2s ease-in-out infinite',
        'pulse-green':'pulseGreen 2.5s ease-in-out infinite',
        'fade-in':    'fadeIn 0.3s ease-out forwards',
        'slide-up':   'slideUp 0.4s ease-out forwards',
        'slide-down': 'slideDown 0.3s ease-out forwards',
        'ticker':     'ticker 40s linear infinite',
        'spin-slow':  'spin 3s linear infinite',
        'sos-ring':   'sosRing 1.8s ease-in-out infinite',
      },
      keyframes: {
        pulseRed: {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(220,38,38,0.4)' },
          '50%':      { boxShadow: '0 0 0 14px rgba(220,38,38,0)' },
        },
        pulseGreen: {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(22,163,74,0.35)' },
          '50%':      { boxShadow: '0 0 0 10px rgba(22,163,74,0)' },
        },
        fadeIn: {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to:   { opacity: '1', transform: 'translateY(0)' },
        },
        slideUp: {
          from: { opacity: '0', transform: 'translateY(20px)' },
          to:   { opacity: '1', transform: 'translateY(0)' },
        },
        slideDown: {
          from: { opacity: '0', transform: 'translateY(-10px)' },
          to:   { opacity: '1', transform: 'translateY(0)' },
        },
        ticker: {
          '0%':   { transform: 'translateX(100%)' },
          '100%': { transform: 'translateX(-100%)' },
        },
        sosRing: {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(220,38,38,0.5)' },
          '50%':      { boxShadow: '0 0 0 20px rgba(220,38,38,0)' },
        },
      },
      borderRadius: {
        'rs': '8px',
        'rs-lg': '12px',
        'rs-xl': '16px',
      },
    },
  },
  plugins: [],
}
