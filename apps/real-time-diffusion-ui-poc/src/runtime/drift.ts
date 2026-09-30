/**
 * Drift (docs/REAL_TIME_DIFFUSION_UI.md §13.4): the live look breathes by
 * repainting the visible frames at a newer noise phase, each the same key's
 * successor. The phase is not in the key: a held keyframe carries the phase
 * it was painted at, and a frame behind the page's phase is ordered again
 * while nothing else is wanted. Pure: what to order next, and when the phase
 * steps on.
 */

import type { PlannedFrame } from './frames';
import { lookPrint, type Look } from '../tokens';

/** What drift needs true of the page before it orders anything. */
export interface DriftGate {
  readonly look: Look;
  /** The document is visible (`document.visibilityState`). */
  readonly visible: boolean;
  readonly reducedMotion: boolean;
}

/**
 * Drift runs only while a look that prints no separation is on (a separated
 * look's live diffusion is its texture stream, §13.2a), the page is visible
 * and motion is not reduced.
 */
export const drifting = ({ look, visible, reducedMotion }: DriftGate): boolean =>
  !lookPrint(look).line && visible && !reducedMotion;

export interface DriftOrder {
  readonly frame: PlannedFrame;
  /** The page's phase after the order: stepped on when every visible frame had reached it. */
  readonly phase: number;
}

/**
 * The next frame drift repaints, and the phase it is painted at. `visible`
 * are the frames on screen, nearest the centre first, each held (a missing
 * frame is wanted, and ordered before drift). A frame held behind the phase
 * is ordered at the phase; when every visible frame has reached it, the
 * phase steps on and the nearest is ordered at the new one. Nothing visible,
 * nothing to order.
 */
export function driftNext(
  visible: readonly PlannedFrame[],
  phaseOf: (key: string) => number | undefined,
  phase: number,
  step: number
): DriftOrder | null {
  const behind = visible.find((frame) => {
    const at = phaseOf(frame.key);
    return at !== undefined && at < phase;
  });
  if (behind) return { frame: behind, phase };
  const nearest = visible.find((frame) => phaseOf(frame.key) !== undefined);
  return nearest ? { frame: nearest, phase: phase + step } : null;
}

/**
 * How long a successor crossfades in: the frame's own repaint interval (the
 * time since its predecessor landed), so one frame is always mid-fade and
 * the drift reads as breathing; never shorter than a keyframe's own crossfade.
 */
export const successorFadeMs = (
  predecessorSinceMs: number,
  nowMs: number,
  crossfadeMs: number
): number => Math.max(crossfadeMs, nowMs - predecessorSinceMs);

/**
 * A turn of the loop, seconds: the step's reciprocal in repaints, each the
 * visible frames' model time - the site's 24 s loop restated at the model's rate.
 */
export const loopPeriodS = (step: number, repaintIntervalMs: number): number =>
  repaintIntervalMs / step / 1000;
