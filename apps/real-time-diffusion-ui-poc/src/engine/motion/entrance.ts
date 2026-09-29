/**
 * Entrances (docs/RTD_ANIMATION.md §4): the site's `<Reveal />`. A host on
 * screen and not yet seen holds its rows back - posed at once at what lies
 * under them and lowered by its rise - once what lies under them is the
 * model's painting, and keeps them held while it is on screen. The first tick
 * its share on screen (IntersectionObserver's ratio) reaches the share it
 * plays at with its keyframes there, it is seen for good: held back, it plays -
 * each row tweens to rest over the host's span after its own delay - and
 * never held back, it is shown as it stands. Pure: the runtime reads the
 * hosts off the laid tree and hands the aims to the driver.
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

/** When each host played; a host absent has not; one shown without playing, at `SHOWN`. */
export type Seen = ReadonlyMap<string, number>;

export const NOT_SEEN: Seen = new Map();

/** When a host shown as it stands played: before any tick, so it is settled at once. */
export const SHOWN = Number.NEGATIVE_INFINITY;

/** The hosts seen, and those holding their rows back now. */
export interface Entering {
  readonly seen: Seen;
  readonly held: ReadonlySet<string>;
}

export const NOT_ENTERED: Entering = { seen: NOT_SEEN, held: new Set() };

/** IntersectionObserver's ratio: the share of `rect` between `top` and `bottom`. */
export const shareOnScreen = (rect: Rect, top: number, bottom: number): number =>
  rect.height > 0
    ? Math.max(0, Math.min(bottom, rect.y + rect.height) - Math.max(top, rect.y)) / rect.height
    : 0;

export interface EntranceStep {
  readonly state: Entering;
  readonly aims: readonly Aim[];
}

export interface EntranceInput {
  readonly hosts: readonly Host[];
  readonly state: Entering;
  readonly view: { readonly top: number; readonly bottom: number };
  /** Whether the keyframes under a host's share on screen are there to reveal. */
  readonly painted: (host: Host) => boolean;
  /** Whether what lies under every row of a host is the model's painting: only then is it held back. */
  readonly underlaid: (host: Host) => boolean;
  /** A row's rest: the palette it is painted in. */
  readonly rest: (row: EntranceRow) => Pose;
  readonly ease: Ease;
  readonly now: number;
}

/** Whether a host has played and its last row is at rest: nothing of it moves again. */
export function settled(host: Host, seen: Seen, now: number): boolean {
  const playedAt = seen.get(host.id);
  const last = host.rows.reduce((latest, { delayMs }) => Math.max(latest, delayMs), 0);
  return playedAt !== undefined && now > playedAt + last + host.ms;
}

/** The hosts seen and held after this tick, and the aims their rows take. */
export function entrances(input: EntranceInput): EntranceStep {
  const { hosts, view, now } = input;
  const seen = new Map(input.state.seen);
  const held = new Set<string>();
  const aims: Aim[] = [];
  for (const host of hosts) {
    const onScreen = shareOnScreen(host.rect, view.top, view.bottom);
    // A host taller than the view can never show its threshold's share; it
    // plays at the most of it that can show at once, or it would stay hidden.
    const reachable = Math.min(1, (view.bottom - view.top) / Math.max(host.rect.height, 1));
    const due = onScreen >= Math.min(host.threshold, reachable);
    const wasHeld = input.state.held.has(host.id);
    if (!seen.has(host.id) && onScreen > 0 && due && input.painted(host)) {
      seen.set(host.id, wasHeld ? now : SHOWN);
    }
    const playedAt = seen.get(host.id);
    if (playedAt === undefined) {
      if (onScreen === 0 || !(wasHeld || input.underlaid(host))) continue;
      // On screen, not yet seen, over the model's painting: held back at once.
      held.add(host.id);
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
  // Unchanged, each part keeps its identity, so a reader can tell.
  const sameSeen = seen.size === input.state.seen.size;
  const sameHeld =
    held.size === input.state.held.size && [...held].every((id) => input.state.held.has(id));
  return {
    state:
      sameSeen && sameHeld
        ? input.state
        : { seen: sameSeen ? input.state.seen : seen, held: sameHeld ? input.state.held : held },
    aims,
  };
}
