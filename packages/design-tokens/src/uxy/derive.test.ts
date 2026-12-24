/**
 * Acceptance of the Uxy set (docs/DESIGN_TOKENS.md §8) for the house seed and a second brand.
 * The reels' colour, ladder, shadow and scrim rules run through `invariants` (the same checks
 * `pnpm tokens` enforces); the rest are stated here.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { composite, contrast, leastContrast, oklchOf, paint } from './color.ts';
import { CSS_PX_PER_REM, EXT } from './constants.ts';
import { derive, FILES, type Derived } from './derive.ts';
import { merge, tokensOf, type Token, type Tree } from './dtcg.ts';
import { hueDistance } from './hue.ts';
import { invariants } from './invariants.ts';
import { unwrap } from './result.ts';
import { fluidClamp, fluidSize, nestedRadius } from './scale.ts';

const pkg = resolve(__dirname, '../..');
const read = (path: string): Tree => JSON.parse(readFileSync(resolve(pkg, path), 'utf8')) as Tree;

const houseSeed = read('uxy/seed.tokens.json');
const house = unwrap(derive(houseSeed), 'house seed');
const other = unwrap(
  derive(merge(houseSeed, read('uxy/fixtures/brand-b.seed.json'))),
  'brand B seed'
);
const taruu = unwrap(derive(merge(houseSeed, read('uxy/taruu.seed.json'))), 'Taruu seed');

const valueOf = (tree: Tree, path: string): unknown => {
  const found = tokensOf(tree).find(([p]) => p === path);
  if (!found) throw new Error(`${path} missing`);
  return (found[1] as Token).$value;
};
const ms = (tree: Tree, path: string): number => (valueOf(tree, path) as { value: number }).value;
const rem = (tree: Tree, path: string): number => {
  const v = valueOf(tree, path);
  return typeof v === 'string' ? rem(tree, v.slice(1, -1)) : (v as { value: number }).value;
};

describe('D1 drift: the committed set is what the seed derives now', () => {
  it.each(Object.entries(FILES))('generated/%s', (key, file) => {
    expect(read(`generated/${file}`)).toEqual(house.files[key as keyof typeof FILES]);
  });
});

describe('D3 an alias to a themed token is themed itself', () => {
  // A CSS alias resolves where it is declared; one declared only on :root would carry the light
  // value into every dark region.
  it.each([
    ['house', house],
    ['brand B', other],
    ['Taruu', taruu],
  ])('%s: every alias to a token the dark file sets is set by the dark file too', (_, d) => {
    const themed = new Set(tokensOf(d.files.dark).map(([id]) => id));
    const unthemed = tokensOf(d.files.tokens)
      .map(([id, t]) => [id, (t as Token).$value] as const)
      .filter(
        ([id, v]) =>
          typeof v === 'string' &&
          v.startsWith('{') &&
          themed.has(v.slice(1, -1)) &&
          !themed.has(id)
      )
      .map(([id]) => id);
    expect(unthemed).toEqual([]);
  });
});

describe('D2 every token is typed, described and says where it comes from', () => {
  const BASES = new Set(['reel', 'standard', 'house', 'product', 'derived']);
  it.each(
    (['tokens', 'dark', 'reduced'] as const).flatMap((key) => [
      ['house', key, house] as const,
      ['Taruu', key, taruu] as const,
    ])
  )('%s %s', (_, key, d) => {
    const bare = tokensOf(d.files[key]).filter(([, t]) => {
      const ext = t.$extensions?.[EXT] as { reels?: unknown; basis?: string } | undefined;
      return (
        !t.$type || !t.$description || !Array.isArray(ext?.reels) || !BASES.has(ext?.basis ?? '')
      );
    });
    expect(bare.map(([p]) => p)).toEqual([]);
  });
});

describe.each([
  ['house', house],
  ['brand B', other],
] as const)('%s seed', (_, d: Derived) => {
  it('holds every reel rule (C1-C3, E1, E2)', () => {
    expect(invariants(d)).toEqual([]);
  });

  it.each(['light', 'dark'] as const)(
    'C1 %s text.secondary is the softest ink that still reads: a hundredth softer fails',
    (theme) => {
      const p = d[theme];
      const [l, c, h] = oklchOf(p.text.secondary);
      const softer = paint([l + (theme === 'light' ? 0.01 : -0.01), c, h]);
      expect(leastContrast(softer, p.grounds)).toBeLessThan(d.seed.contrast.text);
    }
  );

  it('E2 the day scrim is the least that works: one painted step lighter fails', () => {
    const { surface, scrim } = d.light;
    const lighter = composite(surface.cell, scrim.hex, scrim.alpha - 1 / 255);
    expect(contrast(surface.top, lighter)).toBeLessThan(d.seed.contrast.nonText);
  });

  it('C1 tints are composited at the alpha a browser paints (k / 255)', () => {
    for (const theme of ['light', 'dark'] as const) {
      for (const role of ['primary', 'danger'] as const) {
        const a = d[theme].action[role].tint.alpha;
        expect(Math.round(a * 255)).toBeCloseTo(a * 255, 9);
      }
    }
  });
});

describe('C5 one accent, one meaning (reels 39, 43)', () => {
  const redAccent = (h: number) =>
    unwrap(
      derive(
        merge(houseSeed, {
          seed: {
            color: {
              accent: {
                $type: 'color',
                $value: { colorSpace: 'oklch', components: [0.55, 0.2, h] },
                $description: 'a red accent',
              },
            },
          },
        })
      ),
      'red accent'
    );

  it.each([20, 27.3, 35])('a red accent at %s° moves danger two reserves away', (h) => {
    const d = redAccent(h);
    const { accent, danger } = d.seed.color;
    expect(hueDistance(accent[2], danger[2])).toBeCloseTo(2 * d.seed.hue.reserve, 6);
    expect(invariants(d)).toEqual([]);
  });

  it('danger keeps its lightness and chroma, and leans the way it already leaned', () => {
    const d = redAccent(20);
    expect(d.seed.color.danger[0]).toBe(house.seed.color.danger[0]);
    expect(d.seed.color.danger[1]).toBe(house.seed.color.danger[1]);
    expect(d.seed.color.danger[2]).toBeCloseTo(20 + 2 * d.seed.hue.reserve, 6);
  });

  it('a danger already outside the reserve stays where the seed put it', () => {
    expect(house.seed.color.danger).toEqual(
      (houseSeed as { seed: { color: { danger: { $value: { components: number[] } } } } }).seed
        .color.danger.$value.components
    );
  });
});

describe('M1 motion (reels 32, 40, 44)', () => {
  const t = house.files.tokens;
  const durations = tokensOf(t)
    .filter(([p]) => p.startsWith('motion.duration.'))
    .map(([p]) => p);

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
  it('reduced motion stops every duration, the stagger and the sink, and keeps the loader timing', () => {
    const r = house.files.reduced;
    expect(durations.length).toBeGreaterThan(0);
    for (const p of durations) expect(ms(r, p)).toBe(0);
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
    for (const path of Object.keys(house.seed.space.roles)) {
      expect((rem(t, `space.${path}`) * CSS_PX_PER_REM) % 4).toBe(0);
    }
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
    expect(rem(t, 'radius.card') * CSS_PX_PER_REM).toBe(24);
    expect(nestedRadius(24, 16, 4)).toBe(8);
  });
  it('G2 the tap is at least 44 px and the dense gap fills what a dense control lacks', () => {
    expect(rem(t, 'size.tap') * CSS_PX_PER_REM).toBeGreaterThanOrEqual(44);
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
  it('no role is set under the floor; both endpoints rise with the step', () => {
    const sizes = [...s.type.roles]
      .sort(([, a], [, b]) => a - b)
      .map(([, step]) => fluidSize(s, step));
    for (const f of sizes) expect(f.min).toBeGreaterThanOrEqual(s.type.floor);
    sizes.slice(1).forEach((f, i) => {
      const below = sizes[i] as { min: number; max: number };
      expect(f.min).toBeGreaterThanOrEqual(below.min);
      expect(f.max).toBeGreaterThanOrEqual(below.max);
    });
  });
  it("a figure's part two steps under its value reads about two thirds", () => {
    const steps = valueOf(house.files.tokens, 'type.figurePart') as number;
    for (const r of [s.type.ratioMin, s.type.ratioMax]) {
      expect(1 / r ** steps).toBeGreaterThan(0.6);
      expect(1 / r ** steps).toBeLessThan(0.7);
    }
  });
});

describe('N1 native entry', () => {
  const req = createRequire(import.meta.url);
  type Group = Record<string, Record<string, Record<string, unknown>>>;
  const native = req(resolve(pkg, 'generated/uxy.native.cjs')) as Record<
    string,
    Record<string, Group>
  >;

  it('require() gives one complete set per theme and motion', () => {
    expect(Object.keys(native).sort()).toEqual(['dark', 'light']);
    for (const theme of ['light', 'dark']) {
      expect(Object.keys(native[theme] ?? {}).sort()).toEqual(['full', 'reduced']);
    }
  });
  it('plain numbers and painted colours', () => {
    expect(native.light?.full?.size?.tap).toBe(44);
    expect(native.dark?.reduced?.motion).toMatchObject({ duration: { swap: 0 } });
    expect(native.dark?.full?.color).toMatchObject({ surface: { top: house.dark.surface.top } });
  });
});

describe('product seeds: a fixed base and a night of its own (Beneath)', () => {
  const number = (value: number) => ({ $type: 'number', $value: value, $description: 'test seed' });

  it('G a step that shrinks as the viewport grows still writes its clamp lower bound first', () => {
    expect(fluidClamp({ min: 0.8333, max: 0.8 }, 22.5, 90)).toMatch(
      /^clamp\(0\.8rem, .+vw, 0\.8333rem\)$/
    );
    const fixed = unwrap(
      derive(
        merge(houseSeed, {
          seed: {
            type: {
              baseMax: {
                $type: 'dimension',
                $value: { value: 1, unit: 'rem' },
                $description: 'test seed',
              },
            },
          },
        })
      ),
      'fixed-base seed'
    );
    expect(invariants(fixed)).toEqual([]);
    const { fluidMin, fluidMax } = fixed.seed.layout;
    const crossed = fixed.seed.type.roles
      .map(([role, step]) => [role, fluidClamp(fluidSize(fixed.seed, step), fluidMin, fluidMax)])
      .filter(([, clamp]) => {
        const bounds = /^clamp\(([\d.]+)rem, .+, ([\d.]+)rem\)$/.exec(clamp ?? '');
        return bounds !== null && Number(bounds[1]) > Number(bounds[2]);
      });
    expect(crossed).toEqual([]);
  });

  it("C night surfaces and ink stand in the seed's night hue when it names one", () => {
    const water = unwrap(
      derive(
        merge(houseSeed, {
          seed: {
            color: {
              ink: {
                $type: 'color',
                $value: { colorSpace: 'oklch', components: [0.3, 0.04, 53] },
                $description: 'test seed: a warm brown ink',
              },
            },
            night: { hue: number(220), chroma: number(0.03) },
          },
        })
      ),
      'night-hue seed'
    );
    expect(invariants(water)).toEqual([]);
    for (const hex of [
      water.dark.surface.ground,
      water.dark.surface.raised,
      water.dark.text.primary,
    ]) {
      expect(Math.abs(oklchOf(hex)[2] - 220)).toBeLessThan(12);
    }
    // The day keeps the ink's own hue.
    expect(Math.abs(oklchOf(water.light.text.primary)[2] - 53)).toBeLessThan(12);
  });

  it("C the night ink takes its own hue and chroma when the seed names them, the surfaces the night's", () => {
    const water = unwrap(
      derive(
        merge(houseSeed, {
          seed: {
            night: {
              hue: number(232),
              chroma: number(0.022),
              inkHue: number(220),
              inkChroma: number(0.008),
            },
          },
        })
      ),
      'night-ink seed'
    );
    expect(invariants(water)).toEqual([]);
    expect(Math.abs(oklchOf(water.dark.surface.ground)[2] - 232)).toBeLessThan(12);
    const [, chroma, hue] = oklchOf(water.dark.text.primary);
    expect(Math.abs(chroma - 0.008)).toBeLessThan(0.004);
    expect(Math.abs(hue - 220)).toBeLessThan(15);
  });

  it('a night hue outside the circle is refused', () => {
    const bad = derive(merge(houseSeed, { seed: { night: { hue: number(400) } } }));
    expect(bad.ok ? [] : bad.error).toEqual([expect.stringContaining('seed.night.hue')]);
  });
});
