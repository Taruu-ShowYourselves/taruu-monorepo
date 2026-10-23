/**
 * Voter-profile repository - Result-typed access to voter_profiles
 * (docs/LIVE_TALLY.md §4.2): the answers a resident declared for the vote
 * breakdowns, held only under their recorded consent.
 *
 * Special-sensitivity information (PPL Amendment 13): nothing here logs a
 * row. Service-role client by design; residents read their own row under RLS.
 */

import { ResultAsync } from 'neverthrow';
import { supabaseAdmin } from '@/lib/supabase/server';
import type { VoterProfile } from '@/lib/supabase/types';
import { dbError, type AppError } from '@/server/http/errors';

/**
 * The answers of a resident who consented, as stored; null without the
 * consent. A row exists only under a recorded consent, so this one read
 * reads the answers and the consent together. `signal` ends a read its
 * caller no longer waits for.
 */
export function findConsentedAnswers(
  userId: string,
  signal?: AbortSignal
): ResultAsync<Pick<VoterProfile, 'answers'> | null, AppError> {
  const select = supabaseAdmin.from('voter_profiles').select('answers').eq('user_id', userId);
  const query = (signal ? select.abortSignal(signal) : select)
    .maybeSingle()
    .then(({ data, error }) => {
      if (error) throw error;
      return data;
    });
  return ResultAsync.fromPromise(query, (cause) =>
    dbError('voter_profiles.findConsentedAnswers', cause)
  );
}
