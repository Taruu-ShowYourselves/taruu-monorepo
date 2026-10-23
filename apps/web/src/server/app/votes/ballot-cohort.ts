/**
 * Use-case: the cohort a ballot carries into its vote's breakdowns
 * (docs/LIVE_TALLY.md §4.3), read at the moment of the ballot by both ballot
 * paths, the participate route and the payment webhook.
 *
 * The consent is the voter profile's row, so the choices and the consent are
 * one read: a withdrawal that commits after it does not reach a ballot already
 * being cast. A consent counts only under an approved notice, and only in the
 * dimensions that notice covers (consent.ts); without one nothing more is
 * read. The verified date of birth is read only where the resident chose to
 * be counted by it. What a ballot carries is `cohortOf`'s rule, the one
 * dimension table.
 *
 * The read is optional, so it never costs the resident their ballot: one
 * that fails, or outlasts its budget, casts the ballot in no breakdown.
 * Neither the cohort nor a failed read's cause is logged; a cause can echo
 * what was read.
 */

import { okAsync, type ResultAsync } from 'neverthrow';
import {
  cohortOf,
  readsDocument,
  type Cohort,
  type CohortSource,
} from '@sync/civic/living-consensus/breakdown';
import {
  BREAKDOWN_NOTICES,
  countedUnder,
  type BreakdownNotice,
} from '@sync/civic/living-consensus/consent';
import { logger } from '@/lib/logger';
import { findVerifiedDateOfBirth } from '@/server/infra/supabase/identity.repo';
import { findConsent } from '@/server/infra/supabase/voter-profile.repo';
import type { AppError } from '@/server/http/errors';

/** A ballot in no breakdown. */
export const NO_COHORT: Cohort = {};

/**
 * How long a ballot waits for its cohort before it is cast in no breakdown,
 * so a stalled read (a lock a migration holds, say) never holds up a ballot.
 * Many times a normal read, two lookups by key, and well inside a request.
 */
export const COHORT_READ_BUDGET_MS = 1_000;

const WITHOUT_CONSENT: CohortSource = { covers: [], answers: null, dateOfBirth: null };

/**
 * What a resident's cohort is read from: the consent, then, only where a
 * counted choice asks for it, the verified date of birth. `signal` ends both
 * reads; `notices` is the registry a consent is counted under.
 */
export function readCohortSource(
  userId: string,
  signal?: AbortSignal,
  notices: readonly BreakdownNotice[] = BREAKDOWN_NOTICES
): ResultAsync<CohortSource, AppError> {
  return findConsent(userId, signal).andThen((consent) => {
    const covers = countedUnder(consent?.consent_version ?? null, notices);
    if (consent === null || covers.length === 0) {
      return okAsync<CohortSource, AppError>(WITHOUT_CONSENT);
    }
    const counted = { covers, answers: consent.answers };
    return readsDocument(counted)
      ? findVerifiedDateOfBirth(userId, signal).map(
          (dateOfBirth): CohortSource => ({ ...counted, dateOfBirth })
        )
      : okAsync<CohortSource, AppError>({ ...counted, dateOfBirth: null });
  });
}

/** What a failed read logs: the read and whether its budget ran out, never its cause. */
const failureOf = (error: AppError, signal: AbortSignal) => ({
  read: error.kind === 'DB' ? error.op : error.kind,
  timedOut: signal.aborted,
});

/**
 * The cohort of a resident's ballot at `at` (epoch ms); no cohort when it
 * cannot be read within `signal`, by default the budget.
 */
export function ballotCohort(
  userId: string,
  at: number,
  signal: AbortSignal = AbortSignal.timeout(COHORT_READ_BUDGET_MS),
  notices: readonly BreakdownNotice[] = BREAKDOWN_NOTICES
): Promise<Cohort> {
  return readCohortSource(userId, signal, notices)
    .map((source) => cohortOf(source, at))
    .mapErr((error) =>
      logger.warn(
        'ballot cohort not read; the ballot is cast in no breakdown',
        failureOf(error, signal)
      )
    )
    .unwrapOr(NO_COHORT);
}
