/**
 * The Noticeboard (V10, docs/CIVIC_VOTES_SECTION.md §5): the head of the day's
 * queue pinned as notices, and what a notice says when a resident forwards it.
 *
 * Pure. What leaves the device is composed here, where a test can read it: the
 * question, whose question it is, when it closes - in words and as a date,
 * since a forwarded message outlives its countdown - and the topic's own page.
 * No option, no count, no stance.
 */

import type { Locale } from '@/lib/i18n';
import { isOpenAt, type CivicBallot } from './ballot';
import { formatTimeLeft } from './civic-format';
import { composeQueue } from './civic-votes';
import { CIVIC_VOTES } from './params';

/** WhatsApp's documented click-to-chat address; the resident picks the recipients. */
const WHATSAPP_SEND = 'https://wa.me/';

/** The notices pinned, in the queue's order, and how many open topics the queue ranks. */
export function composeNotices(ballots: readonly CivicBallot[], now: number) {
  const { queue, total } = composeQueue(ballots, now);
  return { notices: queue.slice(0, CIVIC_VOTES.noticeboard.notices), total };
}

/**
 * While the resident is inside the board - pointer, focus, or a dialog opened
 * from it - the notices keep their places, and one that has closed leaves.
 * Otherwise the board takes the fresh order.
 */
export const holdNotices = (
  held: readonly CivicBallot[],
  fresh: readonly CivicBallot[],
  now: number,
  engaged: boolean
): readonly CivicBallot[] => (engaged ? held.filter((ballot) => isOpenAt(ballot, now)) : fresh);

/** The words of a forwarded notice, from the section's copy. */
export interface NoticeWords {
  readonly byline: (town: string) => string;
  readonly closes: (left: string, at: string) => string;
  readonly invite: string;
}

/** The Web Share fields: the headline leads the text too, since a target may drop `title`. */
export interface ForwardedNotice {
  readonly title: string;
  readonly text: string;
  readonly url: string;
}

/**
 * A notice as it is forwarded, composed at the moment of the tap; null once
 * the topic has closed, so a closed question is never sent on as open.
 */
export function forwardNotice(
  ballot: CivicBallot,
  {
    now,
    locale,
    site,
    topicHref,
  }: {
    now: number;
    locale: Locale;
    /** The canonical origin - a forwarded link points at the real site. */
    site: string;
    /** The section's own route to a topic's page. */
    topicHref: (voteId: string) => string;
  },
  words: NoticeWords
): ForwardedNotice | null {
  if (!isOpenAt(ballot, now)) return null;
  const left = formatTimeLeft(ballot.vote.endDate, now, locale);
  if (!left) return null;
  const at = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: CIVIC_VOTES.timeZone,
  }).format(new Date(ballot.vote.endDate));
  const title = ballot.vote.title;
  return {
    title,
    text: [title, words.byline(ballot.vote.municipality), words.closes(left, at), words.invite].join(
      '\n'
    ),
    url: new URL(topicHref(ballot.vote.id), site).href,
  };
}

/**
 * WhatsApp takes one text field: the message, then its link, once. Encoded
 * per component (spaces as %20, as WhatsApp documents) - form encoding's `+`
 * would arrive as a literal plus.
 */
export const whatsappHref = (notice: ForwardedNotice): string =>
  `${WHATSAPP_SEND}?text=${encodeURIComponent(`${notice.text}\n${notice.url}`)}`;
