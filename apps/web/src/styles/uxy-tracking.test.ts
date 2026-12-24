/**
 * Letter spacing reads the Uxy tracking tokens as they are (docs/DESIGN_TOKENS.md §11.6): the CSS
 * set declares each as an em length, so a stylesheet writes `letter-spacing: var(--uxy-type-
 * tracking-<role>)`. Multiplying one by 1em (an em times an em) is invalid, and the browser drops
 * the declaration: the headline loses its tracking with no error anywhere.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..');

const stylesheets = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return stylesheets(path);
    return entry.name.endsWith('.css') ? [path] : [];
  });

/** A tracking token multiplied into an em, directly or through a property that carries it. */
const MULTIPLIED = [
  /calc\([^;]*var\(--uxy-type-tracking-[a-z-]+\)[^;]*\*[^;]*\)/,
  /letter-spacing:[^;]*\*\s*1em/,
];

describe('letter spacing reads the tracking tokens as lengths', () => {
  it('no stylesheet multiplies a tracking token', () => {
    const misuses = stylesheets(SRC).flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, i) =>
          MULTIPLIED.some((rule) => rule.test(line)) ? [`${relative(SRC, file)}:${i + 1}`] : []
        )
    );
    expect(misuses).toEqual([]);
  });
});
