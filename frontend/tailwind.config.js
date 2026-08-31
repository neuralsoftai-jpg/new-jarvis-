/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        jarvis: {
          bg: '#0a0e14',
          'bg-light': '#0f1520',
          'bg-card': '#111926',
          'bg-hover': '#162032',
          border: '#1a2540',
          'border-glow': '#00e5ff33',
          cyan: '#00e5ff',
          'cyan-dim': '#00e5ff88',
          blue: '#2979ff',
          amber: '#ffab00',
          red: '#ff5252',
          green: '#00e676',
          'text-primary': '#e0e6f0',
          'text-secondary': '#7a8ba8',
          'text-dim': '#4a5568',
        },
      },
      fontFamily: {
        orbitron: ['Orbitron', 'sans-serif'],
        rajdhani: ['Rajdhani', 'sans-serif'],
        inter: ['Inter', 'sans-serif'],
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'pulse-fast': 'pulse 1s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'spin-slow': 'spin 4s linear infinite',
        'glow': 'glow 2s ease-in-out infinite alternate',
        'scan-line': 'scanLine 8s linear infinite',
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-in': 'slideIn 0.3s ease-out',
        'slide-up': 'slideUp 0.3s ease-out',
      },
      keyframes: {
        glow: {
          '0%': { boxShadow: '0 0 5px #00e5ff33, 0 0 10px #00e5ff22' },
          '100%': { boxShadow: '0 0 15px #00e5ff55, 0 0 30px #00e5ff33' },
        },
        scanLine: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(100%)' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideIn: {
          '0%': { opacity: '0', transform: 'translateX(-10px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
      boxShadow: {
        'glow-cyan': '0 0 15px #00e5ff44, 0 0 30px #00e5ff22',
        'glow-green': '0 0 10px #00e67644',
        'glow-red': '0 0 10px #ff525244',
        'glow-amber': '0 0 10px #ffab0044',
      },
    },
  },
  plugins: [],
}
