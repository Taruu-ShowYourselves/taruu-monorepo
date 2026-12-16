/**
 * Builds the platform outputs from the generated DTCG set (docs/DESIGN_TOKENS.md §2).
 * Run through `pnpm tokens`, which derives the set first. UXY_OUT points a product build
 * at its own directory.
 */
import { join } from 'node:path';

import { defineConfig } from '@terrazzo/cli';
import css from '@terrazzo/plugin-css';
import js from '@terrazzo/plugin-js';

import { nativePlugin } from './src/uxy/native';
import { tailwindBridge } from './src/uxy/tailwind';
import { cssVariable, fluidValue } from './src/uxy/css';

const out = process.env.UXY_OUT ?? join(import.meta.dirname, 'generated');

const DARK = ['color.**', 'shadow.**'];
const REDUCED = ['motion.**', 'transition.**'];

export default defineConfig({
  tokens: [join(out, 'uxy.resolver.json')],
  outDir: `${out}/`,
  lint: {
    rules: {
      'core/descriptions': 'error',
      'core/required-type': 'error',
      'core/valid-color': 'error',
      'core/valid-dimension': 'error',
      'core/valid-duration': 'error',
      'core/valid-cubic-bezier': 'error',
      'core/valid-shadow': 'error',
    },
  },
  plugins: [
    css({
      filename: 'uxy.css',
      legacyHex: true,
      variableName: cssVariable,
      transform: fluidValue,
      permutations: [
        { input: {}, prepare: (body) => `:root {\n  color-scheme: light;\n  ${body}\n}` },
        {
          input: { theme: 'dark' },
          include: DARK,
          prepare: (body) =>
            `@media (prefers-color-scheme: dark) {\n  :root:not([data-theme="light"]) {\n    color-scheme: dark;\n    ${body}\n  }\n}\n\n[data-theme="dark"] {\n  color-scheme: dark;\n  ${body}\n}`,
        },
        {
          input: { motion: 'reduced' },
          include: REDUCED,
          prepare: (body) =>
            `@media (prefers-reduced-motion: reduce) {\n  :root {\n    ${body}\n  }\n}`,
        },
      ],
    }),
    js({ filename: 'uxy.js' }),
    tailwindBridge(),
    nativePlugin({
      permutations: {
        light: { theme: 'light', motion: 'full' },
        dark: { theme: 'dark', motion: 'full' },
        reduced: { theme: 'light', motion: 'reduced' },
      },
    }),
  ],
});
