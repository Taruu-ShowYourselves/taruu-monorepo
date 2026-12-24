/**
 * One accent, one meaning (reels 39, 43): a destructive act never shares the accent's hue.
 * Every seed colour with chroma at or above `minChroma` reserves its hue ± `reserve` degrees
 * (bento-lab's hue reserve); near-neutrals reserve nothing. Danger keeps its lightness and
 * chroma and moves to the nearest hue outside the accent's reserve; good moves to the nearest
 * hue outside both.
 */
import { oklchOf, type Hex, type Oklch } from './color.ts';
import { err, ok, type Result } from './result.ts';
import type { Seed } from './seed.ts';

/**
 * Hue arithmetic tolerance, in degrees: a hue placed exactly on a reserve's edge by a sum of
 * fractions lands a rounding error off it, and must still read as on it.
 */
export const HUE_EPS = 1e-9;

/** The angle between two hues, 0-180 degrees. */
export const hueDistance = (a: number, b: number): number => {
  const d = (((a - b) % 360) + 360) % 360;
  return Math.min(d, 360 - d);
};

/** A hue on the wheel, [0, 360). */
export const turn = (h: number): number => ((h % 360) + 360) % 360;

/** Two colours share a reserve when both are colourful and their hues sit nearer than two reserves. */
export const sharesReserve = (a: Oklch, b: Oklch, reserve: number, minChroma: number): boolean =>
  a[1] >= minChroma && b[1] >= minChroma && hueDistance(a[2], b[2]) < 2 * reserve - HUE_EPS;

/** `own` moved to the nearest hue two reserves from `other`, on the side it already leans to. */
export const outsideReserve = (
  own: Oklch,
  other: Oklch,
  reserve: number,
  minChroma: number
): Oklch => {
  if (!sharesReserve(own, other, reserve, minChroma)) return own;
  const lean = ((((own[2] - other[2]) % 360) + 540) % 360) - 180;
  const side = lean < 0 ? -1 : 1;
  return [own[0], own[1], turn(other[2] + side * 2 * reserve)];
};

/** An open arc of the hue wheel, `from` degrees clockwise for `width` degrees. */
export interface Arc {
  readonly from: number;
  readonly width: number;
}

/**
 * The wheel left free by the reserves: each centre reserves [centre − reserve, centre + reserve],
 * boundaries included; overlapping or touching reserves merge as circular intervals. Arcs in order
 * of their start, measured clockwise from 0°; an arc narrower than `HUE_EPS` is no arc.
 */
export const freeArcs = (centres: readonly number[], reserve: number): readonly Arc[] => {
  if (centres.length === 0) return [{ from: 0, width: 360 }];
  const spans = centres
    .map((c) => turn(c - reserve))
    .map((from) => [from, from + 2 * reserve] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  const merged = spans.reduce<[number, number][]>((acc, [from, to]) => {
    const last = acc[acc.length - 1];
    if (last && from <= last[1] + HUE_EPS) last[1] = Math.max(last[1], to);
    else acc.push([from, to]);
    return acc;
  }, []);
  // The last span may reach past 360° into the first.
  while (merged.length > 1) {
    const first = merged[0] as [number, number];
    const last = merged[merged.length - 1] as [number, number];
    if (last[1] - 360 < first[0] - HUE_EPS) break;
    merged.pop();
    merged[0] = [last[0] - 360, Math.max(first[1], last[1] - 360)];
  }
  const covered = merged.reduce((sum, [from, to]) => sum + (to - from), 0);
  if (covered >= 360 - HUE_EPS) return [];
  return merged
    .map(([, to], i) => {
      const next = merged[(i + 1) % merged.length] as [number, number];
      const end = i + 1 < merged.length ? next[0] : next[0] + 360;
      return { from: turn(to), width: end - to };
    })
    .filter((a) => a.width > HUE_EPS)
    .sort((a, b) => a.from - b.from);
};

/**
 * `own` at the nearest hue no closer than two reserves to any of `others` (the edges of the free
 * wheel included), keeping its lightness and chroma; on an exact tie the edge met first, each free
 * arc's far end before its start, arcs in `freeArcs` order. Fails
 * when the others' reserves leave no such hue.
 */
const outsideEvery = (own: Oklch, others: readonly Oklch[], s: Seed): Result<Oklch> => {
  const centres = others.filter(([, c]) => c >= s.hue.minChroma).map(([, , h]) => h);
  if (own[1] < s.hue.minChroma || centres.length === 0) return ok(own);
  const arcs = freeArcs(centres, 2 * s.hue.reserve);
  if (arcs.length === 0) return err("good: no hue lies outside the accent's and danger's reserves");
  const inside = arcs.some((a) => turn(own[2] - a.from) <= a.width + HUE_EPS);
  if (inside) return ok(own);
  const edges = arcs.flatMap((a) => [turn(a.from + a.width), a.from]);
  const nearest = edges.reduce((best, e) =>
    hueDistance(own[2], e) < hueDistance(own[2], best) - HUE_EPS ? e : best
  );
  return ok([own[0], own[1], nearest]);
};

/**
 * The seed with every role resolved: danger moved out of the accent's reserve, good to the
 * nearest hue outside the accent's and danger's together. Every hue the series must avoid is read
 * from this seed, never the raw one.
 */
export const distinctRoles = (s: Seed): Result<Seed, readonly string[]> => {
  const danger = outsideReserve(s.color.danger, s.color.accent, s.hue.reserve, s.hue.minChroma);
  const good = outsideEvery(s.color.good, [s.color.accent, danger], s);
  return good.ok
    ? ok({ ...s, color: { ...s.color, danger, good: good.value } })
    : err([good.error]);
};

/** The actions' hues good keeps its distance from: the accent's and danger's, where they reserve one. */
export const actionHues = (s: Seed): readonly number[] =>
  [s.color.accent, s.color.danger].filter(([, c]) => c >= s.hue.minChroma).map(([, , h]) => h);

/** The signed turn from `b` to `a`, in (-180, 180]. */
const signedTurn = (a: number, b: number): number => {
  const d = turn(a - b);
  return d > 180 ? d - 360 : d;
};

/**
 * How many times a colour is painted again before its hue is given up: painting moves a hue by
 * a gamut map and 8-bit channels, a shortfall each repaint closes.
 */
export const PAINT_TRIES = 8;

/**
 * A colour painted at `hue` whose painted hue stays at least two reserves from every centre.
 * Painting moves a hue, so a colour placed on a reserve's edge can paint inside it: the target is
 * pushed away from the centre it lands nearest by the painted shortfall and painted again, at most
 * `PAINT_TRIES` times. The rule holds on what the reader sees, not on the target.
 */
export const paintedOutside = (
  hue: number,
  paintAt: (hue: number) => Result<Hex>,
  centres: readonly number[],
  reserve: number,
  tries = PAINT_TRIES
): Result<Hex> => {
  const painted = paintAt(hue);
  if (!painted.ok) return painted;
  const at = oklchOf(painted.value)[2];
  const inside = centres.find((c) => hueDistance(at, c) < 2 * reserve - HUE_EPS);
  if (inside === undefined) return painted;
  if (tries === 0)
    return err(`painted hue ${at.toFixed(2)} stays inside the reserve of ${inside.toFixed(1)}`);
  const away = Math.sign(signedTurn(at, inside)) || 1;
  const shortfall = 2 * reserve - hueDistance(at, inside);
  return paintedOutside(turn(hue + away * shortfall), paintAt, centres, reserve, tries - 1);
};

/** The resolved roles' colours that reserve a hue (chroma at or above `hue.minChroma`). */
export const reservedHues = (s: Seed): readonly number[] =>
  [s.color.accent, s.color.danger, s.color.good]
    .filter(([, c]) => c >= s.hue.minChroma)
    .map(([, , h]) => h);
