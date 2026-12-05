/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/renderer/**/*.{html,js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        orb: {
          blue: '#3B82F6',
          cyan: '#22D3EE',
          purple: '#A855F7',
          indigo: '#6366F1',
          dark: '#0B1020',
          glass: 'rgba(15, 23, 42, 0.55)'
        }
      },
      boxShadow: {
        'orb-glow': '0 0 40px rgba(59, 130, 246, 0.45), 0 0 80px rgba(168, 85, 247, 0.25)',
        'orb-glow-strong':
          '0 0 50px rgba(34, 211, 238, 0.55), 0 0 100px rgba(168, 85, 247, 0.35)'
      },
      animation: {
        breathe: 'breathe 3.5s ease-in-out infinite',
        'spin-slow': 'spin 8s linear infinite',
        'pulse-glow': 'pulseGlow 2.4s ease-in-out infinite'
      },
      keyframes: {
        breathe: {
          '0%, 100%': { transform: 'scale(1)', opacity: '0.92' },
          '50%': { transform: 'scale(1.045)', opacity: '1' }
        },
        pulseGlow: {
          '0%, 100%': { opacity: '0.55' },
          '50%': { opacity: '1' }
        }
      },
      fontFamily: {
        display: ['"Segoe UI"', 'Inter', 'system-ui', 'sans-serif'],
        persian: ['Tahoma', '"Segoe UI"', 'system-ui', 'sans-serif']
      }
    }
  },
  plugins: []
}
