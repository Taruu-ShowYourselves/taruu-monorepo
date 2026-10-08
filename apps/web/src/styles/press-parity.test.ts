/**
 * The press language has one source, `press` in @sync/design-tokens
 * (docs/REAL_TIME_DIFFUSION_UI.md §4); tokens.css is its hand-written CSS face.
 * This test keeps the face true to the table.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { press } from '@sync/design-tokens';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(__dirname, 'tokens.css'), 'utf8');

/** Every `--np-*` declaration, first occurrence wins (the `:root` block). */
const declared = new Map<string, string>();
for (const [, name, value] of css.matchAll(/--np-([a-z0-9-]+):\s*([^;]+);/g)) {
  if (name !== undefined && value !== undefined && !declared.has(name)) declared.set(name, value.trim());
}

const REM = 16;
const px = (value: string): number =>
  value.endsWith('rem') ? parseFloat(value) * REM : parseFloat(value);

describe('the press tokens in tokens.css', () => {
  it('print the palette of the press table', () => {
    for (const [name, hex] of Object.entries(press.colors)) {
      expect(declared.get(name)?.toUpperCase(), `--np-${name}`).toBe(hex.toUpperCase());
    }
  });

  // A face may lead with its self-hosted next/font variable (layout.tsx), whose
  // fallback is the family itself: either way the press font is named first.
  it('name the press fonts first in each family', () => {
    for (const [role, family] of Object.entries(press.fonts)) {
      expect(declared.get(`font-${role}`), `--np-font-${role}`).toMatch(
        new RegExp(`^(?:var\\(--font-[a-z-]+, )?'${family}'`)
      );
    }
  });

  it('draw the press rules', () => {
    expect(px(declared.get('rule-hair')!)).toBe(press.rules.hair);
    expect(px(declared.get('rule')!)).toBe(press.rules.rule);
    expect(px(declared.get('rule-heavy')!)).toBe(press.rules.heavy);
    expect(px(declared.get('rule-masthead')!)).toBe(press.rules.masthead);
  });

  it('round with the press radii, at the press measure', () => {
    expect(px(declared.get('radius-card')!)).toBe(press.radii.card);
    expect(px(declared.get('radius-pill')!)).toBe(press.radii.pill);
    expect(px(declared.get('container')!)).toBe(press.container);
  });

  it('move on the press curve', () => {
    const [x1, y1, x2, y2] = press.motion.ease;
    expect(declared.get('ease')).toBe(`cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`);
    expect(px(declared.get('dur-snap')!)).toBe(press.motion.durationSnapMs);
    expect(px(declared.get('dur')!)).toBe(press.motion.durationMs);
  });
});
