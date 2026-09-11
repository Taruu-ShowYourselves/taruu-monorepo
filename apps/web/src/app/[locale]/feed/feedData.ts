/**
 * Feed assembly - one stream out of two desks.
 *
 * The municipal desk (discovery-found topics) and the national desk (Knesset
 * day-order items) are different tables with different evidence, but the
 * reader gets one continuous stream. This module flattens both into a single
 * serialisable shape the client reader can order and render without touching
 * the database again.
 */

import { formatBillTitle } from '@/lib/knesset/billTitle';
import { KNESSET_SCOPE } from '@sync/shared';
import type { Locale } from '@/lib/i18n';
import type { KnessetItem, KnessetRanking } from '@/lib/supabase/types';
import {
  toDeskTopic,
  type VoteWithRelations,
} from '@/components/press/sections/deskData';
import type {
  DeskRanking,
  DeskTopic,
} from '@/components/press/sections/DeskTopicRow';
import {
  formatAgendaDate,
  weekdayOf,
} from '@/components/press/sections/knessetAgendaData';

/** Where a national topic sits in the plenum's day order. */
export interface FeedAgenda {
  /** "13.07.2026", or null when the sitting date is unknown. */
  readonly date: string | null;
  readonly weekday: string | null;
  readonly ordinal: number | null;
  readonly itemType: string | null;
  readonly knessetNum: number | null;
  readonly isDiscussion: boolean;
}

/** The official document behind a national item - the bill on the table. */
export interface FeedDocument {
  /** AI summary of the attached official document (bill / proposal text). */
  readonly summary: string | null;
  /** fs.knesset.gov.il link to the original document. */
  readonly docUrl: string | null;
  /** Document class, e.g. 'הצעת חוק לקריאה הראשונה'. */
  readonly docGroup: string | null;
}

export interface FeedTopicItem {
  readonly id: string;
  /** Municipality name, or KNESSET_SCOPE for national items. */
  readonly scope: string;
  readonly isNational: boolean;
  /** 0-100 heat used for ordering: editorial ranking first, engagement second. */
  readonly heat: number;
  readonly topic: DeskTopic;
  readonly ranking: DeskRanking | null;
  readonly agenda: FeedAgenda | null;
  readonly document: FeedDocument | null;
}

/**
 * Distinct verified outlets behind a ranking's media score. Rows written
 * before the ranker counted its coverage carry no evidence and report null,
 * so the strip can fall back to the opaque sub-score instead of printing a
 * zero it cannot stand behind.
 */
function outletsCountedOf(evidence: unknown): number | null {
  if (!evidence || typeof evidence !== 'object') return null;
  const count = (evidence as { outletsCounted?: unknown }).outletsCounted;
  return typeof count === 'number' && Number.isFinite(count) ? count : null;
}

function toDeskRanking(row: KnessetRanking): DeskRanking {
  return {
    hotness: row.hotness,
    headline: row.headline,
    relevance: row.relevance,
    media: row.media,
    outletsCounted: outletsCountedOf(row.media_evidence),
    rationale: row.rationale,
    mediaRefs: Array.isArray(row.media_refs) ? row.media_refs : [],
    rankedAt: row.ranked_at,
  };
}

function toFeedAgenda(item: KnessetItem, locale: Locale): FeedAgenda {
  return {
    date: formatAgendaDate(item.session_date),
    weekday: weekdayOf(item.session_date, locale),
    ordinal: item.ordinal,
    itemType: item.item_type,
    knessetNum: item.knesset_num,
    isDiscussion: item.is_discussion,
  };
}

/** The item's official document, or null when it carries neither text nor link. */
function toFeedDocument(item: KnessetItem): FeedDocument | null {
  if (!item.summary && !item.doc_url) return null;
  return {
    summary: item.summary,
    docUrl: item.doc_url,
    docGroup: item.doc_group,
  };
}

/**
 * Flatten active votes (+ Knesset metadata and rankings) into the feed stream.
 * Nothing here is load-bearing beyond the vote itself: a missing ranking or
 * agenda row costs the card its evidence strip, never its ballot.
 */
export function buildFeedItems(
  votes: readonly VoteWithRelations[],
  knessetItems: readonly KnessetItem[],
  rankings: ReadonlyMap<string, KnessetRanking>,
  locale: Locale = 'he',
  /** voteId → plate URL. Omitted, every card simply prints without art. */
  art: ReadonlyMap<string, string> = new Map()
): FeedTopicItem[] {
  const agendaByVote = new Map(knessetItems.map((item) => [item.vote_id, item]));

  return votes.map((vote) => {
    const rankingRow = rankings.get(vote.id) ?? null;
    const agendaRow = agendaByVote.get(vote.id) ?? null;
    const isNational = vote.municipality_id === KNESSET_SCOPE;
    const base = toDeskTopic(vote, art.get(vote.id) ?? null);
    // National titles arrive as legal citations; split them so the feed sets
    // the same headline the Knesset desk does.
    const topic: DeskTopic = isNational
      ? { ...base, titleParts: formatBillTitle(base.title) }
      : base;

    return {
      id: vote.id,
      scope: vote.municipality_id,
      isNational,
      heat: rankingRow?.hotness ?? topic.source?.hotness ?? 0,
      topic,
      ranking: rankingRow ? toDeskRanking(rankingRow) : null,
      agenda: agendaRow ? toFeedAgenda(agendaRow, locale) : null,
      document: agendaRow ? toFeedDocument(agendaRow) : null,
    };
  });
}

/**
 * Everything on a card a reader might search by, as one string.
 *
 * Kept next to the assembly rather than in `lib/feed/search` on purpose: the
 * search module decides what *matches*, this decides what a card *prints*.
 * Options are included - "תחבורה ציבורית" is often only in the ballot text -
 * and so is the scope, so a town name typed into the box works even before
 * the reader finds the desk chip.
 */
export function feedSearchText(item: FeedTopicItem): string {
  const { topic, ranking, document: doc, agenda } = item;

  return [
    item.scope,
    topic.title,
    topic.titleParts?.headline ?? null,
    topic.titleParts?.kicker ?? null,
    topic.titleParts?.qualifier ?? null,
    topic.description,
    ranking?.headline ?? null,
    ranking?.rationale ?? null,
    doc?.summary ?? null,
    doc?.docGroup ?? null,
    agenda?.itemType ?? null,
    ...topic.options.map((option) => option.text),
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * The edition's print run - the feed is a reader, not an archive.
 *
 * SSR-ing every active ballot put ~7.4MB of HTML on the wire once the ledger
 * passed a thousand topics (the desk hit the same wall at ~3MB and capped its
 * run; this is the same trade). Every municipality keeps its lead topic so
 * the client's locality ordering always finds the reader's town; beyond that
 * the budget goes to the hottest topics countrywide, with per-desk caps so no
 * town or the Knesset floods the run. The full ledger stays a click away on
 * /votes, and the feed's search searches the run it printed.
 */
const FEED_TOPICS_PER_MUNICIPALITY = 4;
const FEED_TOPICS_NATIONAL = 30;
const FEED_TOPICS_TOTAL = 150;

export function trimFeedRun(items: readonly FeedTopicItem[]): FeedTopicItem[] {
  const byScope = new Map<string, FeedTopicItem[]>();
  for (const item of items) {
    const bucket = byScope.get(item.scope);
    if (bucket) bucket.push(item);
    else byScope.set(item.scope, [item]);
  }
  for (const bucket of byScope.values()) {
    bucket.sort((a, b) => b.heat - a.heat);
  }

  const capOf = (scope: string) =>
    scope === KNESSET_SCOPE ? FEED_TOPICS_NATIONAL : FEED_TOPICS_PER_MUNICIPALITY;

  // Every desk's lead first - the guarantee - hottest desks first.
  const run: FeedTopicItem[] = [];
  const leads = [...byScope.values()]
    .map((bucket) => bucket[0])
    .sort((a, b) => b.heat - a.heat);
  run.push(...leads.slice(0, FEED_TOPICS_TOTAL));

  // Then the hottest of the rest, inside each desk's own cap.
  const taken = new Map<string, number>();
  for (const item of run) taken.set(item.scope, 1);
  const rest = [...byScope.values()]
    .flatMap((bucket) => bucket.slice(1))
    .sort((a, b) => b.heat - a.heat);
  for (const item of rest) {
    if (run.length >= FEED_TOPICS_TOTAL) break;
    const had = taken.get(item.scope) ?? 0;
    if (had >= capOf(item.scope)) continue;
    taken.set(item.scope, had + 1);
    run.push(item);
  }

  return run;
}
