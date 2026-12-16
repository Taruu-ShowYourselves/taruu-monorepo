/**
 * The spotlight's geometry (docs/HOME_VOTE_DESK.md §2 Spotlight), as
 * arithmetic. Five slots - far, near, the ballot, near, far - share the row
 * by fixed proportions; a card's place, width and depth follow its distance
 * from the middle continuously, so a drag slides every card from slot to
 * slot instead of swapping them. Pure: the row's width in, each card's frame
 * out.
 */

/** A row's composition: its slots' shares of the width, the middle one the ballot's. */
export interface SpotlightLayout {
  /** The narrowest row this composition is drawn at, in px. */
  readonly minWidth: number;
  /** The slots' shares in reading order, symmetric about the middle. */
  readonly shares: readonly number[];
}

/**
 * The compositions, widest first: two neighbours each side; one each side
 * below 1000 px of row; on a phone, one sliver each side.
 */
export const SPOTLIGHT_LAYOUTS: readonly SpotlightLayout[] = [
  { minWidth: 1000, shares: [0.75, 1, 2.6, 1, 0.75] },
  { minWidth: 560, shares: [1, 2.6, 1] },
  { minWidth: 0, shares: [0.06, 0.88, 0.06] },
];

/** One slot, measured from the middle slot's centre along the reading direction. */
export interface SlotFrame {
  /** Its centre's distance from the middle slot's centre, ahead positive. */
  readonly offset: number;
  readonly width: number;
}

/** A row's slots: the composition its width takes, measured. */
export interface SpotlightFrames {
  /** Slots from the farthest back to the farthest ahead; the middle one is the ballot's. */
  readonly slots: readonly SlotFrame[];
  /** Neighbours each side. */
  readonly reach: number;
  /** One step along the row: from the ballot's centre to its near neighbour's. */
  readonly pitch: number;
}

/** The composition a row of `width` takes. */
export const layoutFor = (width: number): SpotlightLayout =>
  SPOTLIGHT_LAYOUTS.find((layout) => width >= layout.minWidth) ??
  (SPOTLIGHT_LAYOUTS[SPOTLIGHT_LAYOUTS.length - 1] as SpotlightLayout);

/** The slots of a row `width` wide with `gap` between slots. */
export function framesFor(width: number, gap: number): SpotlightFrames {
  const { shares } = layoutFor(width);
  const unit = (width - gap * (shares.length - 1)) / shares.reduce((sum, share) => sum + share, 0);
  const widths = shares.map((share) => share * unit);
  const reach = (shares.length - 1) / 2;
  const lefts = widths.map((_, index) =>
    widths.slice(0, index).reduce((sum, w) => sum + w + gap, 0)
  );
  const centres = widths.map((w, index) => (lefts[index] ?? 0) + w / 2);
  const middle = centres[reach] ?? 0;
  const slots = widths.map((w, index) => ({ offset: (centres[index] ?? 0) - middle, width: w }));
  const near = slots[reach + 1];
  return { slots, reach, pitch: near ? near.offset : width };
}

/** A card's frame at a distance from the middle: where, how wide, how deep, how present. */
export interface CardFrame {
  /** Its centre's distance from the row's centre, ahead positive. */
  readonly offset: number;
  readonly width: number;
  /** Its distance from the middle, capped at the row's reach: 0 the ballot, 1 near, 2 far. */
  readonly depth: number;
  /** 1 within the row's reach, fading to 0 one step beyond it. */
  readonly presence: number;
}

const lerp = (from: number, to: number, t: number): number => from + (to - from) * t;

/**
 * The frame of a card `distance` steps from the middle (ahead positive,
 * fractional while the row moves): between two slots it stands between
 * their frames; past the outermost slot it slides on by the outermost
 * slot's pitch and fades out.
 */
export function frameAt(distance: number, frames: SpotlightFrames): CardFrame {
  const { slots, reach } = frames;
  const side = distance < 0 ? -1 : 1;
  const away = Math.abs(distance);
  const slotAt = (step: number): SlotFrame =>
    slots[reach + step] ?? (slots[side < 0 ? 0 : slots.length - 1] as SlotFrame);
  if (away <= reach) {
    const lower = Math.floor(away);
    const t = away - lower;
    const from = slotAt(side * lower);
    const to = slotAt(side * Math.min(lower + 1, reach));
    return {
      offset: lerp(from.offset, to.offset, t),
      width: lerp(from.width, to.width, t),
      depth: away,
      presence: 1,
    };
  }
  const edge = slotAt(side * reach);
  const before = slotAt(side * Math.max(0, reach - 1));
  const beyond = Math.min(away - reach, 1);
  return {
    offset: edge.offset + (edge.offset - before.offset) * beyond,
    width: edge.width,
    depth: reach,
    presence: 1 - beyond,
  };
}

/** A card's signed distance from `position` round a ring of `count`, the short way. */
export function ringDistance(index: number, position: number, count: number): number {
  const raw = (((index - position) % count) + count) % count;
  return raw > count / 2 ? raw - count : raw;
}

/** The index a position stands on, round the ring. */
export const ringIndex = (position: number, count: number): number =>
  ((Math.round(position) % count) + count) % count;

/** One pointer reading along the row. */
export interface PointerSample {
  readonly x: number;
  readonly t: number;
}

/** The newest stretch of samples a release's speed is read over. */
export const SPEED_WINDOW_MS = 100;

/** The release's speed along the row, in px per ms, over the newest samples. */
export function speedOf(samples: readonly PointerSample[]): number {
  const last = samples[samples.length - 1];
  if (!last) return 0;
  const first = samples.find((sample) => last.t - sample.t <= SPEED_WINDOW_MS) ?? last;
  const span = last.t - first.t;
  return span > 0 ? (last.x - first.x) / span : 0;
}

/**
 * Where a released row settles: the whole step nearest where its speed
 * coasts (`coast`, in steps: `coastOf` on the glide's spring), at most half
 * way round the ring from where the drag began, so a fling keeps its
 * direction.
 */
export function settleAt(position: number, coast: number, from: number, count: number): number {
  const reach = Math.max(1, Math.floor((count - 1) / 2));
  const target = Math.round(position + coast);
  return Math.min(from + reach, Math.max(from - reach, target));
}

/**
 * The glide's spring (docs/HOME_VOTE_DESK.md "The cards move as one
 * scene"): critically damped, so it starts at whatever speed the motion
 * already has and lands without passing its mark. Distances in steps,
 * times in ms.
 */
export interface SpringState {
  /** Steps still to go, signed: the position less the target. */
  readonly offset: number;
  /** Steps per ms, signed like the offset. */
  readonly velocity: number;
}

/**
 * The rate at which a move of one step from rest lands within `tolerance`
 * steps of its mark in `durationMs`: u = rate x duration solves
 * (1 + u) e^-u = tolerance (Newton; the left side falls monotonically for
 * u > 0). `tolerance` lies in (0, 1).
 */
export function springRate(durationMs: number, tolerance: number): number {
  let u = 1;
  for (let round = 0; round < 64; round += 1) {
    const decay = Math.exp(-u);
    const next = u - ((1 + u) * decay - tolerance) / (-u * decay);
    if (!Number.isFinite(next) || Math.abs(next - u) < 1e-9) break;
    u = Math.max(next, Number.EPSILON);
  }
  return u / durationMs;
}

/** Where the spring stands `t` ms after it leaves `offset` at `velocity`. */
export function springAt(offset: number, velocity: number, rate: number, t: number): SpringState {
  const lead = velocity + rate * offset;
  const decay = Math.exp(-rate * t);
  const along = offset + lead * t;
  return { offset: along * decay, velocity: (lead - rate * along) * decay };
}

/**
 * The start velocity kept, short of one that would carry the spring past
 * its mark: toward the mark it may be at most `rate x offset` fast.
 */
export const withoutOvershoot = (offset: number, velocity: number, rate: number): number =>
  offset > 0
    ? Math.max(velocity, -rate * offset)
    : offset < 0
      ? Math.min(velocity, -rate * offset)
      : velocity;

/** Whether the spring has come to rest: within `tolerance` and too slow to leave it in its own time. */
export const springRests = (state: SpringState, rate: number, tolerance: number): boolean =>
  Math.abs(state.offset) <= tolerance && Math.abs(state.velocity) <= tolerance * rate;

/** How far a speed coasts on the spring before it is spent: velocity / rate, in steps. */
export const coastOf = (velocity: number, rate: number): number => velocity / rate;

/** How much of each face a card shows: its ballot and its preview, 0-1. */
export interface FaceShares {
  readonly ballot: number;
  readonly preview: number;
}

const smooth = (x: number): number => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/**
 * The faces a card shows `distance` steps from the middle: its ballot near
 * the middle, its preview away from it. They trade through the half step,
 * one fading out before the other fades in, over `band` of a step (the
 * swap's share of the scene: a face changes in the time a value changes in
 * place); with no band they trade at once.
 */
export function facesAt(distance: number, band: number): FaceShares {
  const away = Math.abs(distance);
  if (band <= 0) return away < 0.5 ? { ballot: 1, preview: 0 } : { ballot: 0, preview: 1 };
  const half = band / 2;
  return {
    ballot: 1 - smooth((away - (0.5 - half)) / half),
    preview: smooth((away - 0.5) / half),
  };
}
