import 'server-only';
import { cache } from 'react';
import { KNESSET_SCOPE } from '@sync/shared';
import { getDecidedVotesWithOptionsPage } from '@/lib/supabase/db';
import { activeVotes } from './active-votes';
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

/** PostgREST's row cap; a shorter page is the last one. */
const PAGE_SIZE = 1000;

/** Every closed ballot that clears the mandate's floor, page by page. */
async function decidedVotes() {
  const rows: Awaited<ReturnType<typeof getDecidedVotesWithOptionsPage>> = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const page = await getDecidedVotesWithOptionsPage(from, from + PAGE_SIZE - 1, MANDATE_MIN_BALLOTS);
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}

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

  const decisions = mandateFrom(
    [...decided, ...active].map((vote) => ({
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
