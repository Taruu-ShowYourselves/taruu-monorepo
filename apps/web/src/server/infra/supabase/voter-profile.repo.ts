/**
 * Voter-profile repository - Result-typed access to voter_profiles
 * (docs/LIVE_TALLY.md §4.2): the choices a resident made for the vote
 * breakdowns, held only under their recorded consent.
 *
 * Special-sensitivity information (PPL Amendment 13): nothing here logs a
 * row, and a failure carries its code alone, since a database's own words
 * can quote the row it refused. Writes go through save_voter_profile and
 * withdraw_voter_profile (20261023000003), which serialize each resident's
 * writes and check the revision a save names. Service-role client by
 * design; residents read their own row under RLS.
 */

import { ResultAsync } from 'neverthrow';
import { isCount } from '@sync/civic/living-consensus/guards';
import { supabaseAdmin } from '@/lib/supabase/server';
import type { InsertTables, VoterProfile } from '@/lib/supabase/types';
import { dbError, type AppError } from '@/server/http/errors';

/** A failure's code, never its words. */
const codeOf = (cause: unknown): string | undefined =>
  typeof cause === 'object' && cause !== null && 'code' in cause && typeof cause.code === 'string'
    ? cause.code
    : undefined;

/** The table's failures, sealed: the operation and the code. */
const sealed =
  (op: string) =>
  (cause: unknown): AppError =>
    dbError(op, codeOf(cause) ?? 'unknown');

/** A query's rows, or its failure thrown for `sealed` to keep the code of. */
const settle = <T>({ data, error }: { data: T; error: unknown }): T => {
  if (error) throw error;
  return data;
};

/** What a stored consent says: the choices, and the notice they were given under. */
export type StoredConsent = Pick<VoterProfile, 'answers' | 'consent_version'>;

/** A resident's row as their page reads it. */
export type StoredProfile = Pick<VoterProfile, 'answers' | 'consent_version' | 'consent_at'>;

/** What one save writes: the choices, under a notice version. */
export type ProfileWrite = Pick<InsertTables<'voter_profiles'>, 'answers' | 'consent_version'>;

/** A save that landed: the new revision and the consent's date. */
export interface ProfileSaved {
  readonly revision: number;
  readonly consentAt: string;
}

/**
 * A resident's consent as a ballot reads it: the choices and the notice
 * version, in one read; null without a row. `signal` ends a read its caller
 * no longer waits for.
 */
export function findConsent(
  userId: string,
  signal?: AbortSignal
): ResultAsync<StoredConsent | null, AppError> {
  const select = supabaseAdmin
    .from('voter_profiles')
    .select('answers, consent_version')
    .eq('user_id', userId);
  return ResultAsync.fromPromise(
    (signal ? select.abortSignal(signal) : select).maybeSingle().then(settle),
    sealed('voter_profiles.findConsent')
  );
}

/** A resident's own row, for their page; null without one. */
export function findVoterProfile(userId: string): ResultAsync<StoredProfile | null, AppError> {
  return ResultAsync.fromPromise(
    supabaseAdmin
      .from('voter_profiles')
      .select('answers, consent_version, consent_at')
      .eq('user_id', userId)
      .maybeSingle()
      .then(settle),
    sealed('voter_profiles.findVoterProfile')
  );
}

/** A resident's revision, which every write moves on: 0 before their first. */
export function findRevision(userId: string): ResultAsync<number, AppError> {
  return ResultAsync.fromPromise(
    supabaseAdmin
      .from('voter_profile_revisions')
      .select('revision')
      .eq('user_id', userId)
      .maybeSingle()
      .then(settle)
      .then((row) => row?.revision ?? 0),
    sealed('voter_profile_revisions.findRevision')
  );
}

/**
 * A save at the revision its page read: the answers replaced and the
 * consent dated as it lands. Null when the revision moved on since (a save
 * or a withdrawal): nothing was written.
 */
export function saveVoterProfileAt(
  userId: string,
  revision: number,
  write: ProfileWrite
): ResultAsync<ProfileSaved | null, AppError> {
  return ResultAsync.fromPromise(
    supabaseAdmin
      .rpc('save_voter_profile', {
        p_user_id: userId,
        p_answers: write.answers ?? {},
        p_consent_version: write.consent_version,
        p_revision: revision,
      })
      .maybeSingle()
      .then(settle)
      .then((row) => row && { revision: row.saved_revision, consentAt: row.saved_at }),
    sealed('save_voter_profile')
  );
}

/** A withdrawal: the row erased, whatever its revision. The new revision. */
export function eraseVoterProfile(userId: string): ResultAsync<number, AppError> {
  return ResultAsync.fromPromise(
    supabaseAdmin
      .rpc('withdraw_voter_profile', { p_user_id: userId })
      .then(settle)
      .then((revision) => {
        if (!isCount(revision) || revision === 0) {
          throw new Error('the withdrawal returned no revision');
        }
        return revision;
      }),
    sealed('withdraw_voter_profile')
  );
}

/** The release floor, as the database holds it: no group prints smaller. */
export function readBreakdownFloor(): ResultAsync<number, AppError> {
  return ResultAsync.fromPromise(
    supabaseAdmin
      .rpc('breakdown_release_floor')
      .then(settle)
      .then((floor) => {
        if (!isCount(floor) || floor === 0) throw new Error('the floor is not a count');
        return floor;
      }),
    sealed('breakdown_release_floor')
  );
}
