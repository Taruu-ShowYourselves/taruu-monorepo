/**
 * The seam's motion (docs/HOME_CANVAS_BUILD.md §4.5, §4.9; canvas board `Seam`): a dark strip
 * whose two edges are the sections' own rounded corners, closing as the reader scrolls past: both
 * edges lean in at the middle, meet, and the join spreads to the sides until the two sections
 * simply meet. The browser plays it on a scroll timeline; this module draws its frames.
 *
 * The outline depends on the strip's width (the corners keep their radius at any width), so the
 * frames are drawn for the measured box, once per width. Every frame has the same commands - two
 * mirrored halves, each a fixed number of points along each edge, a closed half collapsing to a
 * point - so the browser interpolates between frames instead of stepping. Pure: no DOM.
 */

/** The box the frames are drawn for, in CSS pixels. */
export interface SeamBox {
  /** The strip element's width: the screen's. */
  readonly width: number;
  /** The seam's own height: the strip when it is open. */
  readonly strip: number;
  /** How far the corners reach past the seam, above and below. */
  readonly corner: number;
}

/**
 * The canvas's shape, as shares of the strip's height (Seam.dc.html draws a 160 px strip): how
 * far each edge leans in at the middle, how round a closing tip becomes, and the opening under
 * which it rounds; the join's half-width is a share of the width, and grows as it spreads.
 */
const CANVAS_STRIP = 160;
export const SEAM_SHAPE = {
  bulge: 34 / CANVAS_STRIP,
  round: 70 / CANVAS_STRIP,
  soften: 45 / CANVAS_STRIP,
  spread: { from: 0.2, by: 0.2 },
} as const;

/**
 * Where the motion runs on the screen (the canvas's progress mapping): the seam stays open while
 * its top is below `opensUntil` of the screen's height and is closed once its top passes
 * `closedBy`, both shares measured from the screen's top.
 */
export interface SeamScroll {
  readonly opensUntil: number;
  readonly closedBy: number;
}

export const SEAM_SCROLL: SeamScroll = { opensUntil: 0.74, closedBy: 0.32 };

/**
 * The scroll range those make on a `cover` view timeline (its start when the seam's top enters at
 * the screen's foot): the CSS `animation-range` the strip and its line both play over.
 */
export const seamRange = (scroll: SeamScroll = SEAM_SCROLL): string => {
  const vh = (share: number): string => `${Math.round((1 - share) * 1000) / 10}vh`;
  return `cover ${vh(scroll.opensUntil)} cover ${vh(scroll.closedBy)}`;
};

/** When each part of the motion happens, over the seam's progress 0..1 (the canvas's timing). */
export const SEAM_TIMING = {
  close: [0, 0.9],
  straighten: [0.8, 1],
  lean: [0.35, 0.7],
  spread: [0.6, 1],
  round: [0.4, 0.7],
  lineFade: [0.25, 0.65],
  lineBlur: [0.08, 0.6],
} as const satisfies Record<string, readonly [number, number]>;

/** The line's deepest blur, in em of its own size (the canvas: 14 px on a 22 px line). */
export const SEAM_LINE_BLUR_EM = 14 / 22;

/** Frames over the progress, and points along each edge of each half. */
export const SEAM_SAMPLES = { frames: 24, points: 28 } as const;

type Span = readonly [number, number];

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** Hermite smoothstep of `value` over `[from, to]`. */
export const smooth = (value: number, [from, to]: Span): number => {
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** How far a rounded corner of `radius` stands in from the edge, at `x`. */
const cornerAt = (x: number, width: number, radius: number): number => {
  const d = Math.min(x, width - x);
  return d >= radius ? 0 : radius - Math.sqrt(radius * radius - (radius - d) ** 2);
};

/** `n + 1` points from `a` to `b`, dense at both ends. */
const cosineSteps = (a: number, b: number, n: number): number[] =>
  Array.from({ length: n + 1 }, (_, i) => a + ((b - a) / 2) * (1 - Math.cos((Math.PI * i) / n)));

/**
 * The strip's opening (its full height) at `x`, and its half-height as drawn, at progress `p`:
 * the gap closes, the corners straighten, the edges lean in at the middle, and a closing tip
 * rounds like a drop.
 */
export function openingOf(
  p: number,
  box: SeamBox
): {
  open: (x: number) => number;
  half: (x: number) => number;
} {
  const { width, strip, corner } = box;
  const gap = strip * (1 - smooth(p, SEAM_TIMING.close));
  const radius = corner * (1 - smooth(p, SEAM_TIMING.straighten));
  const lean = strip * SEAM_SHAPE.bulge * smooth(p, SEAM_TIMING.lean);
  const spread =
    width * (SEAM_SHAPE.spread.from + SEAM_SHAPE.spread.by * smooth(p, SEAM_TIMING.spread));
  const round = strip * SEAM_SHAPE.round * smooth(p, SEAM_TIMING.round);
  const soften = strip * SEAM_SHAPE.soften;
  const open = (x: number): number =>
    gap + 2 * cornerAt(x, width, radius) - 2 * lean * Math.exp(-(((x - width / 2) / spread) ** 2));
  const half = (x: number): number => {
    const o = Math.max(0, open(x)) / 2;
    return Math.sqrt(o * (o + round * Math.exp((-2 * o) / soften)));
  };
  return { open, half };
}

/**
 * Where the left half's opening ends. The opening only narrows from the edge to the middle (the
 * corner stands in less, the lean presses more), so it is the middle while still open there,
 * nothing once shut at the edge, and otherwise the one point where it shuts.
 */
function halfEndOf(open: (x: number) => number, width: number): number {
  const middle = width / 2;
  if (open(middle) > 0) return middle;
  if (open(0) <= 0) return 0;
  let [lit, shut] = [0, middle];
  for (let step = 0; step < 32; step += 1) {
    const at = (lit + shut) / 2;
    if (open(at) > 0) lit = at;
    else shut = at;
  }
  return lit;
}

const at = (x: number, y: number): string => `${x.toFixed(1)} ${y.toFixed(1)}`;

/**
 * One frame's outline in the strip element's box: the left half from the edge to its end, the
 * right half its mirror, each `points` points along the top edge and back along the bottom.
 */
export function seamOutline(p: number, box: SeamBox, points: number = SEAM_SAMPLES.points): string {
  const { open, half } = openingOf(clamp01(p), box);
  const centre = box.corner + box.strip / 2;
  const end = halfEndOf(open, box.width);
  const xs = cosineSteps(0, end, points - 1);
  const edgeOf = (run: readonly number[]): string => {
    const top = run.map((x) => at(x, centre - half(x)));
    const bottom = [...run].reverse().map((x) => at(x, centre + half(x)));
    return `M${[...top, ...bottom].join('L')}Z`;
  };
  const mirrored = [...xs].reverse().map((x) => box.width - x);
  return edgeOf(xs) + edgeOf(mirrored);
}

/** The line's look at progress `p`: it fades and blurs as the strip closes. */
export function seamLineAt(p: number): { opacity: number; blurEm: number } {
  return {
    opacity: 1 - smooth(p, SEAM_TIMING.lineFade),
    blurEm: SEAM_LINE_BLUR_EM * smooth(p, SEAM_TIMING.lineBlur),
  };
}

const percent = (value: number): string => `${+(value * 100).toFixed(4)}%`;

/**
 * The two keyframe rules the seam plays: `name` clips the strip, `${name}-line` fades its line.
 * Linear between frames; the curves live in the frames.
 */
export function seamKeyframes(
  name: string,
  box: SeamBox,
  frames: number = SEAM_SAMPLES.frames
): string {
  const steps = Array.from({ length: frames + 1 }, (_, k) => k / frames);
  const strip = steps.map((p) => `${percent(p)}{clip-path:path('${seamOutline(p, box)}')}`);
  const line = steps.map((p) => {
    const { opacity, blurEm } = seamLineAt(p);
    return `${percent(p)}{opacity:${opacity.toFixed(3)};filter:blur(${blurEm.toFixed(3)}em)}`;
  });
  return `@keyframes ${name}{${strip.join('')}}@keyframes ${name}-line{${line.join('')}}`;
}
