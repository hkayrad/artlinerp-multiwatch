/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Semantic surface tokens — CSS variables defined in src/index.css.
        // Channel form (r g b) keeps Tailwind opacity modifiers working.
        // Note: `page`, not `base` — `text-base` is a built-in font-size utility.
        page: 'rgb(var(--color-page) / <alpha-value>)',
        surface: 'rgb(var(--color-surface) / <alpha-value>)',
        raised: 'rgb(var(--color-raised) / <alpha-value>)',
        line: 'rgb(var(--color-line) / <alpha-value>)',
        'line-soft': 'rgb(var(--color-line-soft) / <alpha-value>)',
        konoha: {
          DEFAULT: '#10b981',
          dark: '#059669',
          light: '#34d399',
        },
        suna: {
          DEFAULT: '#eab308',
          dark: '#ca8a04',
          light: '#fde047',
        },
        kick: '#53fc18',
        twitch: '#a970ff',
      },
      fontFamily: {
        // §4.2: Inter is the site-wide UI face; JetBrains Mono stays loaded
        // (index.html) and is consumed only via `font-mono` on numerals/meta
        // (viewer counts, channel handles, kbd chips).
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'slide-in-left': {
          '0%': { transform: 'translateX(-16px)', opacity: '0' },
          '100%': { transform: 'translateX(0)', opacity: '1' },
        },
        'slide-in-right': {
          '0%': { transform: 'translateX(16px)', opacity: '0' },
          '100%': { transform: 'translateX(0)', opacity: '1' },
        },
        // Drawer exit counterparts — consumed by DrawerShell (src/components/ui/),
        // which keeps the drawer mounted until the exit animation ends.
        // `forwards` fill keeps the panel hidden between animation end and unmount.
        'slide-out-left': {
          '0%': { transform: 'translateX(0)', opacity: '1' },
          '100%': { transform: 'translateX(-16px)', opacity: '0' },
        },
        'slide-out-right': {
          '0%': { transform: 'translateX(0)', opacity: '1' },
          '100%': { transform: 'translateX(16px)', opacity: '0' },
        },
        'toast-in': {
          '0%': { transform: 'translateY(8px) scale(0.97)', opacity: '0' },
          '100%': { transform: 'translateY(0) scale(1)', opacity: '1' },
        },
      },
      animation: {
        'fade-in': 'fade-in 150ms ease-out',
        'slide-in-left': 'slide-in-left 180ms cubic-bezier(0.16, 1, 0.3, 1)',
        'slide-in-right': 'slide-in-right 180ms cubic-bezier(0.16, 1, 0.3, 1)',
        'slide-out-left': 'slide-out-left 180ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'slide-out-right': 'slide-out-right 180ms cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'toast-in': 'toast-in 180ms cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
}
