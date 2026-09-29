/**
 * Entrances (docs/RTD_ANIMATION.md §4): the site's `<Reveal />`. A host
 * armed when composed holds its rows back - posed at once at the paper and
 * lowered by its rise - wherever it is on screen, until the first tick that
 * `threshold` of it is on screen (IntersectionObserver's ratio) with its
 * keyframes there; then it plays: each row tweens to rest over the host's
 * span after its own delay, and the host is seen for good. Pure: the
 * runtime reads the hosts off the laid tree and hands the aims to the
 * driver.
 */

import type { Rect } from '../../layout';
import type { Aim } from './drive';
import type { Ease } from './easing';
import type { Pose } from './pose';

export interface EntranceRow {
  readonly id: string;
  readonly body: Rect;
  readonly delayMs: number;
  /** Fades in without rising. */
  readonly fades: boolean;
}

/** A host as the runtime reads it: its box, its span and rise (model px), its rows. */
export interface Host {
  readonly id: string;
  readonly rect: Rect;
  readonly threshold: number;
  readonly ms: number;
  readonly rise: number;
  readonly rows: readonly EntranceRow[];
}

/** When each host played; a host absent has not. */
export type Seen = ReadonlyMap<string, number>;

export const NOT_SEEN: Seen = new Map();

/** IntersectionObserver's ratio: the share of `rect` between `top` and `bottom`. */
export const shareOnScreen = (rect: Rect, top: number, bottom: number): number =>
  rect.height > 0
    ? Math.max(0, Math.min(bottom, rect.y + rect.height) - Math.max(top, rect.y)) / rect.height
    : 0;

export interface EntranceStep {
  readonly seen: Seen;
  readonly aims: readonly Aim[];
}

export interface EntranceInput {
  readonly hosts: readonly Host[];
  readonly seen: Seen;
  readonly view: { readonly top: number; readonly bottom: number };
  /** Whether the keyframes under a host's share on screen are there to reveal. */
  readonly painted: (host: Host) => boolean;
  /** A row's rest: the palette it is painted in. */
  readonly rest: (row: EntranceRow) => Pose;
  readonly ease: Ease;
  readonly now: number;
}

/** The hosts seen after this tick, and the aims their rows take. */
export function entrances(input: EntranceInput): EntranceStep {
  const { hosts, view, now } = input;
  const seen = new Map(input.seen);
  const aims: Aim[] = [];
  for (const host of hosts) {
    const onScreen = shareOnScreen(host.rect, view.top, view.bottom);
    // A host taller than the view can never show its threshold's share; it
    // plays at the most of it that can show at once, or it would stay hidden.
    const reachable = Math.min(1, (view.bottom - view.top) / Math.max(host.rect.height, 1));
    const due = onScreen >= Math.min(host.threshold, reachable);
    if (!seen.has(host.id) && onScreen > 0 && due && input.painted(host)) {
      seen.set(host.id, now);
    }
    const playedAt = seen.get(host.id);
    if (playedAt === undefined) {
      if (onScreen === 0) continue;
      // Armed and not yet seen: held back at once.
      for (const row of host.rows) {
        const rest = input.rest(row);
        const hidden = { ...rest, opacity: 0, y: row.fades ? 0 : host.rise };
        aims.push({ id: row.id, pose: hidden, rest, transition: { type: 'instant' } });
      }
      continue;
    }
    // Playing: each row bound for rest, from the tick it played, after its delay.
    for (const row of host.rows) {
      if (now > playedAt + row.delayMs + host.ms) continue;
      const rest = input.rest(row);
      aims.push({
        id: row.id,
        pose: rest,
        rest,
        transition: {
          type: 'tween',
          duration: host.ms,
          ease: input.ease,
          delay: Math.max(0, playedAt + row.delayMs - now),
        },
      });
    }
  }
  // Seen only grows: unchanged, it keeps its identity, so a reader can tell.
  return { seen: seen.size === input.seen.size ? input.seen : seen, aims };
}
