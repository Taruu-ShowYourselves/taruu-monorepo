/**
 * The categorical series and the status scale (docs/DESIGN_TOKENS.md §3 "series hues", "series
 * order", "color.status.*"; §5 "categorical series"). The colour-vision model is held to fixtures
 * computed by an independent implementation of the same model (the dataviz palette validator).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { contrast, leastContrast, oklchOf, type Hex } from './color.ts';
import { deltaE, simulate } from './cvd.ts';
import { derive, type Derived } from './derive.ts';
import { merge, tokensOf, type Token, type Tree } from './dtcg.ts';
import { EXT } from './constants.ts';
import {
  distinctRoles,
  freeArcs,
  HUE_EPS,
  hueDistance,
  reservedHues,
  sharesReserve,
  paintedOutside,
} from './hue.ts';
import { readSeed } from './seed.ts';
import { invariants } from './invariants.ts';
import { SERIES_SLOTS, UXY_POLICY } from './policy.ts';
import { ok, unwrap, type Result } from './result.ts';
import { seriesHues, seriesOrder } from './series.ts';

const pkg = resolve(__dirname, '../..');
const read = (path: string): Tree => JSON.parse(readFileSync(resolve(pkg, path), 'utf8')) as Tree;
const houseSeed = read('uxy/seed.tokens.json');
/** A set in the house mode: its palettes carry the derived series and the solved good status. */
const seriesMode = (d: Derived) => {
  const { light, dark, series } = d;
  if (light.kind !== 'series' || dark.kind !== 'series' || series === null)
    throw new Error('a palette-mode set has no derived series');
  return { ...d, light, dark, series };
};

const house = seriesMode(unwrap(derive(houseSeed), 'house seed'));
/** The second series-mode brand (Taruu brings its own families: palette.test.ts). */
const brandB = seriesMode(
  unwrap(derive(merge(houseSeed, read('uxy/fixtures/brand-b.seed.json'))), 'brand B seed')
);

const valueAt = (tree: Tree, path: string): unknown => {
  const found = tokensOf(tree).find(([p]) => p === path);
  if (!found) throw new Error(`${path} missing`);
  return (found[1] as Token).$value;
};

describe('the colour-vision model (Machado 2009, OKLab)', () => {
  it('simulates in linear light and clips: pure red under protanopia', () => {
    const [r, g, b] = simulate('#ff0000', 'protan');
    expect(r).toBeCloseTo(0.152286, 6);
    expect(g).toBeCloseTo(0.114503, 6);
    expect(b).toBe(0);
  });

  it('agrees with an independent implementation of the same model', () => {
    // Fixtures: the dataviz palette validator on the same pair.
    expect(deltaE('#886ad7', '#007e9a', 'deutan')).toBeCloseTo(9.2, 1);
    expect(deltaE('#886ad7', '#007e9a')).toBeCloseTo(17.2, 1);
  });

  it('reads a colour as no different from itself, under every vision', () => {
    expect(deltaE('#4b7bd0', '#4b7bd0')).toBe(0);
    expect(deltaE('#4b7bd0', '#4b7bd0', 'protan')).toBe(0);
  });
});

describe('S2 the free arcs of the wheel', () => {
  it('leaves the whole wheel when nothing reserves a hue', () => {
    expect(freeArcs([], 15)).toEqual([{ from: 0, width: 360 }]);
  });

  it('reserves each hue ± the reserve, boundaries included', () => {
    expect(freeArcs([30], 15)).toEqual([{ from: 45, width: 330 }]);
  });

  it('merges reserves that cross 0°', () => {
    expect(freeArcs([355, 10], 15)).toEqual([{ from: 25, width: 315 }]);
  });

  it('merges overlapping reserves and keeps the arcs between the rest', () => {
    const arcs = freeArcs([30, 40, 200], 15);
    expect(arcs).toEqual([
      { from: 55, width: 130 },
      { from: 215, width: 160 },
    ]);
  });

  it('leaves nothing when the reserves cover the wheel', () => {
    expect(freeArcs([0, 90, 180, 270], 45)).toEqual([]);
  });
});

describe('S2 the wheel at its edges (floating point)', () => {
  it('reads a reserve that covers the wheel with fractional hues as no arc at all', () => {
    expect(freeArcs([0.7, 120.7, 240.7], 60)).toEqual([]);
  });

  it('merges reserves that only touch, leaving no sliver between them', () => {
    expect(freeArcs([0, 30], 15)).toEqual([{ from: 45, width: 300 }]);
    const [arc, ...rest] = freeArcs([0.1, 30.1], 15);
    expect(rest).toEqual([]);
    expect(arc?.from).toBeCloseTo(45.1, 9);
    expect(arc?.width).toBeCloseTo(300, 9);
  });

  it('counts a hue placed exactly two reserves away, by a sum of fractions, as outside', () => {
    const at = 17.3 + 2 * 15.7;
    expect(sharesReserve([0.5, 0.2, 17.3], [0.5, 0.2, at], 15.7, 0.04)).toBe(false);
    expect(hueDistance(17.3, at)).toBeGreaterThanOrEqual(2 * 15.7 - HUE_EPS);
  });
});

describe("good's hue among the roles", () => {
  const seedWith = (accent: number, danger: number, good: number, reserve: number) =>
    unwrap(
      readSeed(
        merge(houseSeed, {
          seed: {
            color: {
              accent: { $value: { colorSpace: 'oklch', components: [0.55, 0.2, accent] } },
              danger: { $value: { colorSpace: 'oklch', components: [0.58, 0.2, danger] } },
              good: { $value: { colorSpace: 'oklch', components: [0.55, 0.15, good] } },
            },
            hue: { reserve: { $value: reserve } },
          },
        })
      ),
      'seed'
    );

  it('never moves good back into a reserve it left (accent and danger a few reserves apart)', () => {
    // The case one move at a time got wrong: good landed on the accent's own hue.
    const r = distinctRoles(seedWith(28.3, 6, 316.7, 38.5));
    expect(r.ok).toBe(true);
    if (r.ok) {
      const { accent, danger, good } = r.value.color;
      expect(sharesReserve(good, accent, 38.5, 0.04)).toBe(false);
      expect(sharesReserve(good, danger, 38.5, 0.04)).toBe(false);
    }
  });

  it('holds over a sweep of accents, dangers two to four reserves away, and goods all round', () => {
    for (let accent = 0; accent < 360; accent += 23)
      for (const apart of [2, 2.5, 3, 4])
        for (let good = 0; good < 360; good += 37) {
          const r = distinctRoles(seedWith(accent, (accent + apart * 20) % 360, good, 20));
          if (!r.ok) continue; // no legal hue: derive refuses the seed, and says why
          const c = r.value.color;
          expect(sharesReserve(c.good, c.accent, 20, 0.04)).toBe(false);
          expect(sharesReserve(c.good, c.danger, 20, 0.04)).toBe(false);
        }
  });

  it('refuses a seed whose accent and danger leave good no hue', () => {
    const r = distinctRoles(seedWith(0, 180, 90, 90));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.join(' ')).toMatch(/good: no hue lies outside/);
  });

  it('holds good outside the reserves as painted, where painting moves its hue', () => {
    // A green accent puts good on its reserve's edge; painting turns the hue back by ~2.7°.
    const green = seriesMode(
      unwrap(
        derive(
          merge(houseSeed, {
            seed: {
              color: { accent: { $value: { colorSpace: 'oklch', components: [0.65, 0.18, 145] } } },
            },
          })
        ),
        'green accent'
      )
    );
    for (const p of [green.light, green.dark])
      for (const k of ['mark', 'ink'] as const)
        expect(
          hueDistance(oklchOf(p.status.good[k])[2], green.seed.color.accent[2])
        ).toBeGreaterThanOrEqual(2 * green.seed.hue.reserve - HUE_EPS);
    expect(invariants(green)).toEqual([]);
  });

  it('gives a hue up, and says so, when no repaint lands it outside', () => {
    const always = (): Result<Hex> => ok('#3a7d44' as Hex);
    const r = paintedOutside(140, always, [oklchOf('#3a7d44' as Hex)[2]], 20);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/stays inside the reserve/);
  });
});

describe('S2 the series hues', () => {
  it('places one hue per slot, outside every resolved role reserve', () => {
    for (const d of [house, brandB]) {
      const hues = d.light.series.map((x) => x.hue);
      expect(hues).toHaveLength(SERIES_SLOTS.length);
      expect(UXY_POLICY.series).toBe(SERIES_SLOTS.length);
      for (const h of hues)
        for (const r of reservedHues(d.seed))
          expect(hueDistance(h, r)).toBeGreaterThan(d.seed.hue.reserve);
    }
  });

  it('keeps the same hue in a slot in both themes', () => {
    for (const d of [house, brandB])
      expect(d.dark.series.map((x) => x.hue)).toEqual(d.light.series.map((x) => x.hue));
  });

  it('is deterministic: the same seed places the same hues', () => {
    const again = unwrap(seriesHues(brandB.seed), 'hues');
    expect([...again].sort((a, b) => a - b)).toEqual(
      brandB.light.series.map((x) => x.hue).sort((a, b) => a - b)
    );
  });

  it('moves good out of the accent and danger reserves, as danger moves out of the accent', () => {
    for (const d of [house, brandB]) {
      const { accent, danger, good } = d.seed.color;
      expect(hueDistance(good[2], accent[2])).toBeGreaterThanOrEqual(2 * d.seed.hue.reserve - 1e-9);
      expect(hueDistance(good[2], danger[2])).toBeGreaterThanOrEqual(2 * d.seed.hue.reserve - 1e-9);
    }
  });
});

describe('S1 S3 the series marks and their order', () => {
  it('holds every rule as painted, for the house and brand B', () => {
    expect(invariants(house)).toEqual([]);
    expect(invariants(brandB)).toEqual([]);
  });

  it('reaches the target separation for both series-mode seeds, past the floor derive gates', () => {
    for (const d of [house, brandB]) {
      expect(d.series.cvd).toBeGreaterThanOrEqual(8);
      expect(d.series.cvd).toBeGreaterThanOrEqual(d.seed.series.cvd);
      expect(d.series.distinct).toBeGreaterThanOrEqual(d.seed.series.distinct);
    }
  });

  it('is one order: re-solving the same marks gives the same order', () => {
    const hues = brandB.light.series.map((x) => x.hue);
    const again = unwrap(
      seriesOrder(
        brandB.seed,
        hues,
        brandB.light.series.map((x) => x.mark),
        brandB.dark.series.map((x) => x.mark)
      ),
      'order'
    );
    expect(again.order).toEqual(SERIES_SLOTS.map((_, i) => i));
  });

  it('fails a seed whose separation gate no order can reach', () => {
    const r = derive(merge(houseSeed, { seed: { series: { cvd: { $value: 40 } } } }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.join(' ')).toMatch(/series: the best slot order/);
  });

  it('fails a seed whose chroma floor no mark can reach', () => {
    const r = derive(merge(houseSeed, { seed: { series: { chromaFloor: { $value: 0.4 } } } }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.join(' ')).toMatch(/series hue .*: no lightness holds/);
  });

  it('refuses a band whose ends are out of order', () => {
    const r = derive(
      merge(houseSeed, { seed: { series: { band: { lightFrom: { $value: 0.9 } } } } })
    );
    expect(r.ok).toBe(false);
    if (!r.ok)
      expect(r.error.join(' ')).toMatch(/seed\.series\.band\.light: 0\.9 is not under 0\.78/);
  });
});

describe('S1 the marks and their tiers', () => {
  it('alternates tiers along the wheel, so neighbours on it never share a lightness', () => {
    for (const p of [brandB.light, brandB.dark, house.light, house.dark]) {
      expect(p.seriesByHue.map((x) => x.tier)).toEqual(
        p.seriesByHue.map((_, i) => (i % 2 === 0 ? 'near' : 'far'))
      );
    }
  });

  it('puts a mark past the band only where no band lightness holds, and still holds the rules', () => {
    // A light night: violets cannot reach 3:1 inside the dark band.
    const lightNight = seriesMode(
      unwrap(
        derive(merge(houseSeed, { seed: { night: { groundL: { $value: 0.34 } } } })),
        'light night'
      )
    );
    expect(lightNight.dark.seriesByHue.some((x) => x.beyond)).toBe(true);
    expect(invariants(lightNight)).toEqual([]);
    expect(brandB.light.seriesByHue.some((x) => x.beyond)).toBe(false);
  });

  it('reports the separation each set reaches in the slot provenance', () => {
    const derived = (path: string) =>
      (
        tokensOf(brandB.files.tokens).find(([p]) => p === path)?.[1] as Token & {
          $extensions: Record<string, { derived: string }>;
        }
      ).$extensions[EXT]?.derived;
    expect(derived('color.series.1.mark')).toContain(
      `neighbours ${brandB.series.cvd.toFixed(2)} apart`
    );
    // The figure §3 states for the house.
    expect(house.series.cvd.toFixed(2)).toBe('9.96');
  });
});

describe('words on a series fill, and receded large words', () => {
  it('solves every series fill to carry words: apart from the rows, its words >= text contrast', () => {
    for (const d of [house, brandB])
      for (const p of [d.light, d.dark])
        for (const x of p.series) {
          expect(contrast(x.fill, x.on)).toBeGreaterThanOrEqual(d.seed.contrast.text);
          expect(
            leastContrast(
              x.fill,
              (['cell', 'raised', 'float', 'top'] as const).map((r) => p.surface[r])
            )
          ).toBeGreaterThanOrEqual(d.seed.contrast.nonText);
        }
  });

  it('solves the quiet ink to large-text contrast on every ground, softer than the secondary ink', () => {
    for (const d of [house, brandB])
      for (const p of [d.light, d.dark]) {
        expect(leastContrast(p.text.quiet, p.grounds)).toBeGreaterThanOrEqual(
          d.seed.contrast.large
        );
        expect(leastContrast(p.text.quiet, p.grounds)).toBeLessThan(
          leastContrast(p.text.secondary, p.grounds)
        );
      }
  });
});

describe('the emitted series and status tokens', () => {
  const t = brandB.files.tokens;
  const dark = brandB.files.dark;

  it('emits every slot as a mark and a tint, in both themes', () => {
    for (const slot of SERIES_SLOTS) {
      expect(valueAt(t, `color.series.${slot}.mark`)).toMatchObject({
        hex: brandB.light.series[slot - 1]?.mark,
      });
      expect(valueAt(dark, `color.series.${slot}.mark`)).toMatchObject({
        hex: brandB.dark.series[slot - 1]?.mark,
      });
      expect(valueAt(t, `color.series.${slot}.tint`)).toMatchObject({ alpha: expect.any(Number) });
    }
  });

  it('emits good as a solved status: a mark on every surface, an ink on every ground', () => {
    for (const p of [brandB.light, brandB.dark]) {
      expect(leastContrast(p.status.good.ink, p.grounds)).toBeGreaterThanOrEqual(
        brandB.seed.contrast.text
      );
    }
    expect(valueAt(t, 'color.status.good.ink')).toMatchObject({
      hex: brandB.light.status.good.ink,
    });
  });

  it('aliases bad to danger and neutral to the quiet inks, in every theme', () => {
    expect(valueAt(t, 'color.status.bad.ink')).toBe('{color.action.danger.ink}');
    expect(valueAt(t, 'color.status.bad.mark')).toBe('{color.action.danger.mark}');
    expect(valueAt(t, 'color.status.neutral.ink')).toBe('{color.text.secondary}');
    expect(valueAt(t, 'color.status.neutral.mark')).toBe('{color.line.strong}');
    // Re-declared in the dark file, so a dark region resolves them to its own danger and inks.
    expect(valueAt(dark, 'color.status.bad.ink')).toBe('{color.action.danger.ink}');
    expect(valueAt(dark, 'color.status.neutral.ink')).toBe('{color.text.secondary}');
  });

  it('counts every series and status tint as a ground the text is solved on', () => {
    for (const p of [brandB.light, brandB.dark])
      expect(leastContrast(p.text.secondary, p.grounds)).toBeGreaterThanOrEqual(
        brandB.seed.contrast.text
      );
    expect(brandB.light.grounds.length).toBeGreaterThan(6 * (2 + SERIES_SLOTS.length));
  });
});
