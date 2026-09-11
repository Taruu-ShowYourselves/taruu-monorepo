/**
 * The edition, as variant 3 needs it.
 *
 * The canonical homepage hands the ledger to a desk, which prints topics as
 * headlines a reader browses. This variant prints ballots the reader answers
 * before they have scrolled anything, so the view model it needs is different
 * in kind: not a tile with engagement furniture, but a question with two
 * sides, a standing, and a deadline.
 *
 * Kept pure and free of `server-only` on purpose - the lead ballot is a
 * client component (it holds the reader's selection) and the queue is a
 * server one, and both read the same shapes.
 */

import { KNESSET_SCOPE, hotnessOf, reactionsTotalOf } from '@sync/shared';
import { formatBillTitle } from '@/lib/knesset/billTitle';
import { localePrefix, type Locale } from '@/lib/i18n';
import type {
  KnessetRanking,
  Vote,
  VoteOption,
  VoteSource,
} from '@/lib/supabase/types';

export type VoteWithRelations = Vote & {
  options: VoteOption[];
  source: VoteSource | null;
};

/** Which sovereign a ballot answers to. Both belong on the front page. */
export type BallotScope = 'local' | 'national';

export interface BallotSide {
  id: string;
  label: string;
  votes: number;
  /** Share of ballots cast on this topic, rounded. */
  pct: number;
}

export interface Ballot {
  id: string;
  scope: BallotScope;
  /**
   * Instrument, for national items: `הצעת חוק`, `חוק-יסוד`, `דיון מהיר`.
   * Null on municipal topics, whose titles are already written as headlines.
   */
  kicker: string | null;
  headline: string;
  standfirst: string;
  /** Arena the ballot answers to - a municipality name, or the Knesset. */
  city: string;
  /** Ballots cast, which is the number the reader is about to move. */
  total: number;
  participantCount: number;
  /** Days left to answer, or -1 once the box has closed. */
  daysLeft: number;
  /** 0-100 heat: the ranker's editorial score nationally, engagement locally. */
  heat: number | null;
  href: string;
  forSide: BallotSide | null;
  againstSide: BallotSide | null;
}

/* The two sides, named as the ledger names them. Municipal topics are written
   בעד/נגד; anything else falls back to the first two options in order, which
   is what the desk does for the same reason - a two-sided control surface has
   to put SOMETHING on both sides or it cannot be answered. */
const FOR_TEXT = /^(בעד|for)$/i;
const AGAINST_TEXT = /^(נגד|against)$/i;

function daysRemaining(endDate: string): number {
  const at = new Date(endDate).getTime();
  if (!Number.isFinite(at)) return -1;
  const ms = at - Date.now();
  if (ms <= 0) return -1;
  return Math.ceil(ms / 86_400_000);
}

function sidesOf(options: VoteOption[], total: number): {
  forSide: BallotSide | null;
  againstSide: BallotSide | null;
} {
  const pctOf = (votes: number) => (total > 0 ? Math.round((votes / total) * 100) : 0);
  const toSide = (o: VoteOption | undefined): BallotSide | null =>
    o ? { id: o.id, label: o.text, votes: o.votes, pct: pctOf(o.votes) } : null;

  const named = (re: RegExp) => options.find((o) => re.test(o.text.trim()));
  const unnamed = options.filter(
    (o) => !FOR_TEXT.test(o.text.trim()) && !AGAINST_TEXT.test(o.text.trim())
  );

  return {
    forSide: toSide(named(FOR_TEXT) ?? unnamed[0]),
    againstSide: toSide(named(AGAINST_TEXT) ?? unnamed[1]),
  };
}

/**
 * Where a side leads: the ballot itself, opened on the answer already given.
 *
 * `?option=` is the deep link the vote page already restores after a sign-in
 * round-trip, and it is what the desk's swipe navigates to - so a reader who
 * answers on the front page lands on the confirmation step, not back on the
 * question they just answered.
 */
export function sideHref(ballot: Ballot, side: BallotSide | null): string {
  if (!side) return ballot.href;
  return `${ballot.href}?option=${encodeURIComponent(side.id)}`;
}

/**
 * A national title, made answerable.
 *
 * Knesset rows arrive as legal citations - `הצעת חוק התכנון והבנייה (תיקון
 * 147), התשפ"ו-2026` - which is not a question anybody can take a side on.
 * Three grades, best first, exactly as the desk and the feed resolve it, so
 * every surface calls a bill the same thing: the ranker's curated headline,
 * then the subject split out of the citation, then the raw title.
 */
function nationalTitle(
  vote: VoteWithRelations,
  ranking: KnessetRanking | undefined
): { kicker: string | null; headline: string } {
  const curated = ranking?.headline?.trim();
  const parts = formatBillTitle(vote.title);
  return {
    kicker: parts.kicker,
    headline: curated || parts.headline || vote.title,
  };
}

export function toBallot(
  vote: VoteWithRelations,
  locale: Locale,
  ranking?: KnessetRanking
): Ballot {
  const total = vote.options.reduce((sum, o) => sum + o.votes, 0);
  const { forSide, againstSide } = sidesOf(vote.options, total);
  const national = vote.municipality_id === KNESSET_SCOPE;
  const { kicker, headline } = national
    ? nationalTitle(vote, ranking)
    : { kicker: null, headline: vote.title };

  /* Engagement heat is derived from the source's comments and reactions - the
     same curve the civic desk ranks by. National rows are ranked editorially
     instead: the ranker weighs public relevance and verified press coverage,
     which is a better claim about a bill than how many people reacted to a
     post about it. Prefer the ranker where it has spoken. */
  const engagement = vote.source
    ? hotnessOf(
        vote.source.comments_count,
        reactionsTotalOf(vote.source.reactions as Record<string, number>)
      )
    : null;

  return {
    id: vote.id,
    scope: national ? 'national' : 'local',
    kicker,
    headline,
    standfirst: ranking?.rationale ?? vote.description,
    city: vote.municipality_id,
    total,
    participantCount: vote.participant_count,
    daysLeft: daysRemaining(vote.end_date),
    heat: national ? (ranking?.hotness ?? engagement) : engagement,
    href: `${localePrefix(locale)}/votes/${vote.id}`,
    forSide,
    againstSide,
  };
}

export interface Edition {
  /** The one ballot the page opens on - hottest of either sovereign. */
  lead: Ballot | null;
  local: Ballot[];
  national: Ballot[];
}

const byHeat = (a: Ballot, b: Ballot) =>
  (b.heat ?? 0) - (a.heat ?? 0) || b.total - a.total;

/**
 * The edition this variant prints: one lead ballot, then both desks behind it.
 *
 * Municipal AND national. An earlier cut dropped the Knesset scope on the
 * grounds that a citation cannot be a headline - which was a real problem
 * solved the wrong way. `nationalTitle` solves it properly, and the ledger
 * carries 58 live national ballots: a civic platform whose front page cannot
 * show what the Knesset is voting on this week is missing half of what it is
 * for.
 *
 * The two pools are ranked and capped SEPARATELY and only then merged for the
 * lead. Ranking them together would let a busy municipal week bury the
 * national desk entirely, and "government topics appear when they happen to
 * out-trend a pothole" is not an editorial policy.
 *
 * Closed topics are dropped outright: an action-first page whose action has
 * expired is the worst version of this test.
 */
export function pickEdition(
  votes: VoteWithRelations[],
  locale: Locale,
  rankings: Map<string, KnessetRanking>,
  { localSize = 5, nationalSize = 4 } = {}
): Edition {
  const open = votes
    .map((v) => toBallot(v, locale, rankings.get(v.id)))
    .filter((b) => b.daysLeft >= 0 && b.forSide && b.againstSide);

  const local = open.filter((b) => b.scope === 'local').sort(byHeat);
  const national = open.filter((b) => b.scope === 'national').sort(byHeat);

  /* The lead is whichever sovereign has the hotter question this week; the
     one it came from loses it from its own queue so nothing prints twice. */
  const lead = [local[0], national[0]].filter(Boolean).sort(byHeat)[0] ?? null;
  const without = (pool: Ballot[]) => pool.filter((b) => b.id !== lead?.id);

  return {
    lead,
    local: without(local).slice(0, localSize),
    national: without(national).slice(0, nationalSize),
  };
}
