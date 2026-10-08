import 'server-only';
import { cache } from 'react';
import { KNESSET_SCOPE } from '@sync/shared';
import { getDecidedVotesWithOptionsPage } from '@/lib/supabase/db';
import { readAllPages } from '@/lib/supabase/pages';
import { RECORD_READ } from '@/lib/living-consensus/params';
import { activeVotes } from './active-votes';
import { sharedRead } from './shared';
import {
  MANDATE_MIN_BALLOTS,
  mandateFrom,
  mandateTotals,
  type MandateDecision,
  type MandateTotals,
} from '@/server/domain/mandate/mandate';

export interface CivicMandateRead {
  /** Knesset and government items. */
  national: MandateDecision[];
  /** Everything addressed to a local or regional authority. */
  municipal: MandateDecision[];
  totals: MandateTotals;
}

/**
 * Every closed ballot that clears the mandate's floor, to the last page: one
 * reading every reader shares for the record's window (`sharedRead`).
 */
const decidedVotes = sharedRead(
  'mandate-decided',
  { windowSeconds: RECORD_READ.closedSeconds, carries: 'vote' },
  () => readAllPages((from, to) => getDecidedVotesWithOptionsPage(from, to, MANDATE_MIN_BALLOTS))
);

/**
 * The whole civic mandate, memoised for the life of one request.
 *
 * Closed ballots and open ones are read together and told apart by their
 * standing rather than by which query they came from - the mandate page shows
 * both, and the homepage's closing beat shows whichever exist. Null when
 * either read failed: the mandate says it could not be read, never that
 * nothing was decided (docs/SITE_BENTO_LIVE.md §2).
 */
export const civicMandate = cache(async (): Promise<CivicMandateRead | null> => {
  const [decided, ledger] = await Promise.all([
    decidedVotes().catch(() => null),
    activeVotes(),
  ]);
  if (decided === null || ledger.isErr()) return null;
  const active = ledger.value;

  // The two readings are shared on their own windows, so a vote that closed
  // between them can be in both: the decided reading is the later word on it.
  const decidedIds = new Set(decided.map((vote) => vote.id));
  const stillOpen = active.filter((vote) => !decidedIds.has(vote.id));

  const decisions = mandateFrom(
    [...decided, ...stillOpen].map((vote) => ({
      id: vote.id,
      title: vote.title,
      municipality: vote.municipality_id,
      status: vote.status,
      endDate: vote.end_date,
      options: vote.options.map((option) => ({
        id: option.id,
        text: option.text,
        votes: option.votes ?? 0,
      })),
    })),
    KNESSET_SCOPE
  );

  return {
    national: decisions.filter((decision) => decision.scope === 'national'),
    municipal: decisions.filter((decision) => decision.scope === 'municipal'),
    totals: mandateTotals(decisions),
  };
});
