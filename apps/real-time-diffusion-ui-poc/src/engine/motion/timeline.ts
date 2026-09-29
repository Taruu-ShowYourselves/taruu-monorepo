/**
 * The motion engine's timeline (docs/RTD_ANIMATION.md §3, §4): animations of
 * named tracks placed on one clock by GSAP's position grammar - the one
 * anime.js and Motion echo - and sampled as a whole at any time. Pure: adding
 * returns a new timeline; nothing plays until something samples it.
 *
 * Positions, in ms: a number is absolute; `'+=200'`/`'-=200'` is relative to
 * the timeline's end; `'<'` is the previous animation's start and `'>'` its
 * end, either followed by an offset (`'<200'`, `'>-100'`, `'<+=200'`) or a
 * share of the previous animation (`'<25%'`); a label, with an optional
 * offset (`'intro+=100'`); a percentage after `+=`/`-=` is a share of the
 * animation being placed. The default is the end.
 */

import type { Animation } from './animation';

export type Position = number | string;

export interface Entry {
  readonly track: string;
  readonly animation: Animation<number>;
  readonly start: number;
}

export interface Timeline {
  readonly entries: readonly Entry[];
  readonly labels: ReadonlyMap<string, number>;
  readonly duration: number;
}

export const EMPTY_TIMELINE: Timeline = { entries: [], labels: new Map(), duration: 0 };

const OFFSET = /^([+-]=?)?(-?\d*\.?\d+)(%)?$/;

/** An offset: ms, or a share of `base` when it ends in `%`; null for anything else. */
function offsetOf(text: string, base: number): number | null {
  if (text === '') return 0;
  const match = OFFSET.exec(text);
  if (!match) return null;
  const sign = match[1]?.startsWith('-') ? -1 : 1;
  const amount = Number(match[2]);
  return sign * (match[3] ? (amount / 100) * base : amount);
}

/** Where an animation of `duration` starts on `timeline` at `position`. */
export function startOf(
  timeline: Timeline,
  position: Position | undefined,
  duration: number
): number {
  const end = timeline.duration;
  if (position === undefined) return end;
  if (typeof position === 'number') return Math.max(0, position);
  const previous = timeline.entries[timeline.entries.length - 1];
  const previousStart = previous?.start ?? end;
  const previousDuration = previous?.animation.duration ?? 0;
  const text = position.trim();
  if (text.startsWith('<') || text.startsWith('>')) {
    const anchor = text.startsWith('<') ? previousStart : previousStart + previousDuration;
    const offset = offsetOf(text.slice(1), previousDuration);
    if (offset === null) throw new RangeError(`not a position: ${position}`);
    return Math.max(0, anchor + offset);
  }
  if (text.startsWith('+=') || text.startsWith('-=')) {
    const offset = offsetOf(text, duration);
    if (offset === null) throw new RangeError(`not a position: ${position}`);
    return Math.max(0, end + offset);
  }
  const labelled = /^([A-Za-z_][\w-]*)([+-]=.+)?$/.exec(text);
  if (labelled) {
    const at = timeline.labels.get(labelled[1] ?? '');
    if (at === undefined) throw new RangeError(`no label: ${labelled[1] ?? ''}`);
    const offset = labelled[2] ? offsetOf(labelled[2], duration) : 0;
    if (offset === null) throw new RangeError(`not a position: ${position}`);
    return Math.max(0, at + offset);
  }
  const absolute = Number(text);
  if (Number.isFinite(absolute)) return Math.max(0, absolute);
  throw new RangeError(`not a position: ${position}`);
}

/** The timeline with an animation of `track` placed at `position`. */
export function add(
  timeline: Timeline,
  track: string,
  animation: Animation<number>,
  position?: Position
): Timeline {
  const start = startOf(timeline, position, animation.duration);
  return {
    entries: [...timeline.entries, { track, animation, start }],
    labels: timeline.labels,
    duration: Math.max(timeline.duration, start + animation.duration),
  };
}

/** The timeline with a label at `position` (the end by default). */
export function label(timeline: Timeline, name: string, position?: Position): Timeline {
  const at = startOf(timeline, position, 0);
  return { ...timeline, labels: new Map([...timeline.labels, [name, at]]) };
}

/** Another timeline placed inside this one as a unit (GSAP's nesting, anime.js's `sync`). */
export function nest(timeline: Timeline, child: Timeline, position?: Position): Timeline {
  const start = startOf(timeline, position, child.duration);
  return {
    entries: [
      ...timeline.entries,
      ...child.entries.map((entry) => ({ ...entry, start: entry.start + start })),
    ],
    labels: new Map([
      ...timeline.labels,
      ...[...child.labels].map(([name, at]): [string, number] => [name, at + start]),
    ]),
    duration: Math.max(timeline.duration, start + child.duration),
  };
}

/**
 * Every track's value at `elapsed`: each track reads the latest of its
 * animations to have started; a track none of whose animations has started
 * is absent (it keeps its rest value).
 */
export function sample(timeline: Timeline, elapsed: number): ReadonlyMap<string, number> {
  const values = new Map<string, { start: number; value: number }>();
  for (const { track, animation, start } of timeline.entries) {
    if (elapsed < start) continue;
    const held = values.get(track);
    if (held && held.start > start) continue;
    values.set(track, { start, value: animation.at(elapsed - start) });
  }
  return new Map([...values].map(([track, { value }]) => [track, value]));
}

/**
 * anime.js's position in the grammar above: its `'<'` is the previous
 * animation's end (GSAP's `'>'`) and `'<<'` its start (GSAP's `'<'`), each
 * with an optional offset; numbers, `'+='`/`'-='` and labels read the same.
 */
export function animePosition(position: Position): Position {
  if (typeof position === 'number') return position;
  const text = position.trim();
  if (text.startsWith('<<')) return `<${text.slice(2)}`;
  if (text.startsWith('<')) return `>${text.slice(1)}`;
  return text;
}

const MOTION_OFFSET = /^(<?)([+-])(\d*\.?\d+)$/;

/**
 * Motion's `at` in the grammar above: a number is seconds from the start;
 * `'+0.5'`/`'-0.2'` are seconds after or before the previous segment ends;
 * `'<'` is its start, optionally offset (`'<+0.5'`); anything else a label.
 */
export function motionAt(at: number | string): Position {
  if (typeof at === 'number') return at * 1000;
  const text = at.trim();
  if (text === '<') return '<';
  const offset = MOTION_OFFSET.exec(text);
  if (!offset) return text;
  const ms = Number(offset[3]) * 1000;
  return `${offset[1] === '<' ? '<' : '>'}${offset[2] ?? '+'}${ms}`;
}
