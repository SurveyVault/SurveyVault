/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sora: ['Outfit', 'sans-serif'], // Display
        sans: ['Outfit', 'sans-serif'], // Body (Outfit CSS theme)
      },
      colors: {
        primary: {
          DEFAULT: "#0f172a", // Slate 900 for primary elements (enterprise feel)
          foreground: "#ffffff",
          subtle: "#334155", // Slate 700
        },
        accent: {
          DEFAULT: "#1e40af", // Signature Navy Blue used sparingly
          foreground: "#ffffff",
        },
        active: "#10b981",  // Emerald
        progress: "#3b82f6", // Blue
        inactive: "#f59e0b", // Amber
        blocked: "#ef4444",  // Red
        foreground: "#0f172a", // Slate 900
        background: "#F7F8FA", // Very subtle off-white for light mode matching Figma
        surface: "#FFFFFF", // Clean white for cards
        border: "rgba(15, 23, 42, 0.08)", // Extremely subtle borders
        muted: {
          DEFAULT: "#f1f5f9", // Slate 100
          foreground: "#64748b", // Slate 500
        }
      },
      spacing: {
        18: '4.5rem',
        22: '5.5rem',
      },
      borderRadius: {
        'lg': '0.75rem',
        'xl': '1rem',
        '2xl': '1.5rem',
      },
      boxShadow: {
        // Subtle, multi-layered shadows for premium depth
        'subtle': '0 1px 2px 0 rgba(0, 0, 0, 0.02)',
        'card': '0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.025)',
        'elevated': '0 10px 15px -3px rgba(0, 0, 0, 0.05), 0 4px 6px -4px rgba(0, 0, 0, 0.025)',
        'glass': '0 8px 32px 0 rgba(0, 0, 0, 0.04)',
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0', transform: 'translateY(4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'marquee': {
          '0%': { transform: 'translateX(100%)' },
          '100%': { transform: 'translateX(-100%)' },
        },
        'bell-ring': {
          '0%, 55%, 100%': { transform: 'rotate(0deg)' },
          '5%, 15%, 25%': { transform: 'rotate(-10deg)' },
          '10%, 20%, 30%': { transform: 'rotate(10deg)' },
        },
        'attention-pulse': {
          '0%': { transform: 'scale(0.75)', opacity: '0.55' },
          '70%, 100%': { transform: 'scale(1.85)', opacity: '0' },
        }
      },
      animation: {
        'fade-in': 'fade-in 0.25s ease-out forwards',
        'fade-in-up': 'fade-in-up 0.3s ease-out forwards',
        'marquee': 'marquee 25s linear infinite',
        'bell-ring': 'bell-ring 2.6s ease-in-out infinite',
        'attention-pulse': 'attention-pulse 2.4s ease-out infinite',
      }
    },
  },
  plugins: [],
}