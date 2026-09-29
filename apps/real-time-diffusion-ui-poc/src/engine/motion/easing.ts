/**
 * The motion engine's eases (docs/RTD_ANIMATION.md §3, §4): every curve GSAP,
 * anime.js and Motion name, as pure functions of progress in [0, 1], and a
 * parser that reads each library's spelling - GSAP's `power2.out`,
 * `back.out(1.7)`, `elastic.inOut(1, 0.3)`, `steps(5)`; anime.js's
 * `outQuad`, `out(3)`, `inOutElastic(1, .5)`, `cubicBezier(...)`; Motion's
 * `easeOut`, `backOut`, `anticipate`, `[x1, y1, x2, y2]` - so a transition
 * written against any of them reads the same here. The curves are the
 * standard ones (Penner's, as the three ship them); the parameter defaults
 * are the libraries' own.
 */

import { cubicBezier, type Bezier } from '../../runtime/ease';

export type Ease = (t: number) => number;

const TAU = 2 * Math.PI;
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

export const linear: Ease = (t) => t;

/** An in-curve as its out and in-out: the mirror, and the two halves joined. */
export const outOf =
  (easeIn: Ease): Ease =>
  (t) =>
    1 - easeIn(1 - t);
export const inOutOf =
  (easeIn: Ease): Ease =>
  (t) =>
    t < 0.5 ? easeIn(2 * t) / 2 : 1 - easeIn(2 * (1 - t)) / 2;
/** anime.js's `outIn`: the out-curve for the first half, the in-curve for the second. */
export const outInOf =
  (easeIn: Ease): Ease =>
  (t) =>
    t < 0.5 ? outOf(easeIn)(2 * t) / 2 : 0.5 + easeIn(2 * t - 1) / 2;
/** Motion's `mirror`/`reverse` of an ease: its out as an in. */
export const reversedOf =
  (ease: Ease): Ease =>
  (t) =>
    1 - ease(1 - t);

/** `t^p`: GSAP's powerN.in is `t^(N+1)`, anime.js's `in(p)` is `t^p`. */
export const powerIn =
  (p: number): Ease =>
  (t) =>
    Math.pow(t, p);

export const sineIn: Ease = (t) => 1 - Math.cos((t * Math.PI) / 2);
export const expoIn: Ease = (t) => (t === 0 ? 0 : Math.pow(2, 10 * t - 10));
export const circIn: Ease = (t) => 1 - Math.sqrt(1 - t * t);

/** GSAP's and anime.js's default overshoot for back: 1.70158. */
export const BACK_OVERSHOOT = 1.70158;
export const backIn =
  (overshoot = BACK_OVERSHOOT): Ease =>
  (t) =>
    t * t * ((overshoot + 1) * t - overshoot);

/** GSAP's elastic defaults: amplitude 1, period 0.3 (anime.js: amplitude 1, period .3). */
export const ELASTIC = { amplitude: 1, period: 0.3 } as const;
export const elasticOut =
  (amplitude: number = ELASTIC.amplitude, period: number = ELASTIC.period): Ease =>
  (t) => {
    if (t === 0 || t === 1) return t;
    const a = Math.max(1, amplitude);
    const s = (period / TAU) * Math.asin(1 / a);
    return a * Math.pow(2, -10 * t) * Math.sin(((t - s) * TAU) / period) + 1;
  };
export const elasticIn = (amplitude?: number, period?: number): Ease =>
  reversedOf(elasticOut(amplitude, period));

const BOUNCE = { n: 7.5625, d: 2.75 } as const;
export const bounceOut: Ease = (t) => {
  const { n, d } = BOUNCE;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t - 1.5 / d) * (t - 1.5 / d) + 0.75;
  if (t < 2.5 / d) return n * (t - 2.25 / d) * (t - 2.25 / d) + 0.9375;
  return n * (t - 2.625 / d) * (t - 2.625 / d) + 0.984375;
};
export const bounceIn: Ease = reversedOf(bounceOut);

/**
 * `steps(n)`: CSS's jump terms. `end` (CSS's and GSAP's default) holds each
 * step to its end; `start` jumps first; `none` and `both` as CSS defines.
 */
export type StepJump = 'start' | 'end' | 'none' | 'both';
export const steps =
  (count: number, jump: StepJump = 'end'): Ease =>
  (t) => {
    const n = Math.max(1, Math.floor(count));
    const t01 = clamp01(t);
    const intervals = jump === 'none' ? n - 1 : jump === 'both' ? n + 1 : n;
    let step = Math.floor(t01 * n);
    if (jump === 'start' || jump === 'both') step += 1;
    if (t01 >= 1 && jump !== 'start' && jump !== 'both') step = n;
    return intervals <= 0 ? 1 : Math.min(1, step / intervals);
  };

/** Motion's `anticipate`: a back-in for the first half, then an exponential landing. */
export const anticipate: Ease = (t) => {
  const p = t * 2;
  return p < 1 ? 0.5 * backIn()(p) : 0.5 * (2 - Math.pow(2, -10 * (p - 1)));
};

/**
 * CSS `linear()`: a piecewise-linear curve through points, each an output
 * with an optional input position; unpositioned points spread evenly
 * between their positioned neighbours, as the CSS spec lays them out.
 */
export function linearPoints(points: readonly (number | readonly [number, number])[]): Ease {
  if (points.length === 0) return linear;
  const outputs = points.map((point) => (typeof point === 'number' ? point : point[0]));
  const inputs: (number | null)[] = points.map((point, i) =>
    typeof point === 'number' ? (i === 0 ? 0 : i === points.length - 1 ? 1 : null) : point[1]
  );
  // Monotone inputs: a position below an earlier one is raised to it.
  let floor = 0;
  inputs.forEach((input, i) => {
    if (input === null) return;
    floor = Math.max(floor, input);
    inputs[i] = floor;
  });
  for (let i = 0; i < inputs.length; i += 1) {
    if (inputs[i] !== null) continue;
    let j = i;
    while (inputs[j] === null) j += 1;
    const from = inputs[i - 1] ?? 0;
    const to = inputs[j] ?? 1;
    for (let k = i; k < j; k += 1) inputs[k] = from + ((to - from) * (k - i + 1)) / (j - i + 1);
  }
  const at = inputs as number[];
  return (t) => {
    if (t <= (at[0] ?? 0)) return outputs[0] ?? 0;
    for (let i = 1; i < at.length; i += 1) {
      const x1 = at[i] ?? 1;
      if (t <= x1) {
        const x0 = at[i - 1] ?? 0;
        const y0 = outputs[i - 1] ?? 0;
        const y1 = outputs[i] ?? 1;
        return x1 === x0 ? y1 : y0 + ((y1 - y0) * (t - x0)) / (x1 - x0);
      }
    }
    return outputs[outputs.length - 1] ?? 1;
  };
}

export { cubicBezier, type Bezier };

/** The curve families by their in-curve; each spelled in, out and in-out by every library. */
const FAMILIES: ReadonlyMap<string, (...args: (number | undefined)[]) => Ease> = new Map(
  Object.entries({
    quad: () => powerIn(2),
    cubic: () => powerIn(3),
    quart: () => powerIn(4),
    quint: () => powerIn(5),
    sine: () => sineIn,
    expo: () => expoIn,
    circ: () => circIn,
    back: (overshoot?: number) => backIn(overshoot ?? BACK_OVERSHOOT),
    elastic: (amplitude?: number, period?: number) => elasticIn(amplitude, period),
    bounce: () => bounceIn,
  })
);

/** GSAP's `powerN`: power0 is linear, power1..power4 are quad..quint. */
const GSAP_POWER = ['linear', 'quad', 'cubic', 'quart', 'quint'] as const;

type Direction = 'in' | 'out' | 'inOut' | 'outIn';
const DIRECTED: Readonly<Record<Direction, (easeIn: Ease) => Ease>> = {
  in: (easeIn) => easeIn,
  out: outOf,
  inOut: inOutOf,
  outIn: outInOf,
};
const directed = (easeIn: Ease, direction: Direction): Ease => DIRECTED[direction](easeIn);

/** Elastic and bounce are defined by their out-curve in GSAP; their in is its mirror. */
const familyEase = (family: string, direction: Direction, args: readonly number[]): Ease | null => {
  if (family === 'elastic') return directed(reversedOf(elasticOut(args[0], args[1])), direction);
  if (family === 'bounce') return directed(bounceIn, direction);
  const make = FAMILIES.get(family);
  return make ? directed(make(...args), direction) : null;
};

const ARGS = /^([A-Za-z][\w.]*)\s*(?:\(([^)]*)\))?$/;
const numbersOf = (list: string | undefined): number[] =>
  list === undefined || list.trim() === ''
    ? []
    : list.split(',').map((part) => Number(part.trim()));

const lower = (word: string) => word.charAt(0).toLowerCase() + word.slice(1);

/**
 * An ease by any library's spelling; null for a name none of them uses.
 * Unknown names are refused, never guessed.
 */
export function parseEase(spec: string | Bezier | Ease): Ease | null {
  if (typeof spec === 'function') return spec;
  if (Array.isArray(spec)) return cubicBezier(spec as Bezier);
  const match = ARGS.exec(String(spec).trim());
  if (!match) return null;
  const name = match[1] ?? '';
  const args = numbersOf(match[2]);
  if (args.some((arg) => !Number.isFinite(arg))) return null;
  // Plain names every library shares.
  if (name === 'linear' || name === 'none' || name === 'power0' || name === 'power0.none')
    return linear;
  if (name === 'steps') return steps(args[0] ?? 1);
  if (name === 'cubicBezier' || name === 'cubic-bezier') {
    return args.length === 4 ? cubicBezier(args as unknown as Bezier) : null;
  }
  if (name === 'anticipate') return anticipate;
  // GSAP: family.direction, powerN.direction; `.inOut`, `.in`, `.out`; a bare family is `.out`.
  const [head, tail] = name.split('.');
  if (
    head !== undefined &&
    (tail === 'in' || tail === 'out' || tail === 'inOut' || tail === undefined)
  ) {
    const direction: Direction = tail ?? 'out';
    const power = /^power([0-4])$/.exec(head);
    if (power) {
      const family = GSAP_POWER[Number(power[1])] ?? 'linear';
      return family === 'linear' ? linear : familyEase(family, direction, args);
    }
    if (tail !== undefined && FAMILIES.has(head)) return familyEase(head, direction, args);
  }
  // anime.js: in(p), out(p), inOut(p), outIn(p); inQuad, outElastic(a, p), outInBack(s).
  if (name === 'in' || name === 'out' || name === 'inOut' || name === 'outIn') {
    return directed(powerIn(args[0] ?? ANIME_POWER), name);
  }
  const anime = /^(inOut|outIn|in|out)([A-Z]\w*)$/.exec(name);
  if (anime) {
    const direction = anime[1] as Direction;
    return familyEase(lower(anime[2] ?? ''), direction, args);
  }
  // Motion: easeIn, easeOut, easeInOut (its cubic Béziers); circIn, backOut, ...
  const motionBezier = MOTION_BEZIERS[name];
  if (motionBezier) return cubicBezier(motionBezier);
  const motion = /^([a-z]+)(InOut|In|Out)$/.exec(name);
  if (motion) {
    const direction = lower(motion[2] ?? 'Out') as Direction;
    return familyEase(motion[1] ?? '', direction, args);
  }
  return null;
}

/** anime.js's power when `in`/`out`/`inOut`/`outIn` name none (its built-in eases; docs/RTD_ANIMATION.md §9). */
export const ANIME_POWER = 1.675;

/** Motion's named Béziers. */
export const MOTION_BEZIERS: Readonly<Record<string, Bezier>> = {
  easeIn: [0.42, 0, 1, 1],
  easeOut: [0, 0, 0.58, 1],
  easeInOut: [0.42, 0, 0.58, 1],
};
