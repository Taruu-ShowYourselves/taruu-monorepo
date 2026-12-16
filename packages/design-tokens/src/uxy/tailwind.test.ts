/** The Tailwind v4 bridge compiles, and its utilities read the --uxy-* properties uxy.css defines. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { compile } from 'tailwindcss';
import { describe, expect, it } from 'vitest';

const generated = resolve(__dirname, '../../generated');
const bridge = readFileSync(resolve(generated, 'uxy.tailwind.css'), 'utf8');
const css = readFileSync(resolve(generated, 'uxy.css'), 'utf8');

const utilities = async (candidates: readonly string[]): Promise<string> => {
  const { build } = await compile(`${bridge}\n@tailwind utilities;\n`);
  return build([...candidates]);
};

describe('Tailwind v4 bridge', () => {
  it('every property it reads is defined by uxy.css', () => {
    const read = [...bridge.matchAll(/var\((--uxy-[a-z0-9-]+)\)/g)].map((m) => m[1]);
    const defined = new Set([...css.matchAll(/(--uxy-[a-z0-9-]+):/g)].map((m) => m[1]));
    expect(read.filter((v) => !defined.has(v))).toEqual([]);
  });

  it.each([
    ['bg-surface-raised', 'var(--uxy-color-surface-raised)'],
    ['text-text-secondary', 'var(--uxy-color-text-secondary)'],
    ['rounded-card', 'var(--uxy-radius-card)'],
    ['shadow-float', '--uxy-shadow-float'],
    ['p-pad-card', 'var(--uxy-space-pad-card)'],
    ['gap-group', 'var(--uxy-space-group)'],
    ['ease-out', 'var(--uxy-motion-ease-out)'],
    ['text-body', 'var(--uxy-type-size-body)'],
    ['font-heading', 'var(--uxy-font-weight-heading)'],
  ])('%s reads %s', async (candidate, expected) => {
    expect(await utilities([candidate])).toContain(expected);
  });

  it('the thumb breakpoint is a literal media query', async () => {
    expect(await utilities(['thumb:flex'])).toMatch(/@media \(width >= 40rem\)/);
  });

  it('numbered spacing stays multiples of the 4 px base', async () => {
    expect(await utilities(['p-4'])).toContain('calc(var(--uxy-space-1) * 4)');
  });
});
