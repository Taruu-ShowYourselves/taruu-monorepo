/**
 * /explore server data layer.
 *
 * One page, one votes query: S3 (now deciding), S4 (municipality index) and
 * S5 (Knesset strip) all derive from the single `getActiveVotesWithOptions()`
 * payload assembled here. The only extra queries are the money aggregates
 * (treasury sum + weekly growth) and the national registration count - both
 * degrade to `null` so the page can print an honest empty edition when the
 * DB is unreachable (build-time prerender in CI, issue #39 pattern).
 */

import { KNESSET_SCOPE, MUNICIPALITIES } from '@sync/shared';
import { supabaseAdmin } from '@/lib/supabase/server';
import type { DeskTopic } from '@/components/press/sections/DeskTopicRow';
import {
  toDeskTopic,
  type VoteWithRelations,
} from '@/components/press/sections/deskData';

/** A live topic paired with the desk (municipality) it runs on. */
export interface NowTopic {
  municipality: string;
  topic: DeskTopic;
}

/** One row of the municipality directory (S4). */
export interface MuniRow {
  name: string;
  openVotes: number;
  ballots: number;
}

export interface ExploreEdition {
  /** Hottest municipal topics across all desks, hotness-descending. */
  nowDeciding: NowTopic[];
  /** Full static municipality list with per-muni aggregates. */
  muniRows: MuniRow[];
  /** Top Knesset agenda topics, hotness-descending. */
  knessetTop: NowTopic[];
  /** False when the votes payload came back empty (no data / DB down). */
  hasVotes: boolean;
}

const byHotness = (a: NowTopic, b: NowTopic) =>
  (b.topic.source?.hotness ?? 0) - (a.topic.source?.hotness ?? 0) ||
  b.topic.participantCount - a.topic.participantCount;

const ballotsOf = (topic: DeskTopic) =>
  topic.options.reduce((sum, o) => sum + o.votes, 0);

/** Split + derive every votes-driven surface from the single payload. */
export function buildExploreEdition(votes: VoteWithRelations[]): ExploreEdition {
  const municipal: NowTopic[] = [];
  const knesset: NowTopic[] = [];

  for (const vote of votes) {
    const entry = { municipality: vote.municipality_id, topic: toDeskTopic(vote) };
    if (vote.municipality_id === KNESSET_SCOPE) {
      knesset.push(entry);
    } else {
      municipal.push(entry);
    }
  }

  municipal.sort(byHotness);
  knesset.sort(byHotness);

  const perMuni = new Map<string, { openVotes: number; ballots: number }>();
  for (const { municipality, topic } of municipal) {
    const bucket = perMuni.get(municipality) ?? { openVotes: 0, ballots: 0 };
    bucket.openVotes += 1;
    bucket.ballots += ballotsOf(topic);
    perMuni.set(municipality, bucket);
  }

  const muniRows: MuniRow[] = MUNICIPALITIES.map((name) => ({
    name,
    openVotes: perMuni.get(name)?.openVotes ?? 0,
    ballots: perMuni.get(name)?.ballots ?? 0,
  }));

  return {
    nowDeciding: municipal.slice(0, 8),
    muniRows,
    knessetTop: knesset.slice(0, 3),
    hasVotes: votes.length > 0,
  };
}

export interface MoneyStats {
  /** Total ILS accrued across all municipal treasuries. */
  totalRaisedIls: number;
}

/**
 * The fund's total for the pulse and the money desk. Same figures as
 * `GET /api/stats/network`, trimmed to what /explore prints, fetched
 * server-side inside the page's ISR window. Throws on failure - callers
 * `.catch(() => null)` so a missing figure prints `-`, never a fake 0.
 */
export async function getMoneyStats(): Promise<MoneyStats> {
  const { data, error } = await supabaseAdmin.from('treasury').select('total_collected_ils');
  if (error) throw error;
  const totalAgorot = (data ?? []).reduce(
    (sum: number, t: { total_collected_ils: number | null }) => sum + (t.total_collected_ils || 0),
    0
  );
  return { totalRaisedIls: totalAgorot / 100 };
}
