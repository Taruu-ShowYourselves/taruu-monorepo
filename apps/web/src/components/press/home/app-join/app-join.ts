/**
 * The join section's reading and its notifications (docs/HOME_CANVAS_BUILD.md
 * §4.6), pure: what the server reads for the lock screen - the leading open
 * ballot and every authority's score - and the notifications composed from
 * it for a guest and for a member. Every figure a notification carries is
 * read; where it is not, the notification prints its own words without it.
 * A failed read is not "not measured yet": an unmeasured score prints as
 * such, a score that could not be read prints no figure. No React.
 */

import { CIVIC_TIME_ZONE } from '@sync/shared';
import type { MunicipalityCivicStats } from '@sync/shared/contracts';
import type { AppJoinCopy, JoinVenue } from '@sync/civic/press/AppJoin.copy';
import {
  countOf,
  formatAgo,
  formatCivicTime,
  TIME_UNIT_MS,
} from '@sync/civic/living-consensus/civic-format';
import { tallyOf } from '@sync/civic/living-consensus/tally';
import type { BoothVote } from '@/lib/home-bento';
import type { Locale } from '@/lib/i18n';
import { scopeOf } from '@/lib/vote-desk';

/** The headline's id: the section's accessible name. */
export const JOIN_TITLE_ID = 'app-join-title';

/** The open ballot the notifications are about, as read. */
export interface LeadBallot {
  readonly title: string;
  readonly venue: JoinVenue;
  /** When its current window opened. */
  readonly openedAt: string;
  readonly endDate: string;
  /** Answers counted when the page was printed. */
  readonly voters: number;
}

/**
 * Every authority's overall score as read, by its code: a number when
 * measured, null when not measured yet. An authority the table does not
 * hold has no reading.
 */
export type ScoreTable = Readonly<Record<string, number | null>>;

/** What the server hands the lock screen; null where a read failed or found nothing. */
export interface JoinReading {
  readonly lead: LeadBallot | null;
  readonly scores: ScoreTable | null;
}

/** A run of a notification's body: words, or a signed score (`ScoreText`). */
export type NotePart =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'score'; readonly score: number };

export type NoteKind = 'opening' | 'counted' | 'rate' | 'score';

export interface JoinNote {
  readonly kind: NoteKind;
  readonly title: string;
  /** When it arrived; null where no time is read. */
  readonly when: string | null;
  readonly body: readonly NotePart[];
}

/** The signed-in reader, as far as the notifications read them. */
export interface JoinMember {
  readonly municipality: string;
}

const NO_VENUE: JoinVenue = { kind: 'none' };

export const venueOf = (place: string): JoinVenue =>
  scopeOf(place) === 'knesset' ? { kind: 'knesset' } : { kind: 'town', name: place };

/**
 * The ballot the notifications follow, from the leading open ballot of each
 * scope (`leadingVotes`): the authority's when one is open - the
 * notifications tell an authority's story, its ballot and its score - else
 * the Knesset's; none when nothing is open.
 */
export function leadOf(leaders: readonly BoothVote[]): LeadBallot | null {
  const vote =
    leaders.find((leader) => scopeOf(leader.place) === 'municipal') ?? leaders[0] ?? null;
  return vote === null
    ? null
    : {
        title: vote.title,
        venue: venueOf(vote.place),
        openedAt: vote.openedAt,
        endDate: vote.endDate,
        voters: tallyOf(vote.options).total,
      };
}

/** The score table from the civic stats read: each authority's overall score, null unmeasured. */
export const scoreTableOf = (rows: readonly MunicipalityCivicStats[]): ScoreTable =>
  Object.fromEntries(rows.map((row) => [row.municipality, row.overallScore]));

/** A score as the notification reads it: measured, not measured yet, or not read. */
export type ScoreReading =
  | { readonly kind: 'measured'; readonly score: number }
  | { readonly kind: 'unmeasured' }
  | { readonly kind: 'unread' };

export function scoreReadingOf(scores: ScoreTable | null, venue: JoinVenue): ScoreReading {
  if (scores === null || venue.kind !== 'town' || !Object.hasOwn(scores, venue.name)) {
    return { kind: 'unread' };
  }
  const score = scores[venue.name];
  return score === null || score === undefined
    ? { kind: 'unmeasured' }
    : { kind: 'measured', score };
}

/** A title as the first sentence of a body: its own closing mark, or a full stop. */
export const sentenceOf = (title: string): string => {
  const trimmed = title.trim();
  return /[.!?…]$/u.test(trimmed) ? trimmed : `${trimmed}.`;
};

/** The civic calendar day a moment falls on, comparable as text (YYYY-MM-DD). */
const civicDayOf = (at: number): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: CIVIC_TIME_ZONE }).format(at);

/** Days in a week: within one, a close is said by its weekday. */
const WEEK_DAYS = 7;

/**
 * When a ballot closes, said the way a notification says it, on the civic
 * clock: its hour when it closes today, its weekday within the week, its
 * day and month after that. Null for a date that cannot be read.
 */
export function closesOn(endDate: string, now: number, locale: Locale): string | null {
  const at = Date.parse(endDate);
  if (!Number.isFinite(at)) return null;
  if (civicDayOf(at) === civicDayOf(now)) return formatCivicTime(endDate, locale);
  const options: Intl.DateTimeFormatOptions =
    at - now < WEEK_DAYS * TIME_UNIT_MS.day
      ? { weekday: 'long', timeZone: CIVIC_TIME_ZONE }
      : { day: 'numeric', month: 'long', timeZone: CIVIC_TIME_ZONE };
  return new Intl.DateTimeFormat(locale, options).format(at);
}

const text = (words: string): NotePart => ({ kind: 'text', text: words });

function openingNote(
  lead: LeadBallot | null,
  t: AppJoinCopy,
  locale: Locale,
  at: number
): JoinNote {
  const closes = lead === null ? null : closesOn(lead.endDate, at, locale);
  return {
    kind: 'opening',
    title: t.notes.opening.title(lead?.venue ?? NO_VENUE),
    when: lead === null ? null : formatAgo(lead.openedAt, at, locale),
    body: [
      text(
        lead === null || closes === null
          ? t.notes.opening.unread
          : t.notes.opening.body(sentenceOf(lead.title), closes)
      ),
    ],
  };
}

/** No one else to vote beside: a ballot with no answers yet prints the note without a count. */
function countedNote(lead: LeadBallot | null, t: AppJoinCopy, locale: Locale): JoinNote {
  return {
    kind: 'counted',
    title: t.notes.counted.title,
    when: t.notes.counted.when,
    body: [
      text(
        lead === null || lead.voters === 0
          ? t.notes.counted.unread
          : t.notes.counted.body(countOf(lead.voters, locale), lead.venue)
      ),
    ],
  };
}

function rateNote(venue: JoinVenue, t: AppJoinCopy): JoinNote {
  return {
    kind: 'rate',
    title: t.notes.rate.title(venue),
    when: t.notes.rate.when,
    body: [text(t.notes.rate.body(venue))],
  };
}

function scoreNote(venue: JoinVenue, reading: ScoreReading, t: AppJoinCopy): JoinNote {
  const s = t.notes.score;
  const body: readonly NotePart[] =
    reading.kind === 'measured'
      ? [text(s.measured.lead), { kind: 'score', score: reading.score }, text(s.measured.tail)]
      : [text(reading.kind === 'unmeasured' ? s.unmeasured : s.unread(venue))];
  return { kind: 'score', title: s.title(venue), when: s.when, body };
}

/**
 * A guest's lock screen: what the app sends, told on the leading open
 * ballot - it opening, a vote on it counted beside its voters, a request
 * to rate its house, and its authority's score.
 */
export function guestNotes(
  reading: JoinReading,
  t: AppJoinCopy,
  locale: Locale,
  at: number
): readonly JoinNote[] {
  const venue = reading.lead?.venue ?? NO_VENUE;
  return [
    openingNote(reading.lead, t, locale, at),
    countedNote(reading.lead, t, locale),
    rateNote(venue, t),
    scoreNote(venue, scoreReadingOf(reading.scores, venue), t),
  ];
}

/**
 * A member's lock screen: only what a read of their own backs. Their
 * authority's score prints (their profile's authority, the score table);
 * the ballots waiting for them, their last vote counted and their ratings
 * have no member read yet, so they do not print.
 */
export function memberNotes(
  member: JoinMember,
  reading: JoinReading,
  t: AppJoinCopy
): readonly JoinNote[] {
  const place = member.municipality.trim();
  if (place === '') return [];
  const venue = venueOf(place);
  return venue.kind === 'town' ? [scoreNote(venue, scoreReadingOf(reading.scores, venue), t)] : [];
}
