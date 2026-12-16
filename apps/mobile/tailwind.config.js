const { colors } = require('@sync/design-tokens');
// The Uxy house set (docs/DESIGN_TOKENS.md): plain numbers, dp on device.
const { light: uxy } = require('@sync/design-tokens/uxy.native');

const px = (n) => `${n}px`;
const ms = (n) => `${n}ms`;
const bezier = (b) => `cubic-bezier(${b.join(', ')})`;
const mapValues = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)]));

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
      borderRadius: mapValues(uxy.radius, px),
      // Reel 40: never a hand time; arrivals ease out.
      transitionDuration: mapValues(uxy.motion.duration, ms),
      transitionTimingFunction: mapValues(uxy.motion.ease, bezier),
    },
  },
  plugins: [],
};
