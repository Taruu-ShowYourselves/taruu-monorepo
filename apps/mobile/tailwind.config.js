const { colors } = require('@sync/design-tokens');
// Taruu's Uxy set (uxy/taruu.seed.json over the house seed, docs/DESIGN_TOKENS.md §11): plain numbers, dp on device. Static classes take
// the light, full-motion set; the app reads `dark.*` and `*.reduced` at runtime.
const uxyNative = require('@sync/design-tokens/taruu/uxy.native');
const { kebabPath } = require('@sync/design-tokens/uxy');

const uxy = uxyNative.light.full;
const px = (n) => `${n}px`;
const ms = (n) => `${n}ms`;
const bezier = (b) => `cubic-bezier(${b.join(', ')})`;
const theme = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [kebabPath(k), f(v)]));

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        primary: colors.primary,
        secondary: colors.secondary,
        accent: colors.accent,
        neutral: colors.neutral,
        success: colors.success,
        error: colors.error,
        warning: colors.warning,
      },
      fontFamily: {
        heebo: ['Heebo'],
        assistant: ['Assistant'],
      },
      // Reel 42: the least hit area (min-h-tap, min-w-tap); reel 29/38: one radius family.
      minHeight: { tap: px(uxy.size.tap) },
      minWidth: { tap: px(uxy.size.tap) },
      borderRadius: theme(uxy.radius, px),
      // Reel 40: never a hand time; arrivals ease out. Same defaults as the web bridge.
      transitionDuration: {
        DEFAULT: ms(uxy.motion.duration.hover),
        ...theme(uxy.motion.duration, ms),
      },
      transitionTimingFunction: {
        DEFAULT: bezier(uxy.motion.ease.out),
        ...theme(uxy.motion.ease, bezier),
      },
    },
  },
  plugins: [],
};
