/**
 * What a spotlight's card prints (docs/HOME_SPOTLIGHT.md §3.2, §3.5, §3.8),
 * derived purely from one printed vote and the minute clock. The card at
 * the centre and every card cascading from it print through this one
 * function, so a fact never prints differently on two cards.
 */

import {
  countOf,
  formatAgo,
  formatTimeLeft,
  TIME_UNIT_MS,
  type Count,
} from '@sync/civic/living-consensus/civic-format';
import { SPOTLIGHT } from '@sync/civic/living-consensus/params';
import { LIVE_TALLY_COPY } from '@sync/civic/press/LiveTally.copy';
import { SPOTLIGHT_COPY } from '@sync/civic/press/Spotlight.copy';
import type { BoothBox } from './home-bento';
import type { Locale } from './i18n';

/**
 * The record's clock as the meta line says it: closing within
 * `SPOTLIGHT.closingHours` (printed in the accent), opened within
 * `SPOTLIGHT.freshHours`, or simply open until its close. A window closing
 * soon outranks one that opened lately: it is the one a reader can miss.
 */
export type CardClockTone = 'closing' | 'opened' | 'open';

export interface CardClock {
  readonly tone: CardClockTone;
  readonly phrase: string;
}

export interface CardFacts {
  /** The meta line's first part: the vote's place, the Knesset's scope for its own items. */
  readonly place: string;
  readonly title: string;
  /** Every answer counted so far. */
  readonly answers: Count;
  /** The meta line's status after the middle dot; null while the minute clock has not run. */
  readonly clock: CardClock | null;
}

const HOUR_MS = TIME_UNIT_MS.hour;

/** Within `hours` of `now`, either side: a window's close ahead, its opening behind. */
const within = (iso: string, now: number, hours: number): boolean =>
  Math.abs(Date.parse(iso) - now) <= hours * HOUR_MS;

const clockOf = (box: BoothBox, now: number, locale: Locale): CardClock | null => {
  // A window that closed since the read prints no clock: the next read drops the vote.
  const left =
    Date.parse(box.vote.endDate) > now ? formatTimeLeft(box.vote.endDate, now, locale) : null;
  if (left === null) return null;
  const closes = LIVE_TALLY_COPY[locale].closes(left);
  if (within(box.vote.endDate, now, SPOTLIGHT.closingHours)) {
    return { tone: 'closing', phrase: closes };
  }
  const ago = formatAgo(box.vote.openedAt, now, locale);
  return ago !== null && within(box.vote.openedAt, now, SPOTLIGHT.freshHours)
    ? { tone: 'opened', phrase: SPOTLIGHT_COPY[locale].opened(ago) }
    : { tone: 'open', phrase: closes };
};

/**
 * One card's facts: its place, its title, its answer count, and the
 * record's clock (none while `now` is null, on the server and the first
 * paint, so the page never prints a time left that was already wrong).
 */
export function cardFactsOf(box: BoothBox, now: number | null, locale: Locale): CardFacts {
  return {
    place: box.vote.place,
    title: box.vote.title,
    answers: countOf(box.tally.total, locale),
    clock: now === null ? null : clockOf(box, now, locale),
  };
}
