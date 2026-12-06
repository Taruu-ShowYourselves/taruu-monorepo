/**
 * The home bento study (docs/HOME_BENTO_STUDY.md): the variant registry and
 * the figures the bento prints, derived purely from the reads the desks
 * already make. Geometry is CSS grid in the components, not computed here.
 *
 *   triptych  three columns around one tall media column
 *   notch     one notched media slab beside a stacked rail
 */

import { KNESSET_SCOPE } from '@sync/shared';
import type { SceneVote } from '@sync/civic/living-consensus/domain';
import { rankByPressure } from '@sync/civic/living-consensus/pressure';
import type { Tally, TallyOption } from '@sync/civic/living-consensus/tally';
import { MUNICIPALITY_MIN_COHORT } from './stats';

export const BENTO_VARIANTS = ['triptych', 'notch'] as const;
export type BentoVariant = (typeof BENTO_VARIANTS)[number];

export const isBentoVariant = (value: string): value is BentoVariant =>
  (BENTO_VARIANTS as readonly string[]).includes(value);

/**
 * How many rows each list region prints. The booth's boxes are the bento
 * study's vote boxes (docs/LIVE_TALLY.md §5): the open votes with the most
 * pressure. The spotlight holds more of the same ranking
 * (docs/HOME_SPOTLIGHT.md §3.3): the vote at the centre and the votes
 * cascading from it, every one of them on the surface's one stream.
 */
export const BENTO_LIMITS = { latest: 3, leaders: 5, booth: 3, spotlight: 9 } as const;

/** The slice of an open vote the bento reads: its row in the open index (`openIndex`). */
export interface BentoVoteRow {
  readonly id: string;
  readonly title: string;
  readonly town: string;
  /** When the topic was raised. */
  readonly raisedAt: string;
  /** The sum of its options' tallies. */
  readonly ballots: number;
}

/** The slice of an authority's civic stats the bento reads. */
export interface BentoStatsRow {
  readonly municipality: string;
  readonly activeParticipants: number;
}

export interface BentoVote {
  readonly id: string;
  readonly title: string;
  readonly place: string;
  readonly ballots: number;
}

export interface BentoLeader {
  readonly place: string;
  /** Distinct voters across the authority's votes (`municipality_civic_stats`). */
  readonly voters: number;
}

/**
 * What the hero prints. A figure the reads cannot vouch for is null, and the
 * card prints the withheld label: an empty read may be a failed one, and a
 * zero printed for a failure is a false claim.
 */
export interface BentoFigures {
  /** Open votes in every scope; 0 is a measurement and prints. */
  readonly openVotes: number | null;
  /** Municipal authorities with at least one open topic; the Knesset is not one. */
  readonly authorities: number | null;
  /** Registered residents, network-wide (`countRegisteredUsers`). */
  readonly registered: number | null;
  /** The newest open votes; null when the ledger could not be read. */
  readonly latest: readonly BentoVote[] | null;
  readonly leaders: readonly BentoLeader[];
}

export interface BentoReads {
  /** Every open vote, as the open index keeps it; null when it could not be read. */
  readonly votes: readonly BentoVoteRow[] | null;
  readonly stats: readonly BentoStatsRow[];
  readonly registered: number | null;
}

const byNewest = (a: BentoVoteRow, b: BentoVoteRow): number =>
  b.raisedAt.localeCompare(a.raisedAt) || a.id.localeCompare(b.id);

const byVoters = (a: BentoLeader, b: BentoLeader): number =>
  b.voters - a.voters || a.place.localeCompare(b.place);

/**
 * The bento's figures. Per-authority counts print only at or over
 * `MUNICIPALITY_MIN_COHORT`, and no total is formed from them: a total over
 * every authority beside the cleared ones would give a withheld cohort away
 * by subtraction, and the per-authority counts are not distinct people
 * across authorities, so they do not sum to a head count either.
 */
export function bentoFiguresOf(reads: BentoReads): BentoFigures {
  const { votes, stats, registered } = reads;
  const municipal = votes?.filter((vote) => vote.town !== KNESSET_SCOPE) ?? null;
  return {
    openVotes: votes?.length ?? null,
    authorities: municipal === null ? null : new Set(municipal.map((v) => v.town)).size,
    registered,
    latest:
      votes === null
        ? null
        : [...votes]
            .sort(byNewest)
            .slice(0, BENTO_LIMITS.latest)
            .map((vote) => ({
              id: vote.id,
              title: vote.title,
              place: vote.town,
              ballots: vote.ballots,
            })),
    leaders: stats
      .filter(
        (row) =>
          row.municipality !== KNESSET_SCOPE && row.activeParticipants >= MUNICIPALITY_MIN_COHORT
      )
      .map((row) => ({ place: row.municipality, voters: row.activeParticipants }))
      .sort(byVoters)
      .slice(0, BENTO_LIMITS.leaders),
  };
}

/** One open vote as the opening prints it: a booth's box, a spotlight's card. */
export interface BoothVote {
  readonly id: string;
  readonly title: string;
  readonly place: string;
  readonly endDate: string;
  /** When its current window opened: the reopening when there was one, else its creation. */
  readonly openedAt: string;
  readonly reopenedAt: string | null;
  readonly options: readonly TallyOption[];
}

/** One printed vote and its answer as it stands. */
export interface BoothBox {
  readonly vote: BoothVote;
  readonly tally: Tally;
}

/**
 * The opening's votes (docs/LIVE_TALLY.md §5, docs/HOME_SPOTLIGHT.md §3.3):
 * the open votes the house ranking puts first (`rankByPressure`, heat and
 * urgency, never the split), chosen against every open vote, as many as
 * the surface holds.
 */
export function boothChoiceOf(
  open: readonly SceneVote[],
  now: number,
  limit: number = BENTO_LIMITS.booth
): string[] {
  return rankByPressure(open, now)
    .slice(0, limit)
    .map(({ vote }) => vote.id);
}

/** The slice of a vote's details a box prints, in the record's own field names (`openDetails`). */
export interface BoothDetail {
  readonly id: string;
  readonly title: string;
  readonly municipality_id: string;
  readonly end_date: string;
  readonly created_at: string;
  readonly reopened_at: string | null;
  readonly options: readonly {
    readonly id: string;
    readonly text: string;
    readonly votes: number | null;
    readonly created_at: string;
  }[];
}

/**
 * One box, from its vote's details. It keeps the vote id as its identity, so
 * a box never swaps its topic under a reader while it is open.
 */
export function boothVoteOf(detail: BoothDetail): BoothVote {
  return {
    id: detail.id,
    title: detail.title,
    place: detail.municipality_id,
    endDate: detail.end_date,
    openedAt: detail.reopened_at ?? detail.created_at,
    reopenedAt: detail.reopened_at,
    options: detail.options.map((option) => ({
      id: option.id,
      label: option.text,
      votes: option.votes ?? 0,
      createdAt: option.created_at,
    })),
  };
}
