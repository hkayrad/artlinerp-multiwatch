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
        // Page-area enter (2026-12-09): fade + 8px rise for route changes
        // (App page transitions), on the fade-in family's signature curve.
        'page-in': {
          '0%': { transform: 'translateY(8px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
      },
      animation: {
        'fade-in': 'fade-in 150ms ease-out',
        // Drawer slides ride the same 300ms / ease-in-out as the DrawerShell
        // width collapse (2026-12-09 retune): on the old 180ms expo-out the
        // opacity leg finished in ~60ms, so opens popped to full visibility
        // and exits emptied early while the panel was still wide.
        'slide-in-left': 'slide-in-left 300ms ease-in-out',
        'slide-in-right': 'slide-in-right 300ms ease-in-out',
        'slide-out-left': 'slide-out-left 300ms ease-in-out forwards',
        'slide-out-right': 'slide-out-right 300ms ease-in-out forwards',
        'toast-in': 'toast-in 180ms cubic-bezier(0.16, 1, 0.3, 1)',
        // No fill-mode: after the animation the element reverts to base
        // styles, so no transform is retained — a retained transform would
        // become the containing block for fixed-position descendants (the
        // mobile drawer overlays) for the element's whole life. 200ms: page
        // swaps read snappier than the 300ms drawer glides (2026-12-09).
        'page-in': 'page-in 200ms cubic-bezier(0.16, 1, 0.3, 1)',
      },
    },
  },
  plugins: [],
}
