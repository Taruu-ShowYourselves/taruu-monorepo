/**
 * /explore server data layer.
 *
 * The open votes come from the shared reading (`activeVotes`,
 * docs/SITE_BENTO_LIVE.md §3), assembled here for S3 (now deciding), S4
 * (the authorities' open counts) and S5 (the Knesset strip); when they
 * could not be read there is no edition, and each of them says so. The record beside them (heard and closed
 * counts, the closures, the ledger) comes from the shared reads in
 * `server/read`; the fund total and the registration count degrade to null
 * so the page prints a withheld figure, never a fake zero.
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

/**
 * One row of the municipality directory (S4): what the authority holds on
 * the record. A count is null when its read failed, never a zero.
 */
export interface MuniRow {
  readonly name: string;
  readonly open: number | null;
  readonly heard: number | null;
  readonly closed: number | null;
}

export interface ExploreEdition {
  /** Hottest municipal topics across all desks, hotness-descending. */
  nowDeciding: NowTopic[];
  /** Each authority's open votes. */
  openByTown: ReadonlyMap<string, number>;
  /** Top Knesset agenda topics, hotness-descending. */
  knessetTop: NowTopic[];
}

const byHotness = (a: NowTopic, b: NowTopic) =>
  (b.topic.source?.hotness ?? 0) - (a.topic.source?.hotness ?? 0) ||
  b.topic.participantCount - a.topic.participantCount;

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

  const openByTown = municipal.reduce(
    (counts, { municipality }) => counts.set(municipality, (counts.get(municipality) ?? 0) + 1),
    new Map<string, number>()
  );

  return {
    nowDeciding: municipal.slice(0, 8),
    openByTown,
    knessetTop: knesset.slice(0, 3),
  };
}

/** Every authority's row: its open votes, and the topics heard and votes closed there. */
export function muniRowsOf(
  openByTown: ReadonlyMap<string, number> | null,
  heard: ReadonlyMap<string, number> | null,
  closed: ReadonlyMap<string, number> | null
): MuniRow[] {
  return MUNICIPALITIES.map((name) => ({
    name,
    open: openByTown === null ? null : (openByTown.get(name) ?? 0),
    heard: heard === null ? null : (heard.get(name) ?? 0),
    closed: closed === null ? null : (closed.get(name) ?? 0),
  }));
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
