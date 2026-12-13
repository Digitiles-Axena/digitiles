import type { Config } from 'tailwindcss';
import animate from 'tailwindcss-animate';

const c = (v: string) => `rgb(var(--${v}) / <alpha-value>)`;

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    screens: { xs: '390px', sm: '640px', md: '768px', lg: '1024px', xl: '1280px', '2xl': '1440px' },
    container: {
      center: true,
      padding: { DEFAULT: '1rem', md: '1.5rem', xl: '3rem' },
      screens: { '2xl': '1440px' },
    },
    extend: {
      colors: {
        surface: c('surface'),
        card: c('card'),
        border: c('border'),
        text: { DEFAULT: c('text'), muted: c('text-muted') },
        primary: {
          DEFAULT: c('primary'),
          fg: c('primary-fg'),
          tint: c('primary-tint'),
          'on-tint': c('primary-on-tint'),
        },
        success: { DEFAULT: c('success'), fg: c('success-fg'), tint: c('success-tint') },
        warning: { fg: c('warning-fg'), tint: c('warning-tint') },
        danger: { DEFAULT: c('danger'), tint: c('danger-tint') },
        fill: { subtle: c('fill-subtle'), warm: c('fill-warm') },
        navy: c('navy'),
      },
      fontFamily: {
        sans: ['"Noto Sans Bengali"', '"Noto Sans"', 'Arial', 'sans-serif'],
      },
      // Compact Bengali-first sizes from the screens (Section 4). Line height ≈1.5 so conjuncts never clip.
      fontSize: {
        '2xs': ['9px', '1.5'],
        xs: ['11px', '1.5'],
        sm: ['12px', '1.5'],
        base: ['13px', '1.55'],
        md: ['15px', '1.5'],
        lg: ['18px', '1.45'],
        logo: ['21px', '1.3'],
        xl: ['26px', '1.4'],
        '2xl': ['30px', '1.35'],
      },
      borderRadius: { card: '12px', ctl: '7px', pill: '999px' },
      height: { header: '76px', ctl: '42px', badge: '26px' },
      boxShadow: { overlay: '0 12px 32px -8px rgb(23 32 51 / 0.22)' },
      transitionDuration: { calm: '200ms' },
      keyframes: {
        shimmer: { '0%': { backgroundPosition: '-400px 0' }, '100%': { backgroundPosition: '400px 0' } },
      },
      animation: { shimmer: 'shimmer 1.4s linear infinite' },
    },
  },
  plugins: [animate],
};
export default config;
