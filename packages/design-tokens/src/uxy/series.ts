/**
 * The categorical series (docs/DESIGN_TOKENS.md §3: "series hues", "color.series.<n>.mark",
 * "series order"). Pure: a resolved seed in, hues, marks and one slot order out. Nothing here is
 * picked: the hues come from the roles' reserves, the marks from the surfaces they stand on, the
 * order from how readers with and without a colour-vision deficiency tell neighbours apart.
 */
import { leastContrast, oklchOf, paint, type Hex } from './color.ts';
import { DEFICIENCIES, deltaE } from './cvd.ts';
import { freeArcs, HUE_EPS, reservedHues, turn, type Arc } from './hue.ts';
import { UXY_POLICY } from './policy.ts';
import { err, ok, sequence, type Result } from './result.ts';
import type { Seed } from './seed.ts';

/**
 * `count` hues in the free arcs, so that the least gap (between two hues, or between a hue and a
 * reserve's edge) is as wide as it can be: each hue goes, in turn, to the arc whose gaps it would
 * leave widest (on a tie, the arc that starts first clockwise from 0°). Within an arc the hues
 * stand equally apart.
 */
export const seriesHues = (
  s: Seed,
  count: number = UXY_POLICY.series
): Result<readonly number[]> => {
  const arcs = freeArcs(reservedHues(s), s.hue.reserve);
  if (arcs.length === 0) return err("series: no hue lies outside the roles' reserves");
  const counts = arcs.map(() => 0);
  for (let n = 0; n < count; n += 1) {
    const gap = (j: number) => (arcs[j] as Arc).width / ((counts[j] as number) + 2);
    const best = arcs.reduce((b, _, j) => (gap(j) > gap(b) + HUE_EPS ? j : b), 0);
    counts[best] = (counts[best] as number) + 1;
  }
  return ok(
    arcs
      .flatMap((a, j) => {
        const k = counts[j] as number;
        return Array.from({ length: k }, (_, t) => turn(a.from + (a.width * (t + 1)) / (k + 1)));
      })
      .sort((a, b) => a - b)
  );
};

/** Lightness steps a mark is searched on: fine enough that 8-bit rounding, not the search, decides. */
export const L_STEP = 1 / 1000;

/** Lightnesses from `a` to `b` on the search step, `a` first, `b` included. */
const walk = (a: number, b: number): readonly number[] =>
  Array.from({ length: Math.ceil(Math.abs(b - a) / L_STEP) + 1 }, (_, i) =>
    Math.min(Math.max(a + Math.sign(b - a) * i * L_STEP, Math.min(a, b)), Math.max(a, b))
  );

export type SeriesTier = 'near' | 'far';

/** The lightnesses a theme's marks are searched on, in the band and past its contrast edge. */
export interface BandGrid {
  readonly band: { readonly near: readonly number[]; readonly far: readonly number[] };
  readonly beyond: { readonly near: readonly number[]; readonly far: readonly number[] };
}

/**
 * The search grid of one theme. In the band: near walks out from the middle (toward contrast
 * first), far walks in from the contrast edge. Past the band, on its contrast side only: near walks
 * out from the edge, far walks in from the extreme.
 */
export const bandGrid = (s: Seed, theme: 'light' | 'dark'): BandGrid => {
  const [from, to] = s.series.band[theme];
  const light = theme === 'light';
  const middle = (from + to) / 2;
  const near = walk(0, (to - from) / 2).flatMap((d) =>
    light ? [middle - d, middle + d] : [middle + d, middle - d]
  );
  return {
    band: { near, far: light ? walk(from, to) : walk(to, from) },
    beyond: light
      ? { near: walk(from, 0), far: walk(0, from) }
      : { near: walk(to, 1), far: walk(1, to) },
  };
};

/** Whether a painted mark holds in a lightness range: its chroma, its contrast on every surface. */
export const markHolds = (
  s: Seed,
  hex: Hex,
  range: readonly [number, number],
  surfaces: readonly Hex[]
): boolean => {
  const [l, c] = oklchOf(hex);
  return (
    l >= range[0] &&
    l <= range[1] &&
    c >= s.series.chromaFloor &&
    leastContrast(hex, surfaces) >= s.contrast.nonText
  );
};

/** A theme's mark for one hue, and the rule that placed it. */
export interface SeriesMark {
  readonly mark: Hex;
  readonly tier: SeriesTier;
  /** Past the band's contrast edge: no lightness of the band, on either tier's grid, held. */
  readonly beyond: boolean;
}

/**
 * Each hue's mark in one theme, in hue order. A mark holds when its painted chroma reaches the
 * floor and it reads >= `contrast.nonText` on every surface, with its painted lightness in the
 * theme's band. Hues alternate between two tiers, so neighbours on the wheel never share a
 * lightness: even hues take the holding lightness nearest the band's middle; odd hues the holding
 * lightness furthest toward contrast (darker by day, lighter by night). Contrast is the standard and
 * the band a calibration: a hue that holds nowhere in the band, on either grid, goes past the
 * band's contrast edge, to the first lightness beyond it that holds (near tier) or the furthest.
 */
export const seriesMarks = (
  s: Seed,
  theme: 'light' | 'dark',
  surfaces: readonly Hex[],
  hues: readonly number[]
): Result<readonly SeriesMark[], readonly string[]> => {
  const [from, to] = s.series.band[theme];
  const grid = bandGrid(s, theme);
  const beyondRange: readonly [number, number] = theme === 'light' ? [0, from] : [to, 1];
  const first = (ls: readonly number[], h: number, range: readonly [number, number]) => {
    for (const l of ls) {
      const hex = paint([l, s.series.chroma, h]);
      if (markHolds(s, hex, range, surfaces)) return hex;
    }
    return undefined;
  };
  return sequence(
    hues.map((h, i): Result<SeriesMark> => {
      const tier: SeriesTier = i % 2 === 0 ? 'near' : 'far';
      const other: SeriesTier = tier === 'near' ? 'far' : 'near';
      const inBand =
        first(grid.band[tier], h, [from, to]) ?? first(grid.band[other], h, [from, to]);
      if (inBand) return ok({ mark: inBand, tier, beyond: false });
      const past = first(grid.beyond[tier], h, beyondRange);
      return past
        ? ok({ mark: past, tier, beyond: true })
        : err(`${theme} series hue ${h.toFixed(1)}: no lightness holds`);
    })
  );
};

/** The most hues an exhaustive order search is run on: 9! orders, well under a second. */
const MAX_ORDERED = 9;

/** Visit every slot order in place, by Heap's algorithm; `visit` must not keep the array. */
const eachOrder = (n: number, visit: (order: readonly number[]) => void): void => {
  const a = Array.from({ length: n }, (_, i) => i);
  const c = Array.from({ length: n }, () => 0);
  visit(a);
  for (let i = 1; i < n; ) {
    const ci = c[i] as number;
    if (ci < i) {
      const j = i % 2 === 0 ? 0 : ci;
      [a[j], a[i]] = [a[i] as number, a[j] as number];
      visit(a);
      c[i] = ci + 1;
      i = 1;
    } else {
      c[i] = 0;
      i += 1;
    }
  }
};

/** Differences within 10⁻⁶ are a tie. */
const TIE = 1e-6;

const lexLess = (a: readonly number[], b: readonly number[]): boolean => {
  for (let i = 0; i < a.length; i += 1) {
    if ((a[i] as number) !== (b[i] as number)) return (a[i] as number) < (b[i] as number);
  }
  return false;
};

/** The least difference between neighbours of an order, in a pair table. */
const leastNeighbour = (order: readonly number[], pair: readonly (readonly number[])[]): number => {
  let least = Infinity;
  for (let i = 1; i < order.length; i += 1) {
    const d = (pair[order[i - 1] as number] as readonly number[])[order[i] as number] as number;
    if (d < least) least = d;
  }
  return least;
};

export interface SeriesOrder {
  /** Hue indices in slot order: slot 1 first. */
  readonly order: readonly number[];
  /** The least neighbour difference under a deficiency, across both themes. */
  readonly cvd: number;
  /** The least neighbour difference under normal vision, across both themes. */
  readonly distinct: number;
}

/**
 * One slot order for both themes: among the orders whose least normal-vision neighbour difference
 * reaches `series.distinct`, the greatest least neighbour difference under protanopia and
 * deuteranopia in either theme is found first; then, among the orders within 10⁻⁶ of it, the one
 * whose hue sequence is lexicographically least. Fails when that difference is under `series.cvd`.
 */
export const seriesOrder = (
  s: Seed,
  hues: readonly number[],
  light: readonly Hex[],
  dark: readonly Hex[]
): Result<SeriesOrder> => {
  if (hues.length > MAX_ORDERED)
    return err(`series: ${hues.length} hues are past the ${MAX_ORDERED} an order search runs on`);
  const table = (marks: readonly Hex[], kind?: (typeof DEFICIENCIES)[number]) =>
    marks.map((a) => marks.map((b) => deltaE(a, b, kind)));
  /** Each pair's least difference over a set of tables: an order's least neighbour is then one lookup per edge. */
  const leastOf = (tables: readonly (readonly (readonly number[])[])[]) =>
    hues.map((_, i) => hues.map((__, j) => Math.min(...tables.map((t) => t[i]?.[j] as number))));
  const normal = leastOf([table(light), table(dark)]);
  const deficient = leastOf(DEFICIENCIES.flatMap((k) => [table(light, k), table(dark, k)]));
  const huesOf = (order: readonly number[]) => order.map((i) => hues[i] as number);

  let most = -Infinity;
  eachOrder(hues.length, (order) => {
    if (leastNeighbour(order, normal) < s.series.distinct) return;
    most = Math.max(most, leastNeighbour(order, deficient));
  });
  if (most === -Infinity)
    return err(
      `series: no slot order keeps every neighbour >= ${s.series.distinct} apart under normal vision`
    );
  let best: SeriesOrder | undefined;
  eachOrder(hues.length, (order) => {
    const distinct = leastNeighbour(order, normal);
    if (distinct < s.series.distinct) return;
    const cvd = leastNeighbour(order, deficient);
    if (cvd < most - TIE) return;
    if (!best || lexLess(huesOf(order), huesOf(best.order)))
      best = { order: [...order], cvd, distinct };
  });
  const chosen = best as SeriesOrder;
  return chosen.cvd < s.series.cvd
    ? err(
        `series: the best slot order keeps neighbours ${chosen.cvd.toFixed(2)} apart under a colour-vision deficiency, under ${s.series.cvd}`
      )
    : ok(chosen);
};
