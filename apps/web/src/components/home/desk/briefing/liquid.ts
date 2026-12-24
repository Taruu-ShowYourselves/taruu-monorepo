/**
 * The liquid merge (docs/HOME_CANVAS_BUILD.md §4.9, the canvas board Desk-A's
 * "liquid merge"): between the desk (the upper panel) and the briefing (the
 * lower panel) lies a dark strip; as the reader scrolls on, a drop runs from
 * under the card in the middle down to the briefing, the two touch, the join
 * floods sideways, the corners close and the briefing rises into the strip's
 * place. Under the briefing the same seam plays reversed: the join that ends
 * the briefing necks in the middle and pinches off, and the strip opens to
 * its rest before the page goes on. Pure geometry, ported from the board: from the merge's progress
 * (0 apart, 1 merged), the strip's width and the card's drop to the panels'
 * surface, a path whose holes are the strip; and from the progress, how far
 * every part of the desk has come. Lengths are CSS pixels, the board's own.
 */

/** The strip's height at rest. */
export const STRIP = 160;
/** The panels' corner radius, and the strip's margin above and below. */
export const CORNER = 72;
/** The strip's box: the strip with a corner's room above and below it. */
export const STRIP_BOX = STRIP + 2 * CORNER;
/** How far the surface overhangs the strip's box, so no zoom leaves a sliver of ink at its edges. */
export const OVERHANG = 2;
/** How far the card rises as the drop leaves it. */
export const LIFT = 24;
/** How far the other cards part, per card width away from the one in the middle. */
export const SPREAD = 90;
/** The share of the merge over which the cue's ring fills. */
export const CUE_RING = 1 / 3;
/** Where the cue's scroll lands the seam: this far under the top of the view. */
export const SEAM_LANDING = 40;
/** The progress runs while the seam travels from this share of the view's height... */
export const SEAM_START = 0.74;
/** ...over this share of it. */
export const SEAM_TRAVEL = 0.42;
/** Points a run of the strip is drawn with, and the samples it is found by. */
const RUN_POINTS = 120;
const SAMPLES = 180;
/** The teaser's blur once the drop has run through it. */
export const HAZE = 14;
/** Halvings that find where two panels touch: far under a pixel. */
const TOUCH_STEPS = 24;
/** The rounding of a tip once the panels touch, and how fast it fades with the opening. */
const TIP_ROUND = 70;
const TIP_FADE = 45;

export interface Drip {
  /** Where the drop leaves from, in the strip's units. */
  readonly x: number;
  /** The width of the card it leaves from. */
  readonly w: number;
}

export const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** A smoothstep of `value` between `from` and `to`. */
export const smooth = (value: number, from: number, to: number): number => {
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** How far apart the panels are without a drop. */
export const gapAt = (p: number): number => STRIP * (1 - smooth(p, 0, 0.9));

/** How far apart the panels are. A drop first has to run down, so the panels start closing later. */
export const gapOf = (p: number, dripping: boolean): number =>
  dripping ? STRIP * (1 - smooth(p, 0.4, 0.95)) : gapAt(p);

/** How far a rounded corner of `radius` stands in at `x` across a strip of `width`. */
export const cornerAt = (x: number, width: number, radius: number): number => {
  const d = Math.min(x, width - x);
  return d >= radius ? 0 : radius - Math.sqrt(radius * radius - (radius - d) ** 2);
};

/** Points from `a` to `b`, denser at both ends, where the curves are tightest. */
export const cosineSteps = (a: number, b: number, n: number): number[] =>
  Array.from({ length: n + 1 }, (_, i) => a + ((b - a) / 2) * (1 - Math.cos((Math.PI * i) / n)));

type Span = readonly [number, number];

/** The stretches where the panels are still apart, each cut at the exact point where they touch. */
export const openSpans = (openAt: (x: number) => number, width: number): Span[] => {
  const touch = (open: number, shut: number): number => {
    let [a, b] = [open, shut];
    for (let k = 0; k < TOUCH_STEPS; k += 1) {
      const middle = (a + b) / 2;
      if (openAt(middle) > 0) a = middle;
      else b = middle;
    }
    return a;
  };
  const xs = cosineSteps(0, width, SAMPLES);
  const spans: [number, number][] = [];
  xs.forEach((x, i) => {
    if (openAt(x) <= 0) return;
    const before = xs[i - 1];
    if (i === 0 || before === undefined || openAt(before) <= 0) {
      spans.push([i > 0 && before !== undefined ? touch(x, before) : x, x]);
    }
    const run = spans[spans.length - 1];
    const after = xs[i + 1];
    if (run) run[1] = after !== undefined && openAt(after) <= 0 ? touch(x, after) : x;
  });
  return spans.filter(([from, to]) => to > from);
};

const bell = (x: number, centre: number, spread: number): number =>
  Math.exp(-(((x - centre) / spread) ** 2));

export interface Edges {
  /** The upper panel's lower edge at x, in the strip's box. */
  readonly top: (x: number) => number;
  /** The lower panel's upper edge at x. */
  readonly bottom: (x: number) => number;
}

/**
 * The strip's two edges. Without a drop both lean toward each other at the
 * middle. With one, a narrow finger on a wide, shallow base hangs from under
 * the card, touches the lower panel halfway and keeps pressing down, while
 * the lower panel reaches up to meet it; once they touch the join widens with
 * steep, curved sides.
 */
export const edgesOf = (p: number, width: number, drip: Drip | null): Edges => {
  const gap = gapOf(p, drip !== null);
  const radius = CORNER * (1 - smooth(p, 0.8, 1));
  const corner = (x: number) => cornerAt(x, width, radius);
  if (!drip) {
    const bulge = 34 * smooth(p, 0.35, 0.7);
    const spread = width * (0.2 + 0.2 * smooth(p, 0.6, 1));
    const lean = (x: number) => bulge * bell(x, width / 2, spread);
    return {
      top: (x) => CORNER - corner(x) + lean(x),
      bottom: (x) => CORNER + gap + corner(x) - lean(x),
    };
  }
  const reach = STRIP * (smooth(p, 0, 0.45) + 4 * smooth(p, 0.45, 1));
  const finger = drip.w * (0.14 + 0.22 * smooth(p, 0.45, 1));
  const base = drip.w * (0.42 + 0.5 * smooth(p, 0.45, 1));
  const drop = (x: number) => reach * (0.7 * bell(x, drip.x, finger) + 0.3 * bell(x, drip.x, base));
  const rise = (STRIP / 5) * smooth(p, 0.3, 0.5);
  return {
    top: (x) => CORNER - corner(x) + drop(x),
    bottom: (x) => CORNER + gap + corner(x) - rise * bell(x, drip.x, finger * 1.6),
  };
};

const at = (x: number, y: number): string => `${x.toFixed(1)} ${y.toFixed(1)}`;

/**
 * The panels' surface over the strip's box: a frame that covers it, with a
 * hole for every stretch where the panels are still apart (fill-rule
 * evenodd). Merged, it is the frame alone.
 */
/**
 * The band's ink alone: a shape for every stretch where the panels are still
 * apart, nothing once they have merged. Drawn on its own, the panels are the
 * page itself, whatever its ground.
 */
export const inkPath = (p: number, width: number, drip: Drip | null = null): string => {
  if (p >= 1) return '';
  const { top, bottom } = edgesOf(p, width, drip);
  // The tips round once the panels touch; a drop touches sooner.
  const round = TIP_ROUND * (drip ? smooth(p, 0.3, 0.55) : smooth(p, 0.4, 0.7));
  const openAt = (x: number) => bottom(x) - top(x);
  const halfAt = (x: number) => {
    const open = Math.max(0, openAt(x));
    return Math.sqrt((open / 2) * (open / 2 + round * Math.exp(-open / TIP_FADE)));
  };
  const holes = openSpans(openAt, width).map(([from, to]) => {
    const run = cosineSteps(from, to, RUN_POINTS).map((x) => ({
      x,
      mid: (top(x) + bottom(x)) / 2,
      half: halfAt(x),
    }));
    const upper = run.map((point) => at(point.x, point.mid - point.half));
    const lower = [...run].reverse().map((point) => at(point.x, point.mid + point.half));
    return `M${[...upper, ...lower].join('L')}Z`;
  });
  return holes.join('');
};

/** The panels' surface: the frame with the band's ink as its holes (the board's drawing). */
export const surfacePath = (p: number, width: number, drip: Drip | null = null): string =>
  `M${-OVERHANG} ${-OVERHANG}H${width + OVERHANG}V${STRIP_BOX + OVERHANG}H${-OVERHANG}Z${inkPath(p, width, drip)}`;

/** The width the strip is drawn at before the page is measured (the board's). */
export const REST_WIDTH = 1440;
/** The band at rest, for the first paint, and the box it is drawn in (stretched to the strip until measured). */
export const REST_INK = inkPath(0, REST_WIDTH);
export const REST_VIEW_BOX = `0 0 ${REST_WIDTH} ${STRIP_BOX}`;

/**
 * The board's lengths, as the custom properties the desk's stylesheets draw
 * the strip and the card's rise with: one source, this module.
 */
export const LIQUID_FRAME: Readonly<Record<string, string>> = {
  '--liquid-strip': `${STRIP}px`,
  '--liquid-corner': `${CORNER}px`,
  '--liquid-box': `${STRIP_BOX}px`,
  '--liquid-lift': `${LIFT}px`,
  '--liquid-blur': `${HAZE}px`,
};

interface Box {
  readonly left: number;
  readonly width: number;
}

/** Where the card's drop leaves from, in the strip's units (its client width over its drawn width, for zoom). */
export const dripOf = (card: Box, strip: Box, stripClientWidth: number): Drip => {
  const unit = (stripClientWidth || strip.width) / (strip.width || 1);
  return { x: (card.left + card.width / 2 - strip.left) * unit, w: card.width * unit };
};

/**
 * The merge's progress from where the seam (the strip's top less a corner)
 * stands in a view of `height`: 0 while it is low in the view, 1 once it has
 * travelled up past a third of it.
 */
export const progressOf = (seam: number, height: number): number =>
  clamp01((height * SEAM_START - seam) / (height * SEAM_TRAVEL));

/** How far the page scrolls to bring the briefing in: the seam lands under the top of the view. */
export const scrollToSeam = (seam: number): number => seam - SEAM_LANDING;

/** A seam that merges two panels as the page scrolls on, or one that parts them. */
export type SeamDirection = 'merge' | 'part';

/**
 * A seam's merge progress (0 apart, 1 merged) from where it stands in the
 * view: a merging seam closes as it rises, a parting one opens, so while a
 * parting seam is low in the view its panels are still joined.
 */
export const seamProgressOf = (seam: number, height: number, direction: SeamDirection): number => {
  const travelled = progressOf(seam, height);
  return direction === 'merge' ? travelled : 1 - travelled;
};

/**
 * The shape a seam's surface is drawn at. Where motion is reduced it holds
 * its end: a merging seam merged, a parting one open at rest.
 */
export const seamShapeOf = (p: number, direction: SeamDirection, still: boolean): number =>
  still ? (direction === 'merge' ? 1 : 0) : p;

/**
 * Where every part of the desk stands at a progress (the board's `paint` and
 * `feel`), as shares the stylesheets turn into lengths: 0-1 unless named.
 */
export interface MergeLook {
  /** How far the briefing still stands below the strip, in pixels. */
  readonly gap: number;
  readonly cue: number;
  /** Past its fade the cue is gone: hidden, and out of the tab order. */
  readonly cueGone: boolean;
  /** The cue's ring, filling toward the point where the drop has left. */
  readonly ring: number;
  /** How far the card has risen, of `LIFT`. */
  readonly rise: number;
  /** How far the other cards have parted (by `SPREAD`) and sunk (by `LIFT`), and faded. */
  readonly part: number;
  /** The steps under the cards. */
  readonly nav: number;
  /** Faded out, the steps are gone: hidden, and out of the tab order. */
  readonly navGone: boolean;
  /** How far the briefing's header and folder have come in. */
  readonly come: number;
  readonly teaser: number;
  /** The teaser's blur, of its full blur. */
  readonly haze: number;
}

/** The cue goes as the merge begins: sooner without a drop, later with one. */
const CUE_GONE = { drip: [0.45, 0.7], plain: [0.1, 0.4] } as const;
/** The teaser clears sooner where a drop runs through its words. */
const TEASER_GONE = { drip: [0.05, 0.3], plain: [0.25, 0.65] } as const;

/**
 * Every part's place at progress `p`. `still` (motion reduced) holds the desk
 * still and the panels merged: the cards neither rise nor part, the briefing
 * stands in place under the desk with no strip between; only the cue, a
 * control, still goes once the briefing is reached.
 */
export const lookAt = (p: number, drip: boolean, still: boolean): MergeLook => {
  const t = still ? 0 : p;
  const gone = drip ? CUE_GONE.drip : CUE_GONE.plain;
  const teaser = drip ? TEASER_GONE.drip : TEASER_GONE.plain;
  return {
    gap: still ? 0 : gapOf(p, drip),
    cue: 1 - smooth(p, gone[0], gone[1]),
    cueGone: p > gone[1],
    ring: clamp01(p / CUE_RING),
    rise: smooth(t, 0, 0.5),
    part: smooth(t, 0.05, 0.6),
    nav: 1 - smooth(t, 0, 0.3),
    navGone: t >= 0.3,
    come: still ? 1 : smooth(p, 0.3, 0.85),
    teaser: still ? 0 : 1 - smooth(p, teaser[0], teaser[1]),
    haze: still ? 0 : smooth(p, 0.08, 0.6),
  };
};

/** How far the other cards part, as a share of their offset from the middle, for a card of `width`. */
export const spreadOf = (part: number, width: number): number =>
  width > 0 ? (SPREAD * part) / width : 0;

/** A pinned tab's slide, 0-1: each a little after the one before it. */
export const pinAt = (p: number, index: number, still: boolean): number =>
  still ? 1 : smooth(p, 0.45 + 0.035 * index, 0.75 + 0.035 * index);
