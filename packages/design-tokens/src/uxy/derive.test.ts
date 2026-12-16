/**
 * Acceptance of the Uxy set (docs/DESIGN_TOKENS.md §8). Each test states a reel's rule
 * as an invariant over what derive produces, for the house seed and a second brand.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { composite, contrast, leastContrast, lightnessOf, oklchOf, paint } from './color';
import { HEIGHTS, shadowLadder } from './depth';
import { derive, FILES, type Derived } from './derive';
import { merge, tokensOf, type Token, type Tree } from './dtcg';
import { ROLES, SURFACES, type Palette } from './palette';
import { unwrap } from './result';
import { fluidSize, nestedRadius, SPACE_ROLES, TYPE_ROLES } from './scale';

const pkg = resolve(__dirname, '../..');
const read = (path: string): Tree => JSON.parse(readFileSync(resolve(pkg, path), 'utf8')) as Tree;

const houseSeed = read('uxy/seed.tokens.json');
const brandB = merge(houseSeed, read('uxy/fixtures/brand-b.seed.json'));

const house = unwrap(derive(houseSeed), 'house seed');
const other = unwrap(derive(brandB), 'brand B seed');

const valueOf = (tree: Tree, path: string): unknown => {
  const found = tokensOf(tree).find(([p]) => p === path);
  if (!found) throw new Error(`${path} missing`);
  return (found[1] as Token).$value;
};
const ms = (tree: Tree, path: string): number => (valueOf(tree, path) as { value: number }).value;
const rem = (tree: Tree, path: string): number => {
  const v = valueOf(tree, path);
  if (typeof v === 'string') return rem(tree, v.slice(1, -1));
  return (v as { value: number }).value;
};

describe('D1 drift: the committed set is what the seed derives now', () => {
  it.each(Object.entries(FILES))('generated/%s', (key, file) => {
    expect(read(`generated/${file}`)).toEqual(house.files[key as keyof typeof FILES]);
  });
});

describe('D2 every token is typed and described', () => {
  it.each(['tokens', 'dark', 'reduced'] as const)('%s', (key) => {
    const bare = tokensOf(house.files[key]).filter(([, t]) => !t.$type || !t.$description);
    expect(bare.map(([p]) => p)).toEqual([]);
  });
});

const palettesOf = (d: Derived): ReadonlyArray<readonly [string, Palette]> => [
  ['light', d.light],
  ['dark', d.dark],
];

describe.each([
  ['house', house],
  ['brand B', other],
])('%s seed', (_, d) => {
  describe.each(palettesOf(d))('%s theme', (__, p) => {
    const surfaces = SURFACES.map((s) => p.surface[s]);

    it('C1 every word reads >= 4.5:1 on every ground it can stand on (reels 07, 12, 43)', () => {
      const t = d.seed.contrast.text;
      expect(leastContrast(p.text.primary, p.grounds)).toBeGreaterThanOrEqual(t);
      expect(leastContrast(p.text.secondary, p.grounds)).toBeGreaterThanOrEqual(t);
      for (const r of ROLES) {
        expect(leastContrast(p.action[r].ink, p.grounds)).toBeGreaterThanOrEqual(t);
        expect(contrast(p.action[r].fill, p.action[r].on)).toBeGreaterThanOrEqual(t);
      }
    });

    it('C1 secondary is the softest ink that still reads: a hundredth softer fails', () => {
      const [l, c, h] = oklchOf(p.text.secondary);
      const softer = paint([l + (p.theme === 'light' ? 0.01 : -0.01), c, h]);
      expect(leastContrast(softer, p.grounds)).toBeLessThan(d.seed.contrast.text);
    });

    it('C2 edges, marks and focus read >= 3:1 on every surface (reels 12, 43)', () => {
      const n = d.seed.contrast.nonText;
      expect(leastContrast(p.line.strong, p.grounds)).toBeGreaterThanOrEqual(n);
      expect(leastContrast(p.focus, surfaces)).toBeGreaterThanOrEqual(n);
      for (const r of ROLES)
        expect(leastContrast(p.action[r].mark, surfaces)).toBeGreaterThanOrEqual(n);
    });

    it('C2 a divider is present but quiet (reel 04)', () => {
      expect(leastContrast(p.line.subtle, surfaces)).toBeGreaterThanOrEqual(d.seed.contrast.line);
      expect(leastContrast(p.line.subtle, surfaces)).toBeLessThan(d.seed.contrast.nonText);
    });

    it('E1 no shadow is black (reel 00)', () => {
      expect(p.shadowInk).not.toBe('#000000');
      expect(p.scrim.hex).not.toBe('#000000');
    });
  });

  it('C3 by night each height is lighter and reads as separate (reel 26)', () => {
    const ladder = SURFACES.map((s) => d.dark.surface[s]);
    ladder.slice(1).forEach((above, i) => {
      const below = ladder[i] as string;
      expect(lightnessOf(above)).toBeGreaterThan(lightnessOf(below));
      expect(contrast(above, below)).toBeGreaterThanOrEqual(d.seed.contrast.well);
    });
  });

  it('C3 by day height is told by shadow, so the held surfaces share the paper (reel 00)', () => {
    const held = (['cell', 'raised', 'float', 'top'] as const).map((s) => d.light.surface[s]);
    expect(new Set(held).size).toBe(1);
  });

  it('E1 higher surfaces fall further and softer, never darker (reel 00)', () => {
    const ladder = shadowLadder(d.seed);
    HEIGHTS.slice(1).forEach((h, i) => {
      const [, lift] = ladder[h];
      const [, below] = ladder[HEIGHTS[i] as (typeof HEIGHTS)[number]];
      expect(lift.y).toBeGreaterThan(below.y);
      expect(lift.blur).toBeGreaterThan(below.blur);
      expect(lift.alpha).toBeLessThanOrEqual(below.alpha);
    });
  });

  it('E1 by day the dimmed page reads as apart from the modal, at the least share (reel 26)', () => {
    const { surface, scrim } = d.light;
    const dimmed = composite(surface.cell, scrim.hex, scrim.alpha);
    expect(contrast(surface.top, dimmed)).toBeGreaterThanOrEqual(d.seed.contrast.nonText);
    const lighter = composite(surface.cell, scrim.hex, scrim.alpha - 0.02);
    expect(contrast(surface.top, lighter)).toBeLessThan(d.seed.contrast.nonText);
  });

  it('E1 by night the scrim brings a raised surface to the ground (reel 26)', () => {
    const { surface, scrim } = d.dark;
    expect(scrim.hex).toBe(surface.well);
    expect(lightnessOf(composite(surface.raised, scrim.hex, scrim.alpha))).toBeLessThanOrEqual(
      lightnessOf(surface.ground)
    );
  });
});

describe('M1 motion (reels 32, 40, 44)', () => {
  const t = house.files.tokens;
  it("a control's answer sits in the 200-300 ms band", () => {
    for (const d of ['hover', 'swap', 'exit']) {
      expect(ms(t, `motion.duration.${d}`)).toBeGreaterThanOrEqual(200);
      expect(ms(t, `motion.duration.${d}`)).toBeLessThanOrEqual(300);
    }
  });
  it('the press is answered within 100 ms', () => {
    expect(ms(t, 'motion.duration.press')).toBeLessThanOrEqual(100);
  });
  it('a loader waits before it shows and holds once shown', () => {
    expect(ms(t, 'motion.loader.delay')).toBeLessThan(ms(t, 'motion.loader.hold'));
  });
  it('the stagger cap is one arrival', () => {
    expect(valueOf(t, 'motion.stagger.cap')).toBe('{motion.duration.enter}');
  });
  it('reduced motion stops movement, loops and the spinner, and keeps the loader timing', () => {
    const r = house.files.reduced;
    for (const d of ['press', 'hover', 'swap', 'exit', 'enter', 'scene', 'spin', 'loop'])
      expect(ms(r, `motion.duration.${d}`)).toBe(0);
    expect(ms(r, 'motion.stagger.step')).toBe(0);
    expect(valueOf(r, 'motion.press.scale')).toBe(1);
    expect(tokensOf(r).some(([p]) => p.startsWith('motion.loader'))).toBe(false);
  });
  it('arrivals ease out, never overshoot', () => {
    const [, y1, , y2] = valueOf(t, 'motion.ease.out') as number[];
    expect(Math.max(y1 ?? 0, y2 ?? 0)).toBeLessThanOrEqual(1);
  });
});

describe('G geometry (reels 08, 12, 17, 25, 29, 38, 42)', () => {
  const t = house.files.tokens;
  it('G1 inside a group is nearer than around it', () => {
    expect(rem(t, 'space.near')).toBeLessThan(rem(t, 'space.row'));
    expect(rem(t, 'space.row')).toBeLessThan(rem(t, 'space.group'));
    expect(rem(t, 'space.pad.row')).toBeLessThan(rem(t, 'space.pad.card'));
    expect(rem(t, 'space.pad.card')).toBeLessThan(rem(t, 'space.pad.tile'));
  });
  it('G1 every role names a step of the 4 px grid', () => {
    for (const { step } of Object.values(SPACE_ROLES))
      expect((rem(t, `space.${step}`) * 16) % 4).toBe(0);
  });
  it('G2 one radius family, ascending', () => {
    const family = ['mark', 'chip', 'field', 'card', 'tile'].map((r) => rem(t, `radius.${r}`));
    family.slice(1).forEach((r, i) => expect(r).toBeGreaterThan(family[i] as number));
  });
  it('G2 a card and a tile hold a field concentrically at their own padding (reels 12, 29, 38)', () => {
    const chip = rem(t, 'radius.chip');
    const field = rem(t, 'radius.field');
    expect(nestedRadius(rem(t, 'radius.card'), rem(t, 'space.pad.card'), chip)).toBeCloseTo(
      field,
      6
    );
    expect(nestedRadius(rem(t, 'radius.tile'), rem(t, 'space.pad.tile'), chip)).toBeCloseTo(
      field,
      6
    );
  });
  it("G2 reel 12's own case: 24 outer, 16 inset, 8 inner", () => {
    expect(rem(t, 'radius.card') * 16).toBe(24);
    expect(nestedRadius(24, 16, 4)).toBe(8);
  });
  it('G2 the tap is 44 px and the dense gap fills what a dense control lacks', () => {
    expect(rem(t, 'size.tap') * 16).toBeGreaterThanOrEqual(44);
    expect(rem(t, 'size.tapGap')).toBeCloseTo(rem(t, 'size.tap') - rem(t, 'size.control.dense'), 6);
  });
});

describe('T1 type (reels 17, 35, 41)', () => {
  const s = house.seed;
  it('the ratio stays within 1.2-1.25 at both endpoints', () => {
    for (const r of [s.type.ratioMin, s.type.ratioMax]) {
      expect(r).toBeGreaterThanOrEqual(1.2);
      expect(r).toBeLessThanOrEqual(1.25);
    }
  });
  it('no role is set under the floor, and sizes rise with the step', () => {
    const sizes = TYPE_ROLES.map(([, step]) => fluidSize(s, step));
    for (const f of sizes) expect(f.min).toBeGreaterThanOrEqual(s.type.floor);
    sizes
      .slice(1)
      .forEach((f, i) => expect(f.max).toBeGreaterThanOrEqual((sizes[i] as { max: number }).max));
  });
  it("a figure's part is two steps under its value: about two thirds", () => {
    const part = 1 / s.type.ratioMax ** 2;
    expect(part).toBeGreaterThan(0.6);
    expect(part).toBeLessThan(0.7);
  });
});

describe('N1 native entry', () => {
  it('require() gives plain numbers per theme', () => {
    const req = createRequire(import.meta.url);
    const native = req(resolve(pkg, 'generated/uxy.native.cjs')) as Record<
      string,
      Record<string, Record<string, unknown>>
    >;
    expect(native.light?.size?.tap).toBe(44);
    expect(native.reduced?.motion).toMatchObject({ duration: { swap: 0 } });
    expect(native.dark?.color).toMatchObject({ surface: { top: house.dark.surface.top } });
  });
});
