/**
 * The data engine's sources (docs/RTD_ENGINES.md §3): what the page reads,
 * how long a read stays fresh, and when the wall clock ticks. A read's window
 * is the response's own shared-cache window (`s-maxage`, else `max-age`) -
 * the site's edge declares how long its civic reads hold, so the canvas asks
 * again no sooner and holds no window of its own. The clock ticks on the
 * finest unit the section says time in. Pure.
 */

import { FINEST_TIME_UNIT, TIME_UNIT_MS } from '@sync/civic/living-consensus/civic-format';

/** The sources read over the network. */
export type ReadSource = 'local' | 'national' | 'field';

/** A read's value and how long it stays fresh, ms; null when the response names no window. */
export interface Read<T> {
  readonly value: T;
  readonly windowMs: number | null;
}

const SECOND_MS = 1000;
const WINDOW = /(?:^|,)\s*(s-maxage|max-age)\s*=\s*(\d+)/gi;

/** A `Cache-Control` value's shared-cache window, ms: `s-maxage` over `max-age`; null when it names neither. */
export function windowOf(cacheControl: string | null): number | null {
  if (!cacheControl) return null;
  const found = new Map<string, number>();
  for (const [, name, seconds] of cacheControl.matchAll(WINDOW)) {
    if (name && seconds) found.set(name.toLowerCase(), Number(seconds) * SECOND_MS);
  }
  return found.get('s-maxage') ?? found.get('max-age') ?? null;
}

/** Several reads' window together: the soonest any of them goes stale; null when none names one. */
export function soonest(windows: readonly (number | null)[]): number | null {
  const named = windows.filter((window): window is number => window !== null);
  return named.length === 0 ? null : Math.min(...named);
}

/** The clock's tick: the finest unit the civic compositions print time in. */
export const CLOCK_TICK_MS = TIME_UNIT_MS[FINEST_TIME_UNIT];

/** The next moment the clock ticks after `now`: its unit's next boundary. */
export const nextTick = (now: number): number =>
  (Math.floor(now / CLOCK_TICK_MS) + 1) * CLOCK_TICK_MS;
