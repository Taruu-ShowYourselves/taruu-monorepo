/**
 * Presence (docs/RTD_ANIMATION.md §4): the site's `AnimatePresence
 * mode="wait"` on a box keyed by a face. A change of face, where what lies
 * under the old face is the model's painting of it, starts the old face's
 * exit at once: its body tweens to the exit pose over the declared span, and
 * then it ends - the runtime puts the painting under it in its place, and the
 * new face arrives with its frames. A face that changes again while its exit
 * plays keeps leaving; one that comes back returns from where it is. Under
 * reduced motion nothing leaves. Pure: the runtime reads the boxes off the
 * laid tree and hands the aims to the driver.
 */

import type { Rect } from '../../layout';
import type { Aim } from './drive';
import type { Ease } from './easing';
import type { Pose } from './pose';

/** A face's pose away from rest: its opacity and its offset down, model px. */
export interface FaceAway {
  readonly opacity: number;
  readonly y: number;
}

/** A box keyed by a face, as the runtime reads it: its section, its body, its poses in model px. */
export interface FaceBox {
  readonly id: string;
  readonly section: string;
  readonly face: string;
  readonly body: Rect;
  readonly exit: FaceAway;
  readonly enter: FaceAway;
  readonly ms: number;
}

/** An old face on its way out: the box as it was, and when it began to leave. */
export interface Leaving {
  readonly box: FaceBox;
  readonly since: number;
}

export type Leavings = ReadonlyMap<string, Leaving>;

export const NONE_LEAVING: Leavings = new Map();

export interface FaceChange {
  readonly leaving: Leavings;
  readonly before: readonly FaceBox[];
  readonly after: readonly FaceBox[];
  /** Whether what lies under a box, as it was, is the model's painting of it. */
  readonly underlaid: (box: FaceBox) => boolean;
  readonly reducedMotion: boolean;
  readonly now: number;
}

/**
 * The faces leaving after a recompose: a box whose face changed starts to
 * leave where it is underlaid; one already leaving keeps leaving unless its
 * face came back, and then it returns; a box that appears or goes plays
 * nothing (the site's `initial={false}`).
 */
export function faceChange(change: FaceChange): Leavings {
  const { leaving, now } = change;
  const was = new Map(change.before.map((box) => [box.id, box]));
  const next = new Map<string, Leaving>();
  for (const box of change.after) {
    const going = leaving.get(box.id);
    if (going) {
      if (going.box.face !== box.face) next.set(box.id, going);
      continue;
    }
    const old = was.get(box.id);
    if (!old || old.face === box.face || change.reducedMotion || !change.underlaid(old)) continue;
    next.set(box.id, { box: old, since: now });
  }
  const same = next.size === leaving.size && [...next].every(([id, v]) => leaving.get(id) === v);
  return same ? leaving : next;
}

/** When a leaving face's exit ends. */
export const exitEnd = ({ box, since }: Leaving): number => since + box.ms;

export interface PresenceStep {
  readonly leaving: Leavings;
  readonly aims: readonly Aim[];
  /** The faces whose exit ended this tick: the runtime puts what lay under them in their place. */
  readonly ended: readonly Leaving[];
}

/**
 * This tick's aims: each leaving face bound for its exit pose from when it
 * began to leave, on the declared span and ease; each face whose exit ended
 * set back to rest at once, since what shows there now is what lay under it.
 */
export function presences(
  leaving: Leavings,
  rest: (box: FaceBox) => Pose,
  ease: Ease,
  now: number
): PresenceStep {
  const aims: Aim[] = [];
  const ended: Leaving[] = [];
  const next = new Map<string, Leaving>();
  for (const [id, going] of leaving) {
    const at = rest(going.box);
    if (now >= exitEnd(going)) {
      ended.push(going);
      aims.push({ id, pose: at, rest: at, transition: { type: 'instant' } });
      continue;
    }
    next.set(id, going);
    const { opacity, y } = going.box.exit;
    aims.push({
      id,
      pose: { ...at, opacity, y },
      rest: at,
      transition: {
        type: 'tween',
        duration: going.box.ms,
        ease,
        delay: Math.max(0, going.since - now),
      },
    });
  }
  return { leaving: ended.length === 0 ? leaving : next, aims, ended };
}
