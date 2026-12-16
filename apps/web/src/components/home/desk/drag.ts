/**
 * The spotlight's drag (docs/HOME_VOTE_DESK.md §2 Spotlight), as arithmetic:
 * pointer samples in, ballots out. Pure, so the gesture is tested without a
 * browser.
 */

/** One pointer reading: where it stood along the row, and when. */
export interface DragSample {
  readonly x: number;
  readonly t: number;
}

/** What a released drag is read against. */
export interface DragFrame {
  /** Travel below this is a press or a wobble, never a move. */
  readonly thresholdPx: number;
  /** One step along the row: a neighbour's slot and the gap before it. */
  readonly pitchPx: number;
  /** How far ahead a release's speed is carried. */
  readonly throwMs: number;
  /** The ballots in the scope: a drag carries at most half way round their ring. */
  readonly count: number;
}

/** The newest stretch of samples speed is read over. */
export const SPEED_WINDOW_MS = 100;

/** The release's speed along the row, in px per ms, over the newest samples. */
export function speedOf(samples: readonly DragSample[]): number {
  const last = samples[samples.length - 1];
  if (!last) return 0;
  const first = samples.find((sample) => last.t - sample.t <= SPEED_WINDOW_MS) ?? last;
  const span = last.t - first.t;
  return span > 0 ? (last.x - first.x) / span : 0;
}

/**
 * The ballots a released drag carries, signed by the direction the row was
 * pulled (positive: pulled toward increasing x). Its travel and what its
 * speed throws on, in whole steps, at most half way round the ring: past
 * that, a ring reads a long throw back as a short step forward.
 */
export function stepsOfDrag(travelled: number, speed: number, frame: DragFrame): number {
  if (Math.abs(travelled) < frame.thresholdPx || frame.count < 2) return 0;
  const carried = travelled + speed * frame.throwMs;
  const steps = Math.max(1, Math.round(Math.abs(carried) / Math.max(1, frame.pitchPx)));
  const reach = Math.max(1, Math.floor((frame.count - 1) / 2));
  return Math.sign(travelled) * Math.min(steps, reach);
}
