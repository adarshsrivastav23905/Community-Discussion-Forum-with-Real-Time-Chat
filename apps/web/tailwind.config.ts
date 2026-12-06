import type { Config } from 'tailwindcss';

export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        mist: '#EDF1F5',
        ink: { DEFAULT: '#16202C', soft: '#223244' },
        slate2: '#5B6878',
        line: '#D5DCE4',
        teal: { DEFAULT: '#0B6E69', soft: '#DCEFEE', deep: '#084F4B' },
        rust: '#B4531A',
      },
      fontFamily: {
        display: ['var(--font-display)', 'system-ui', 'sans-serif'],
        sans: ['var(--font-body)', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [require('@tailwindcss/typography')],
} satisfies Config;
