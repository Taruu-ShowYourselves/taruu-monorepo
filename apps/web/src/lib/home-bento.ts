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
import type { TallyOption } from '@sync/civic/living-consensus/tally';
import { MUNICIPALITY_MIN_COHORT } from './stats';

export const BENTO_VARIANTS = ['triptych', 'notch'] as const;
export type BentoVariant = (typeof BENTO_VARIANTS)[number];

export const isBentoVariant = (value: string): value is BentoVariant =>
  (BENTO_VARIANTS as readonly string[]).includes(value);

/**
 * How many rows each list region prints. The booth's boxes are the opening's
 * vote boxes (docs/LIVE_TALLY.md §5): the open votes with the most pressure.
 */
export const BENTO_LIMITS = { latest: 3, leaders: 5, booth: 3 } as const;

/** The slice of an active vote the bento reads. */
export interface BentoVoteRow {
  readonly id: string;
  readonly title: string;
  readonly municipality_id: string;
  readonly participant_count: number;
  readonly created_at: string;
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
  /** The open ledger; null when it could not be read. */
  readonly votes: readonly BentoVoteRow[] | null;
  readonly stats: readonly BentoStatsRow[];
  readonly registered: number | null;
}

const byNewest = (a: BentoVoteRow, b: BentoVoteRow): number =>
  b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id);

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
  const municipal = votes?.filter((vote) => vote.municipality_id !== KNESSET_SCOPE) ?? null;
  return {
    openVotes: votes?.length ?? null,
    authorities: municipal === null ? null : new Set(municipal.map((v) => v.municipality_id)).size,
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
              place: vote.municipality_id,
              ballots: vote.participant_count,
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

/** An open vote as the booth reads it: its scene (what the house ranking reads) and its ballot. */
export interface BoothRow {
  readonly scene: SceneVote;
  readonly reopenedAt: string | null;
  readonly options: readonly TallyOption[];
}

/** One vote box on the opening. */
export interface BoothVote {
  readonly id: string;
  readonly title: string;
  readonly place: string;
  readonly endDate: string;
  readonly reopenedAt: string | null;
  readonly options: readonly TallyOption[];
}

/**
 * The opening's vote boxes (docs/LIVE_TALLY.md §5): the open votes the house
 * ranking puts first (`rankByPressure`, heat and urgency, never the split),
 * as many as the booth holds. Each keeps its vote id as its identity, so a
 * box never swaps its topic under a reader while it is open.
 */
export function boothOf(rows: readonly BoothRow[], now: number): BoothVote[] {
  const byId = new Map(rows.map((row) => [row.scene.id, row]));
  return rankByPressure(
    rows.map((row) => row.scene),
    now
  )
    .slice(0, BENTO_LIMITS.booth)
    .flatMap(({ vote }) => {
      const row = byId.get(vote.id);
      return row
        ? [
            {
              id: vote.id,
              title: vote.title,
              place: vote.municipality,
              endDate: vote.endDate,
              reopenedAt: row.reopenedAt,
              options: row.options,
            },
          ]
        : [];
    });
}
