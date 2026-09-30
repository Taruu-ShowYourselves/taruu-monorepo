/**
 * The instruments the civic field is drawn with, as geometry: a bar meter, a
 * dot swarm, tally strokes, a ring gauge, a trace, a hatch block, a plate.
 * Every stroke count is derived from the figure it sits under - no clocks, no
 * randomness - so the readable site's SVG and the diffusion canvas's marks
 * draw the same instrument for the same reading. Units are the 96 x 30 box
 * the site's `LedgerMark` draws in.
 */

export type LedgerMarkKind = 'bars' | 'dots' | 'tally' | 'ring' | 'trace' | 'hatch' | 'plate';

export const MARK_BOX = { width: 96, height: 30 } as const;

/** The decade above a figure: 267 -> 1000, 46 -> 100, 7013 -> 10000. */
export function decade(value: number): number {
  const magnitude = Math.max(1, Math.abs(value));
  return 10 ** Math.ceil(Math.log10(magnitude + 1));
}

/**
 * Where a figure sits inside its own decade, 0-1. Deliberately not normalised
 * across the metrics: 46 municipalities and 67,783 posts share no scale.
 */
export function fill(value: number): number {
  return Math.min(1, Math.max(0.06, value / decade(value)));
}

/** Digits of a figure, which is what gives each trace its own silhouette. */
export function digits(value: number): number[] {
  const out = Math.trunc(Math.abs(value))
    .toString()
    .split('')
    .map((digit) => Number(digit));
  return out.length ? out : [0];
}

export type Stroke =
  | { readonly kind: 'rect'; readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly filled: boolean; readonly weight: number; readonly opacity: number }
  | { readonly kind: 'circle'; readonly cx: number; readonly cy: number; readonly r: number; readonly filled: boolean; readonly weight: number; readonly opacity: number }
  | { readonly kind: 'line'; readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number; readonly weight: number; readonly opacity: number }
  | { readonly kind: 'polyline'; readonly points: readonly (readonly [number, number])[]; readonly weight: number; readonly opacity: number }
  | { readonly kind: 'arc'; readonly cx: number; readonly cy: number; readonly r: number; readonly share: number; readonly weight: number; readonly opacity: number };

const { width: W, height: H } = MARK_BOX;

/** Bar meter: seven columns, each raised by one digit of the figure. */
function bars(ratio: number, parts: number[]): Stroke[] {
  const columns = 7;
  const width = 8;
  const gap = (W - columns * width) / (columns - 1);
  return Array.from({ length: columns }, (_, index) => {
    const digit = parts.at(index % parts.length) ?? 0;
    const height = parts.length ? Math.max(3, (0.28 + (digit / 9) * 0.72) * H * ratio + 3) : 3;
    return { kind: 'rect', x: index * (width + gap), y: H - height, width, height, filled: true, weight: 0, opacity: parts.length ? 0.85 : 0.28 } as const;
  });
}

/** Dot swarm: an 18-cell field, filled in proportion. */
function dots(ratio: number): Stroke[] {
  const cols = 9;
  const rows = 2;
  const filled = Math.round(ratio * cols * rows);
  return Array.from({ length: cols * rows }, (_, index) => {
    const isFilled = index < filled;
    return { kind: 'circle', cx: 5 + (index % cols) * ((W - 10) / (cols - 1)), cy: 9 + Math.floor(index / cols) * 13, r: isFilled ? 3.4 : 2.2, filled: isFilled, weight: 1, opacity: isFilled ? 0.9 : 0.3 } as const;
  });
}

/** Tally strokes, gated in fives - the way a count is kept by hand. */
function tally(ratio: number): Stroke[] {
  const strokes = Math.max(0, Math.round(ratio * 20));
  if (strokes === 0) return [{ kind: 'line', x1: 1, y1: H / 2, x2: W - 1, y2: H / 2, weight: 2, opacity: 0.22 }];
  const groups = Math.ceil(strokes / 5);
  const groupW = W / Math.max(groups, 4);
  return Array.from({ length: strokes }, (_, index) => {
    const group = Math.floor(index / 5);
    const within = index % 5;
    if (within === 4) return { kind: 'line', x1: group * groupW + 1, y1: H - 4, x2: group * groupW + 22, y2: 5, weight: 2, opacity: 0.9 } as const;
    const x = group * groupW + 4 + within * 5;
    return { kind: 'line', x1: x, y1: 4, x2: x, y2: H - 4, weight: 2, opacity: 0.85 } as const;
  });
}

/** Ring gauge: one sweep, read like a dial. */
function ring(ratio: number): Stroke[] {
  const r = 12;
  const cx = H / 2 + 2;
  const cy = H / 2;
  return [
    { kind: 'circle', cx, cy, r, filled: false, weight: 2, opacity: 0.22 },
    { kind: 'arc', cx, cy, r, share: ratio, weight: 3, opacity: 0.9 },
  ];
}

/** A trace whose silhouette is the figure's own digits. */
function trace(parts: number[]): Stroke[] {
  if (!parts.length) return [{ kind: 'line', x1: 1, y1: H / 2, x2: W - 1, y2: H / 2, weight: 1.5, opacity: 0.22 }];
  const at = (digit: number, index: number) =>
    [parts.length === 1 ? W / 2 : (index / (parts.length - 1)) * W, H - 3 - (digit / 9) * (H - 8)] as const;
  const points = parts.map(at);
  return [
    { kind: 'polyline', points, weight: 2, opacity: 0.9 },
    ...points.map(([cx, cy]) => ({ kind: 'circle', cx, cy, r: 1.8, filled: true, weight: 0, opacity: 0.7 }) as const),
  ];
}

/** Hatch block: density stands in for volume where the count runs large. */
function hatch(ratio: number): Stroke[] {
  const lines = Math.max(1, Math.round(ratio * 16));
  const step = W / 16;
  return [
    ...Array.from({ length: lines }, (_, index) => ({ kind: 'line', x1: index * step, y1: H - 2, x2: index * step + 10, y2: 2, weight: 1.6, opacity: 0.72 }) as const),
    { kind: 'line', x1: 0, y1: H - 1, x2: W, y2: H - 1, weight: 1.6, opacity: 0.3 },
  ];
}

/** A named finding rather than a count: a plate the name is set on. */
function plate(filled: boolean): Stroke[] {
  return [
    { kind: 'rect', x: 0.5, y: 0.5, width: W - 1, height: H - 1, filled: false, weight: filled ? 2 : 1, opacity: filled ? 0.55 : 0.22 },
    { kind: 'rect', x: 0, y: 0, width: filled ? W * 0.34 : 6, height: 4, filled: true, weight: 0, opacity: filled ? 0.8 : 0.3 },
  ];
}

/**
 * A cascade of `:nth-child` rules over an instrument's strokes: each delays
 * the strokes of the kinds it names whose place among their siblings (from
 * 1) it divides, the last matching rule declared winning.
 */
export type Cascade = readonly { every: number; delayMs: number; kinds: readonly LedgerMarkKind[] }[];

/**
 * `ledger-shimmer` (CinematicIntro.module.css): the dots', the hatch's and
 * the tally's strokes breathe - 1, 0.55 at half, 1 - over 3.4 s
 * ease-in-out, for ever; while it runs the shimmer's value stands for a
 * stroke's own opacity, and before its delay the stroke shows at its own.
 * The tally has the cascade's first rule alone.
 */
export const SHIMMER = {
  ms: 3400,
  /** The keyframe between the ends, where the stroke is faintest. */
  trough: { at: 0.5, opacity: 0.55 },
  kinds: ['dots', 'hatch', 'tally'],
  cascade: [
    { every: 2, delayMs: 700, kinds: ['dots', 'hatch', 'tally'] },
    { every: 3, delayMs: 1500, kinds: ['dots', 'hatch'] },
    { every: 5, delayMs: 2200, kinds: ['dots', 'hatch'] },
  ],
} as const satisfies {
  ms: number;
  trough: { at: number; opacity: number };
  kinds: readonly LedgerMarkKind[];
  cascade: Cascade;
};

/**
 * `ledger-bar-breathe` (CinematicIntro.module.css): each of the bars' rects
 * scales 1 to 1.14 about its own foot (`transform-box: fill-box`,
 * `transform-origin: bottom`) over 2.9 s ease-in-out, alternate, for ever.
 */
export const BREATHE = {
  ms: 2900,
  scale: { from: 1, to: 1.14 },
  kinds: ['bars'],
  cascade: [
    { every: 2, delayMs: 450, kinds: ['bars'] },
    { every: 3, delayMs: 900, kinds: ['bars'] },
    { every: 5, delayMs: 1400, kinds: ['bars'] },
  ],
} as const satisfies {
  ms: number;
  scale: { from: number; to: number };
  kinds: readonly LedgerMarkKind[];
  cascade: Cascade;
};

/** Whether the site shimmers an instrument's strokes. */
export const shimmers = (kind: LedgerMarkKind): boolean =>
  (SHIMMER.kinds as readonly LedgerMarkKind[]).includes(kind);

/** Whether the site breathes an instrument's strokes. */
export const breathes = (kind: LedgerMarkKind): boolean =>
  (BREATHE.kinds as readonly LedgerMarkKind[]).includes(kind);

/**
 * A stroke's group in `cascade` by its place (from 0) among the
 * instrument's strokes: 0 where no rule matches (no delay), else the last
 * matching rule's place in the cascade, from 1.
 */
export function cascadeGroup(cascade: Cascade, kind: LedgerMarkKind, index: number): number {
  return cascade.reduce(
    (group, rule, at) => (rule.kinds.includes(kind) && (index + 1) % rule.every === 0 ? at + 1 : group),
    0
  );
}

/** A group's delay in `cascade`, ms. */
export const cascadeDelayMs = (cascade: Cascade, group: number): number =>
  group === 0 ? 0 : (cascade[group - 1]?.delayMs ?? 0);

/** The cascade that times a kind's strokes apart: the shimmer's, the breath's, or none. */
export const cascadeOf = (kind: LedgerMarkKind): Cascade | null =>
  shimmers(kind) ? SHIMMER.cascade : breathes(kind) ? BREATHE.cascade : null;

/** A stroke's group by its place among the instrument's strokes, in its kind's cascade; 0 where it has none. */
export const strokeGroup = (kind: LedgerMarkKind, index: number): number => {
  const cascade = cascadeOf(kind);
  return cascade ? cascadeGroup(cascade, kind, index) : 0;
};

/**
 * One instrument for one reading. A null figure draws the same instrument
 * with nothing in it: an empty scale reads as "not counted yet".
 */
export function instrument(kind: LedgerMarkKind, value: number | null): Stroke[] {
  const ratio = value === null ? 0 : fill(value);
  const parts = value === null ? [] : digits(value);
  switch (kind) {
    case 'bars':
      return bars(ratio, parts);
    case 'dots':
      return dots(ratio);
    case 'tally':
      return tally(ratio);
    case 'ring':
      return ring(ratio);
    case 'trace':
      return trace(parts);
    case 'hatch':
      return hatch(ratio);
    case 'plate':
      return plate(value !== null);
  }
}
