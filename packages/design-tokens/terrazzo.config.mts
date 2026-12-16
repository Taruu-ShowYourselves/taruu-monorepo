/**
 * Builds the platform outputs from the generated DTCG set (docs/DESIGN_TOKENS.md §2).
 * Run through `pnpm tokens`, which derives the set first. UXY_OUT points a product build
 * at its own directory.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { defineConfig } from '@terrazzo/cli';
import css from '@terrazzo/plugin-css';
import js from '@terrazzo/plugin-js';

import { cssVariable, fluidValue } from './src/uxy/css.ts';
import { FILES } from './src/uxy/derive.ts';
import { tokensOf, type Tree } from './src/uxy/dtcg.ts';
import { nativePlugin } from './src/uxy/native.ts';
import { tailwindBridge } from './src/uxy/tailwind.ts';

const out = process.env.UXY_OUT ?? join(import.meta.dirname, 'generated');

/** The token ids an override file sets: exactly what its CSS block must carry. */
const idsOf = (file: string): string[] =>
  tokensOf(JSON.parse(readFileSync(join(out, file), 'utf8')) as Tree).map(([id]) => id);

const THEMED = idsOf(FILES.dark);
const MOTION = idsOf(FILES.reduced);

const block = (selector: string, scheme: string | undefined, body: string, indent = ''): string =>
  `${indent}${selector} {\n${scheme ? `${indent}  color-scheme: ${scheme};\n` : ''}${indent}  ${body}\n${indent}}`;

export default defineConfig({
  tokens: [join(out, FILES.resolver)],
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
        // Light by default: a page opts into dark, it is never turned dark under it.
        { input: {}, prepare: (body) => block(':root', 'light', body) },
        // A light region inside a dark one.
        {
          input: { theme: 'light' },
          include: THEMED,
          prepare: (body) => block('[data-theme="light"]', 'light', body),
        },
        // Dark when asked, or when the page follows the system and the system is dark.
        {
          input: { theme: 'dark' },
          include: THEMED,
          prepare: (body) =>
            `${block('[data-theme="dark"]', 'dark', body)}\n\n@media (prefers-color-scheme: dark) {\n${block(
              '[data-theme="system"]',
              'dark',
              body,
              '  '
            )}\n}`,
        },
        {
          input: { motion: 'reduced' },
          include: MOTION,
          prepare: (body) =>
            `@media (prefers-reduced-motion: reduce) {\n${block(':root', undefined, body, '  ')}\n}`,
        },
      ],
    }),
    js({ filename: 'uxy.mjs' }),
    tailwindBridge(),
    nativePlugin({
      permutations: {
        'light.full': { theme: 'light', motion: 'full' },
        'light.reduced': { theme: 'light', motion: 'reduced' },
        'dark.full': { theme: 'dark', motion: 'full' },
        'dark.reduced': { theme: 'dark', motion: 'reduced' },
      },
    }),
  ],
});
