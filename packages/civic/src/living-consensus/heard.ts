/**
 * What residents are heard raising (docs/SITE_BENTO_LIVE.md §2): a topic the
 * discovery pipeline gathered from public group discussion in a town. A
 * heard topic is not a vote and never prints as one. It carries the topic's
 * own words, its town, its category and urgency, and how much it was
 * discussed; the quoted posts behind it (`evidence_excerpt`) are residents'
 * words and are never read, let alone printed.
 */

import { isCivicCategory, type CivicCategory } from '@sync/shared';

export interface HeardTopic {
  readonly id: string;
  readonly title: string;
  /** The machine-written summary, or null when it failed the contact check. */
  readonly summary: string | null;
  /** The town, as the site names it (`votes.municipality_id`). */
  readonly town: string;
  readonly category: CivicCategory | null;
  /** 0 to 1, as the pipeline scored it. */
  readonly urgency: number | null;
  /** Posts the pipeline read to find the topic. */
  readonly sampleSize: number;
  /** Discussion threads, comments and reactions it drew. */
  readonly discussions: number;
  readonly comments: number;
  readonly reactions: number;
  /** When it was heard (ISO). */
  readonly heardAt: string;
}

/** A `discovery.topics` row, projected to the fields a heard topic may print. */
export interface HeardTopicRow {
  readonly id: string;
  readonly municipality_slug: string;
  readonly title_he: string | null;
  readonly summary: string | null;
  readonly category: string | null;
  readonly urgency: number | null;
  readonly sample_size: number | null;
  readonly discussion_count: number | null;
  readonly comments_count: number | null;
  readonly reactions: Record<string, number> | number | null;
  readonly created_at: string;
}

/** The columns a heard read selects: never `evidence_excerpt`, never the source links. */
export const HEARD_TOPIC_COLUMNS =
  'id, municipality_slug, title_he, summary, category, urgency, sample_size, discussion_count, comments_count, reactions, created_at';

/**
 * Contact details a summary must not carry: an email, a phone number, a
 * link or a handle. A summary that carries one is dropped whole rather
 * than edited, so the site never prints a partial quote.
 */
const CONTACT = [
  /[\w.+-]+@[\w-]+\.[\w.-]+/u,
  /(?:\+972|\b0)(?:[\s-]?\d){8,9}\b/u,
  /https?:\/\/|www\./iu,
  /(?:^|\s)@[\p{L}\d_.]{2,}/u,
];

/** True when a summary carries no contact detail. */
export const isPrintableSummary = (text: string): boolean =>
  !CONTACT.some((pattern) => pattern.test(text));

const sumOf = (reactions: HeardTopicRow['reactions']): number =>
  typeof reactions === 'number'
    ? reactions
    : Object.values(reactions ?? {}).reduce((sum, count) => sum + (Number(count) || 0), 0);

const countOf = (value: number | null): number => Math.max(0, value ?? 0);

/**
 * A row as the site prints it, or null when it cannot be printed: its town
 * does not resolve to a place the site names, or it has no title.
 */
export function toHeardTopic(
  row: HeardTopicRow,
  townOf: (slug: string) => string | null
): HeardTopic | null {
  const town = townOf(row.municipality_slug);
  const title = row.title_he?.trim() ?? '';
  if (town === null || title === '') return null;
  const summary = row.summary?.trim() ?? '';
  return {
    id: row.id,
    title,
    summary: summary !== '' && isPrintableSummary(summary) ? summary : null,
    town,
    category: isCivicCategory(row.category) ? row.category : null,
    urgency: row.urgency,
    sampleSize: countOf(row.sample_size),
    discussions: countOf(row.discussion_count),
    comments: countOf(row.comments_count),
    reactions: sumOf(row.reactions),
    heardAt: row.created_at,
  };
}
