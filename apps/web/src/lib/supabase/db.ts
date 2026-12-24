/**
 * Supabase Database Operations
 * Server-side only - uses service role key
 */

import { supabaseAdmin } from './server';
import { queryInChunks } from './in-filter';
import { readAllPages } from './pages';
import { KNESSET_SCOPE } from '@sync/shared';
import { CIVIC_CATEGORIES } from '@sync/shared';
import type { CivicCategory, TreasuryTransactionType } from '@sync/shared';
import { LOCAL_AUTHORITY_KINDS } from '@sync/shared/contracts';
import type { LocalAuthorityKind, MunicipalityCivicStats, RecordScope } from '@sync/shared/contracts';
import type {
  Json,
  User,
  SocialProof,
  VerificationRun,
  VerificationSchedule,
  VerificationAttempt,
  Payment,
  Entitlement,
  Vote,
  VoteOption,
  UserVote,
  PushToken,
  WebhookEvent,
  VoteNft,
  MerchOrderRow,
  VoteSource,
  KnessetItem,
  KnessetRanking,
  InsertTables,
  UpdateTables,
} from './types';
import type { PublicCouncilAggregateRow } from '@/server/domain/council/public-profile';
import {
  PUBLIC_VOTE_STATUSES,
  type PublicVoteStatus,
} from '@/server/domain/votes/vote';
import { REVIEW_VOTE_STATUSES } from '@/server/domain/space/review';
import { UniqueViolationError } from './errors';
import { HEARD_TOPIC_COLUMNS, type HeardTopicRow } from '@/lib/living-consensus/heard';
import { CLOSED_STATUSES } from '@/lib/living-consensus/closed';
import { logger } from '@/lib/logger';
import type { Cohort } from '@sync/civic/living-consensus/breakdown';

// ============================================
// USER OPERATIONS
// ============================================

/**
 * Fetch one council through the aggregate-only database boundary. The RPC has
 * a fixed scalar return type and never returns user, assignment, or payment
 * rows even though it counts those protected tables.
 */
export async function getPublicCouncilAggregate(
  identifier: string
): Promise<PublicCouncilAggregateRow | null> {
  const { data, error } = await supabaseAdmin.rpc('public_council_metrics', {
    council_identifier: identifier,
  });

  if (error) {
    throw new Error(`public_council_metrics failed: ${error.message}`);
  }

  return (data?.[0] as PublicCouncilAggregateRow | undefined) ?? null;
}

export async function getUserById(userId: string): Promise<User | null> {
  const { data, error } = await supabaseAdmin
    .from('users')
    .select('*')
    .eq('id', userId)
    .single();

  if (error || !data) return null;
  return data;
}

/** Postgres SQLSTATE for undefined_column - PostgREST passes it through. */
const PG_UNDEFINED_COLUMN = '42703';

/**
 * Outcome of the per-request `session_version` read. Three states on purpose
 * (PR #120 review, finding 1):
 *
 * - `version`: the column exists and the row carries a number - compare it.
 * - `unavailable`: the SCHEMA cannot answer - migration 20260901000001 has
 *   not been applied (undefined column, 42703) or the row predates the field.
 *   The caller decides whether that passes (only inside the bounded
 *   AUTH_LEGACY_UNTIL window) or fails closed.
 * - `missing`: the schema can answer but the row is absent, or the read
 *   failed - "cannot authenticate", exactly the old `null`.
 */
export type SessionVersionRead =
  | { kind: 'version'; version: number }
  | { kind: 'unavailable' }
  | { kind: 'missing' };

/**
 * Primary-key read of just `session_version` - deliberately narrower than
 * `getUserById` because this runs on every authenticated request (Issue #71
 * Model B, canonical §4.4). Distinguishes "the schema does not have the
 * column yet" (`unavailable` - a deploy-before-migration transition state,
 * see SessionVersionRead) from "this user cannot be authenticated"
 * (`missing`); the caller must never treat either as "matches".
 * No caching of any kind - a cache would silently relax the revocation
 * guarantee from "immediate" to "up to cache TTL".
 */
export async function getUserSessionVersion(userId: string): Promise<SessionVersionRead> {
  const { data, error } = await supabaseAdmin
    .from('users')
    .select('session_version')
    .eq('id', userId)
    .single();

  if (error) {
    if (error.code === PG_UNDEFINED_COLUMN) return { kind: 'unavailable' };
    return { kind: 'missing' };
  }
  if (!data) return { kind: 'missing' };

  // Runtime-checked rather than trusting the generated type: in the
  // transition window the deployed schema may lack the column even though
  // the TypeScript row type declares it.
  const version = (data as { session_version?: unknown }).session_version;
  if (typeof version !== 'number' || !Number.isFinite(version)) {
    return { kind: 'unavailable' };
  }
  return { kind: 'version', version };
}

export async function getUserByEmail(email: string): Promise<User | null> {
  const { data, error } = await supabaseAdmin
    .from('users')
    .select('*')
    .eq('email', email)
    .single();

  if (error || !data) return null;
  return data;
}

export async function getUserByGoogleId(googleId: string): Promise<User | null> {
  const { data, error } = await supabaseAdmin
    .from('users')
    .select('*')
    .eq('google_id', googleId)
    .single();

  if (error || !data) return null;
  return data;
}

export async function getUserByDID(did: string): Promise<User | null> {
  const { data, error } = await supabaseAdmin
    .from('users')
    .select('*')
    .eq('did', did)
    .single();

  if (error || !data) return null;
  return data;
}

export async function createUser(userData: InsertTables<'users'>): Promise<User> {
  const { data, error } = await supabaseAdmin
    .from('users')
    .insert(userData)
    .select()
    .single();

  if (error) throw new Error(`Failed to create user: ${error.message}`);
  return data;
}

export async function updateUser(
  userId: string,
  updates: UpdateTables<'users'>
): Promise<User | null> {
  const { data, error } = await supabaseAdmin
    .from('users')
    .update(updates)
    .eq('id', userId)
    .select()
    .single();

  if (error) {
    console.error('Failed to update user:', error);
    return null;
  }
  return data;
}

/**
 * Get users of a municipality for notifications (id, email, first name).
 * Capped to protect the request path - broadcast batches stay bounded.
 */
export async function getUsersByMunicipality(
  municipalityId: string,
  options: { limit?: number } = {}
): Promise<Array<{ id: string; email: string; first_name: string | null }>> {
  const { limit = 500 } = options;
  const { data, error } = await supabaseAdmin
    .from('users')
    .select('id, email, first_name')
    .eq('municipality_id', municipalityId)
    .not('email', 'is', null)
    .limit(limit);

  if (error) {
    console.error('Failed to get municipality users:', error);
    return [];
  }
  return data || [];
}

/**
 * Get a vote's participants with their contact details and chosen option.
 * Used for the post-resolution results email.
 */
export async function getVoteParticipantsWithEmails(
  voteId: string
): Promise<
  Array<{
    user_id: string;
    option_id: string;
    email: string;
    first_name: string | null;
  }>
> {
  const { data, error } = await supabaseAdmin
    .from('user_votes')
    .select('user_id, option_id, users(email, first_name)')
    .eq('vote_id', voteId);

  if (error) {
    console.error('Failed to get vote participants:', error);
    return [];
  }

  return (data || [])
    .map((row) => {
      const user = row.users as unknown as { email: string; first_name: string | null } | null;
      if (!user?.email) return null;
      return {
        user_id: row.user_id,
        option_id: row.option_id,
        email: user.email,
        first_name: user.first_name,
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null);
}

// ============================================
// SOCIAL PROOFS OPERATIONS
// ============================================

export async function getSocialProofsByUserId(userId: string): Promise<SocialProof[]> {
  const { data, error } = await supabaseAdmin
    .from('social_proofs')
    .select('*')
    .eq('user_id', userId);

  if (error) {
    console.error('Failed to get social proofs:', error);
    return [];
  }
  return data || [];
}

export async function getSocialProofByProvider(
  userId: string,
  provider: 'google' | 'facebook' | 'instagram'
): Promise<SocialProof | null> {
  const { data, error } = await supabaseAdmin
    .from('social_proofs')
    .select('*')
    .eq('user_id', userId)
    .eq('provider', provider)
    .single();

  if (error || !data) return null;
  return data;
}

export async function createSocialProof(
  proofData: InsertTables<'social_proofs'>
): Promise<SocialProof> {
  const { data, error } = await supabaseAdmin
    .from('social_proofs')
    .insert(proofData)
    .select()
    .single();

  if (error) throw new Error(`Failed to create social proof: ${error.message}`);
  return data;
}

export async function upsertSocialProof(
  proofData: InsertTables<'social_proofs'>
): Promise<SocialProof> {
  const { data, error } = await supabaseAdmin
    .from('social_proofs')
    .upsert(proofData, { onConflict: 'user_id,provider' })
    .select()
    .single();

  if (error) throw new Error(`Failed to upsert social proof: ${error.message}`);
  return data;
}

export async function deleteSocialProof(
  userId: string,
  provider: 'google' | 'facebook' | 'instagram'
): Promise<void> {
  const { error } = await supabaseAdmin
    .from('social_proofs')
    .delete()
    .eq('user_id', userId)
    .eq('provider', provider);

  if (error) throw new Error(`Failed to delete social proof: ${error.message}`);
}

// ============================================
// VERIFICATION OPERATIONS
// ============================================

export async function getActiveVerificationRun(
  userId: string
): Promise<VerificationRun | null> {
  const { data, error } = await supabaseAdmin
    .from('verification_runs')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'active')
    .single();

  if (error || !data) return null;
  return data;
}

export async function getVerificationRunById(
  runId: string
): Promise<VerificationRun | null> {
  const { data, error } = await supabaseAdmin
    .from('verification_runs')
    .select('*')
    .eq('id', runId)
    .single();

  if (error || !data) return null;
  return data;
}

export async function createVerificationRun(
  runData: InsertTables<'verification_runs'>
): Promise<VerificationRun> {
  const { data, error } = await supabaseAdmin
    .from('verification_runs')
    .insert(runData)
    .select()
    .single();

  if (error) throw new Error(`Failed to create verification run: ${error.message}`);
  return data;
}

export async function updateVerificationRun(
  runId: string,
  updates: UpdateTables<'verification_runs'>
): Promise<VerificationRun | null> {
  const { data, error } = await supabaseAdmin
    .from('verification_runs')
    .update(updates)
    .eq('id', runId)
    .select()
    .single();

  if (error) {
    console.error('Failed to update verification run:', error);
    return null;
  }
  return data;
}

export async function getVerificationSchedule(
  runId: string
): Promise<VerificationSchedule[]> {
  const { data, error } = await supabaseAdmin
    .from('verification_schedule')
    .select('*')
    .eq('run_id', runId)
    .order('window_start', { ascending: true });

  if (error) {
    console.error('Failed to get verification schedule:', error);
    return [];
  }
  return data || [];
}

export async function getNextPendingCheckIn(
  runId: string
): Promise<VerificationSchedule | null> {
  const now = new Date().toISOString();
  const { data, error } = await supabaseAdmin
    .from('verification_schedule')
    .select('*')
    .eq('run_id', runId)
    .eq('completed', false)
    .gte('window_end', now)
    .order('window_start', { ascending: true })
    .limit(1)
    .single();

  if (error || !data) return null;
  return data;
}

export async function createVerificationScheduleItems(
  items: InsertTables<'verification_schedule'>[]
): Promise<VerificationSchedule[]> {
  const { data, error } = await supabaseAdmin
    .from('verification_schedule')
    .insert(items)
    .select();

  if (error) throw new Error(`Failed to create schedule: ${error.message}`);
  return data || [];
}

export async function updateVerificationScheduleItem(
  scheduleId: string,
  updates: UpdateTables<'verification_schedule'>
): Promise<void> {
  const { error } = await supabaseAdmin
    .from('verification_schedule')
    .update(updates)
    .eq('id', scheduleId);

  if (error) throw new Error(`Failed to update schedule item: ${error.message}`);
}

export async function createVerificationAttempt(
  attemptData: InsertTables<'verification_attempts'>
): Promise<VerificationAttempt> {
  const { data, error } = await supabaseAdmin
    .from('verification_attempts')
    .insert(attemptData)
    .select()
    .single();

  if (error) throw new Error(`Failed to create attempt: ${error.message}`);
  return data;
}

export async function getUpcomingReminders(): Promise<
  Array<{
    schedule: VerificationSchedule;
    run: VerificationRun;
    user: User;
  }>
> {
  const now = new Date();
  const soon = new Date(now.getTime() + 30 * 60 * 1000); // 30 minutes from now

  const { data, error } = await supabaseAdmin
    .from('verification_schedule')
    .select(`
      *,
      verification_runs!inner (
        *,
        users!inner (*)
      )
    `)
    .eq('completed', false)
    .eq('reminder_sent', false)
    .lte('window_start', soon.toISOString())
    .gte('window_end', now.toISOString());

  if (error || !data) return [];

  return data.map((item: any) => ({
    schedule: item,
    run: item.verification_runs,
    user: item.verification_runs.users,
  }));
}

// ============================================
// PAYMENT OPERATIONS
// ============================================

/**
 * Verify that a payment is completed and belongs to the user.
 * CRITICAL SECURITY: This function must be called before processing any
 * vote creation or participation to prevent free votes.
 *
 * @param paymentId - The payment ID to verify
 * @param userId - The user ID who should own the payment
 * @param expectedType - Expected payment type ('vote_creation' or 'vote_participation')
 * @returns true if payment is valid and completed, false otherwise
 */
export async function verifyPaymentCompleted(
  paymentId: string,
  userId: string,
  expectedType: 'vote_creation' | 'vote_participation'
): Promise<{ valid: boolean; error?: string }> {
  const { data: payment, error } = await supabaseAdmin
    .from('payments')
    .select('*')
    .eq('id', paymentId)
    .single();

  if (error || !payment) {
    return { valid: false, error: 'Payment not found' };
  }

  if (payment.user_id !== userId) {
    return { valid: false, error: 'Payment does not belong to user' };
  }

  if (payment.status !== 'completed') {
    return { valid: false, error: `Payment not completed (status: ${payment.status})` };
  }

  if (payment.type !== expectedType) {
    return { valid: false, error: `Invalid payment type (expected: ${expectedType}, got: ${payment.type})` };
  }

  return { valid: true };
}

/**
 * Check if a payment has already been used for a vote or vote creation.
 * Prevents payment reuse attacks.
 */
export async function isPaymentAlreadyUsed(
  paymentId: string,
  forType: 'vote_creation' | 'vote_participation'
): Promise<boolean> {
  if (forType === 'vote_participation') {
    // Check if payment ID is already in user_votes
    const { data } = await supabaseAdmin
      .from('user_votes')
      .select('id')
      .eq('payment_id', paymentId)
      .single();
    return !!data;
  } else {
    // Check if there's a vote created with this payment (via entitlements)
    const { data } = await supabaseAdmin
      .from('entitlements')
      .select('id')
      .eq('payment_id', paymentId)
      .eq('type', 'create_vote')
      .single();
    return !!data;
  }
}

export async function getPaymentById(paymentId: string): Promise<Payment | null> {
  const { data, error } = await supabaseAdmin
    .from('payments')
    .select('*')
    .eq('id', paymentId)
    .single();

  if (error || !data) return null;
  return data;
}

export async function getPaymentByProviderId(
  providerId: string
): Promise<Payment | null> {
  const { data, error } = await supabaseAdmin
    .from('payments')
    .select('*')
    .eq('provider_id', providerId)
    .single();

  if (error || !data) return null;
  return data;
}

/**
 * Look up a payment by its idempotency key, WITHIN one user's payments.
 *
 * The owner is a required argument, not an optional narrowing, because
 * `payments.idempotency_key` is UNIQUE across the whole table while the keys
 * themselves are guessable: `POST /api/payments/create` accepts a caller-supplied
 * `idempotencyKey` verbatim, and the key this codebase generates elsewhere is
 * `{userId}:{type}:{voteId}` - every component of which is knowable. An
 * unscoped lookup therefore answered "what is payment <key>?" for any
 * authenticated caller, and the route returns the row's id, status, amount and
 * currency straight back. That is another resident's payment record.
 *
 * Scoping lives here rather than in the callers on purpose. A caller that
 * forgets the check reintroduces the whole hole, and there is no way to tell
 * from the call site that the check is missing; a required parameter cannot be
 * forgotten silently. `.eq('user_id', ownerUserId)` also means the database
 * never returns the other row in the first place - the answer is "no such
 * payment", not "found, then discarded", so nothing can leak through a log line
 * or an error path in between.
 *
 * Returning null for a key that exists under a different owner is deliberate:
 * to a caller who does not own it, the key is indistinguishable from one that
 * was never used, which is what stops this from being an existence oracle.
 * Migration 20260904000009 makes that safe rather than merely quiet - the
 * UNIQUE constraint is now `(user_id, idempotency_key)`, so a key another
 * resident holds does not collide on insert either. Before that swap, a
 * guessable key held by somebody else read as "not found" here and then failed
 * the global UNIQUE, which is how one request could permanently break another
 * resident's charge.
 *
 * A query FAILURE is not absence and is not swallowed. `maybeSingle` already
 * reports "no such row" as `data: null, error: null`, so a non-null error means
 * the query itself did not run - and returning null for that would tell the
 * caller "this key is free" during an outage, sending it on to an insert whose
 * failure arrives later and less legibly.
 */
export async function getPaymentByIdempotencyKey(
  key: string,
  ownerUserId: string
): Promise<Payment | null> {
  const { data, error } = await supabaseAdmin
    .from('payments')
    .select('*')
    .eq('idempotency_key', key)
    .eq('user_id', ownerUserId)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to look up payment by idempotency key: ${error.message}`);
  }
  return data;
}

export async function createPayment(
  paymentData: InsertTables<'payments'>
): Promise<Payment> {
  const { data, error } = await supabaseAdmin
    .from('payments')
    .insert(paymentData)
    .select()
    .single();

  if (error) throw new Error(`Failed to create payment: ${error.message}`);
  return data;
}

/**
 * Atomically claim a payment as completed: `pending → completed` guarded in the
 * same statement. Returns the row to the single caller that won the race, or
 * null if it was already completed / lost (idempotent). All downstream
 * fulfilment (treasury, tokens, entitlement) MUST gate on a non-null return so
 * Green Invoice's webhook retries can't double-process.
 */
export async function markPaymentCompleted(
  paymentId: string,
  providerId?: string
): Promise<Payment | null> {
  const updates: UpdateTables<'payments'> = { status: 'completed' };
  if (providerId) updates.provider_id = providerId;

  const { data, error } = await supabaseAdmin
    .from('payments')
    .update(updates)
    .eq('id', paymentId)
    .eq('status', 'pending')
    .select()
    .maybeSingle();

  if (error) {
    console.error('Failed to mark payment completed:', error);
    return null;
  }
  return data;
}

export async function updatePaymentStatus(
  paymentId: string,
  status: 'pending' | 'completed' | 'failed' | 'refunded',
  providerId?: string
): Promise<Payment | null> {
  const updates: UpdateTables<'payments'> = { status };
  if (providerId) updates.provider_id = providerId;

  const { data, error } = await supabaseAdmin
    .from('payments')
    .update(updates)
    .eq('id', paymentId)
    .select()
    .single();

  if (error) {
    console.error('Failed to update payment:', error);
    return null;
  }
  return data;
}

/**
 * The user's most recent completed payment that hasn't already had a refund
 * requested. Used when the refund form doesn't specify a payment id.
 */
export async function getLatestRefundablePayment(
  userId: string
): Promise<Payment | null> {
  const { data, error } = await supabaseAdmin
    .from('payments')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'completed')
    .order('created_at', { ascending: false })
    .limit(10);

  if (error || !data) return null;
  const row = data.find(
    (p) => (p.metadata as { refund?: { status?: string } } | null)?.refund?.status !== 'requested'
  );
  return row ?? null;
}

/** Outcome of recording a refund request - drives the route's HTTP mapping. */
export type RefundRequestResult =
  | 'ok'
  | 'not_found' // missing, or not owned by this user
  | 'not_refundable' // not a completed payment
  | 'already_requested'
  | 'error';

/**
 * Record a user's refund request on the payment's metadata. Ownership +
 * `completed` status are enforced here so the route can't request a refund on
 * someone else's or an unsettled payment. Refunds are issued manually in Green
 * Invoice (per policy) - this only captures the intake, it does not move money.
 */
export async function requestPaymentRefund(
  paymentId: string,
  userId: string,
  reason: string
): Promise<RefundRequestResult> {
  const { data: row, error: selErr } = await supabaseAdmin
    .from('payments')
    .select('id, user_id, status, metadata')
    .eq('id', paymentId)
    .maybeSingle();

  if (selErr) {
    console.error('Refund request: payment lookup failed:', selErr);
    return 'error';
  }
  if (!row || row.user_id !== userId) return 'not_found';
  if (row.status !== 'completed') return 'not_refundable';

  const metadata = (row.metadata as Record<string, unknown>) || {};
  const existing = metadata.refund as { status?: string } | undefined;
  if (existing?.status === 'requested') return 'already_requested';

  const { error: updErr } = await supabaseAdmin
    .from('payments')
    .update({
      metadata: {
        ...metadata,
        refund: { reason, status: 'requested', requestedAt: new Date().toISOString() },
      },
      updated_at: new Date().toISOString(),
    })
    .eq('id', paymentId);

  if (updErr) {
    console.error('Refund request: metadata update failed:', updErr);
    return 'error';
  }
  return 'ok';
}

// ============================================
// ENTITLEMENT OPERATIONS
// ============================================

export async function createEntitlement(
  entitlementData: InsertTables<'entitlements'>
): Promise<Entitlement> {
  const { data, error } = await supabaseAdmin
    .from('entitlements')
    .insert(entitlementData)
    .select()
    .single();

  if (error) throw new Error(`Failed to create entitlement: ${error.message}`);
  return data;
}

export async function getUserEntitlements(userId: string): Promise<Entitlement[]> {
  const { data, error } = await supabaseAdmin
    .from('entitlements')
    .select('*')
    .eq('user_id', userId);

  if (error) {
    console.error('Failed to get entitlements:', error);
    return [];
  }
  return data || [];
}

export async function hasVoteEntitlement(
  userId: string,
  voteId: string
): Promise<boolean> {
  const { data } = await supabaseAdmin
    .from('entitlements')
    .select('id')
    .eq('user_id', userId)
    .eq('vote_id', voteId)
    .eq('type', 'vote')
    .single();

  return !!data;
}

// ============================================
// VOTE OPERATIONS
// ============================================

/**
 * Fetch a vote by id for a PUBLIC surface. A vote in a review state
 * (draft / in_review / changes_requested / rejected) returns null, exactly as
 * an unknown id does, so a proposal's uuid is not a probe for its existence.
 */
export async function getVoteById(voteId: string): Promise<Vote | null> {
  const { data, error } = await supabaseAdmin
    .from('votes')
    .select('*')
    .eq('id', voteId)
    .in('status', PUBLIC_VOTE_STATUSES)
    .single();

  if (error || !data) return null;
  return data;
}

/**
 * INTERNAL: fetch a vote by id with no visibility filter at all.
 *
 * This bypasses the PUBLIC_VOTE_STATUSES allow-list and will return proposals
 * that are still under review. It may only be called from a server-side
 * use-case that has already authorized the caller - a space reviewer holding
 * the relevant capability, a cron/resolution job, or the vote's own submitter.
 * Never call it from a route that serves an unauthenticated reader.
 */
export async function getVoteByIdUnfiltered(voteId: string): Promise<Vote | null> {
  const { data, error } = await supabaseAdmin
    .from('votes')
    .select('*')
    .eq('id', voteId)
    .single();

  if (error || !data) return null;
  return data;
}

export async function getVoteWithOptions(
  voteId: string
): Promise<(Vote & { options: VoteOption[] }) | null> {
  const { data, error } = await supabaseAdmin
    .from('votes')
    .select(`
      *,
      vote_options (*)
    `)
    .eq('id', voteId)
    // Public read behind GET /api/votes/[id]: a draft's uuid must return the
    // existing "not found" null, never the row.
    .in('status', PUBLIC_VOTE_STATUSES)
    .single();

  if (error || !data) return null;
  const voteOptions = (data.vote_options || []) as unknown as VoteOption[];
  return { ...data, options: voteOptions };
}

/** An option as a breakdown prints it: its id, words, count and when it was written. */
export type BreakdownOption = Pick<VoteOption, 'id' | 'text' | 'votes' | 'created_at'>;

/**
 * The vote a breakdown prints for (docs/LIVE_TALLY.md §4.4): a public vote
 * moderation has not hidden, with its options; null for any other id. A
 * failed read throws, so it is never taken for a vote with nothing to print.
 */
export async function getBreakdownVote(
  voteId: string
): Promise<{ options: BreakdownOption[] } | null> {
  const { data, error } = await supabaseAdmin
    .from('votes')
    .select('id, vote_options (id, text, votes, created_at)')
    .eq('id', voteId)
    .in('status', PUBLIC_VOTE_STATUSES)
    .is('hidden_at', null)
    .maybeSingle();

  if (error) throw new Error(`Failed to read the vote of a breakdown: ${error.message}`);
  if (!data) return null;
  return { options: (data.vote_options ?? []) as unknown as BreakdownOption[] };
}

/**
 * A vote's released breakdown counters as `vote_breakdown_reading` returns
 * them, unchecked; null for a vote the function does not know. Released
 * counts only: the function never returns a pending one.
 */
export async function getVoteBreakdownReading(voteId: string): Promise<Json | null> {
  const { data, error } = await supabaseAdmin.rpc('vote_breakdown_reading', {
    p_vote_id: voteId,
  });

  if (error) throw new Error(`Failed to read a vote's breakdown: ${error.message}`);
  return data ?? null;
}

export async function getActiveVotes(
  municipalityId?: string
): Promise<Vote[]> {
  let query = supabaseAdmin
    .from('votes')
    .select('*')
    .eq('status', 'active')
    .order('created_at', { ascending: false });

  if (municipalityId) {
    query = query.eq('municipality_id', municipalityId);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Failed to get active votes:', error);
    return [];
  }
  return data || [];
}

/**
 * One page of public votes, newest first: one municipality or the whole
 * country, one status or every status a resident may see (the allow-list),
 * moderated votes excluded. Pages by the contract's `limit` and `offset`
 * (GetVotesQuerySchema) and carries the exact total. Throws on a failed
 * read, so a broken listing is never read as "no votes".
 */
export async function getVotesPage(filter: {
  municipality?: string;
  /** One status, or a set of them (the closed record's); none means the public allow-list. */
  status?: PublicVoteStatus | readonly PublicVoteStatus[];
  /** The municipal or the national record (the split getLatestClosedVotes applies); none, both. */
  scope?: RecordScope;
  /**
   * Newest first by creation, the listing's stable order, or by closure, the
   * record's.
   */
  order?: 'created' | 'closed';
  offset: number;
  limit: number;
}): Promise<{ rows: (Vote & { options: VoteOption[] })[]; total: number }> {
  let query = supabaseAdmin
    .from('votes')
    .select('*, vote_options (*)', { count: 'exact' })
    .is('hidden_at', null);

  if (filter.municipality) {
    query = query.eq('municipality_id', filter.municipality);
  }
  if (filter.scope) {
    query =
      filter.scope === 'national'
        ? query.eq('municipality_id', KNESSET_SCOPE)
        : query.neq('municipality_id', KNESSET_SCOPE);
  }
  // No explicit status means "everything a resident may see", not
  // "everything" - without the allow-list the listing would surface
  // review-state proposals the moment one can be written.
  const statuses = typeof filter.status === 'string' ? [filter.status] : filter.status;
  query =
    statuses === undefined
      ? query.in('status', PUBLIC_VOTE_STATUSES)
      : statuses.length === 1
        ? query.eq('status', statuses[0])
        : query.in('status', statuses);

  const ordered =
    filter.order === 'closed'
      ? query.order('end_date', { ascending: false })
      : query.order('created_at', { ascending: false });
  const { data, error, count } = await ordered
    .order('id', { ascending: false })
    .range(filter.offset, filter.offset + filter.limit - 1);

  if (error) throw error;
  const rows = (data ?? []).map((row: any) => {
    const { vote_options, ...vote } = row;
    return { ...vote, options: vote_options ?? [] };
  });
  return { rows, total: count ?? 0 };
}

/**
 * One page of closed public votes that drew at least `minBallots`
 * participants, newest closure first, with their options and source.
 * Moderated votes stay out. The ballot floor is applied in SQL so a reader
 * that only counts answered ballots (the mandate) never pages through the
 * unanswered record. Throws on a failed read, so a broken read is never
 * an empty mandate.
 */
/**
 * The latest closed votes of one scope, newest closure first, with their
 * options' counts: the towns' (every scope but the Knesset) or the Knesset's.
 * Throws on failure; the read turns it into a Result.
 */
export async function getLatestClosedVotes(filter: {
  scope: RecordScope;
  limit: number;
}): Promise<(Vote & { options: VoteOption[] })[]> {
  const base = supabaseAdmin
    .from('votes')
    .select('*, vote_options (*)')
    .in('status', CLOSED_STATUSES)
    .is('hidden_at', null);
  const scoped =
    filter.scope === 'national'
      ? base.eq('municipality_id', KNESSET_SCOPE)
      : base.neq('municipality_id', KNESSET_SCOPE);
  const { data, error } = await scoped
    .order('end_date', { ascending: false })
    .order('id', { ascending: false })
    .limit(filter.limit);
  if (error) throw error;
  return (data || []).map((row: any) => {
    const { vote_options, ...vote } = row;
    return { ...vote, options: vote_options || [] };
  });
}

/**
 * A scope's closed votes, the most discussed first: ordered by the comments
 * the source discussion drew (`vote_sources`, one per vote), so only votes
 * that came from a public discussion are read. Never a moderated (hidden)
 * one. Throws on failure.
 */
export async function getMostDiscussedClosedVotes(filter: {
  scope: RecordScope;
  limit: number;
}): Promise<(Vote & { options: VoteOption[]; comments: number })[]> {
  const base = supabaseAdmin
    .from('votes')
    .select('*, vote_options (*), vote_sources!inner (comments_count)')
    .in('status', CLOSED_STATUSES)
    .is('hidden_at', null);
  const scoped =
    filter.scope === 'national'
      ? base.eq('municipality_id', KNESSET_SCOPE)
      : base.neq('municipality_id', KNESSET_SCOPE);
  const { data, error } = await scoped
    .order('vote_sources(comments_count)', { ascending: false })
    .order('id', { ascending: false })
    .limit(filter.limit);
  if (error) throw error;
  return (data || []).map((row: any) => {
    const { vote_options, vote_sources, ...vote } = row;
    return { ...vote, options: vote_options || [], comments: vote_sources?.comments_count ?? 0 };
  });
}

export async function getDecidedVotesWithOptionsPage(
  from: number,
  to: number,
  minBallots: number
): Promise<(Vote & { options: VoteOption[]; source: VoteSource | null })[]> {
  const { data, error } = await supabaseAdmin
    .from('votes')
    .select(`
      *,
      vote_options (*),
      vote_sources (*)
    `)
    .in('status', ['ended', 'resolving', 'resolved'])
    .is('hidden_at', null)
    .gte('participant_count', minBallots)
    .order('end_date', { ascending: false })
    .order('id', { ascending: false })
    .range(from, to);

  if (error) throw error;

  return (data || []).map((row: any) => {
    const { vote_options, vote_sources, ...vote } = row;
    return {
      ...vote,
      options: vote_options || [],
      source: (Array.isArray(vote_sources) ? vote_sources[0] : vote_sources) ?? null,
    };
  });
}

/**
 * One open, public topic with its options and source - the record a desk tile
 * is built from - or null when the id is not an open, public topic. Throws on
 * a failed read so the caller can tell "not open" from "not reachable".
 */
export async function getActiveVoteWithRelations(
  voteId: string
): Promise<(Vote & { options: VoteOption[]; source: VoteSource | null }) | null> {
  const { data, error } = await supabaseAdmin
    .from('votes')
    .select(`
      *,
      vote_options (*),
      vote_sources (*)
    `)
    .eq('id', voteId)
    .eq('status', 'active')
    .is('hidden_at', null)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  const { vote_options, vote_sources, ...vote } = data as any;
  return {
    ...vote,
    options: vote_options || [],
    source: (Array.isArray(vote_sources) ? vote_sources[0] : vote_sources) ?? null,
  };
}

/** The columns the civic scene reads - nothing a ballot could leak through. */
export interface CivicSceneRow {
  id: string;
  title: string;
  municipality_id: string;
  category: CivicCategory | null;
  participant_count: number;
  end_date: string;
  vote_sources:
    | { comments_count: number; reactions: Record<string, number> | null }
    | { comments_count: number; reactions: Record<string, number> | null }[]
    | null;
}

/**
 * One page of the public municipal ledger, for the civic scene.
 *
 * Public visibility is decided here, once: open ballots only, never a
 * moderated (hidden) one, never the national Knesset desk. Ordered by id so
 * `range()` pages are disjoint and complete. Throws on failure - an empty page
 * means the ledger has no more rows, never that the read went wrong.
 */
export async function getCivicSceneRowsPage(
  from: number,
  to: number,
  municipality?: string
): Promise<CivicSceneRow[]> {
  let query = supabaseAdmin
    .from('votes')
    .select(
      'id, title, municipality_id, category, participant_count, end_date, vote_sources (comments_count, reactions)'
    )
    .eq('status', 'active')
    .is('hidden_at', null)
    .neq('municipality_id', KNESSET_SCOPE);
  if (municipality) query = query.eq('municipality_id', municipality);
  const { data, error } = await query.order('id', { ascending: true }).range(from, to);

  if (error) throw new Error(`civic scene read failed: ${error.message}`);
  return (data ?? []) as unknown as CivicSceneRow[];
}

/** The columns the civic votes section reads: the scene row, the summary, the options - never a tally. */
export interface CivicBallotRow extends Omit<CivicSceneRow, 'vote_sources'> {
  description: string | null;
  opened_at: string | null;
  vote_options: { id: string; text: string; created_at: string }[] | null;
  vote_sources: CivicBallotSource | CivicBallotSource[] | null;
}

export interface CivicBallotSource {
  comments_count: number;
  reactions: Record<string, number> | null;
  post_count: number | null;
  source_url: string | null;
  fetched_at: string;
}

/**
 * One page of one scope's open ballots - a municipality's, or the Knesset's for
 * the national desk.
 *
 * The same public visibility as `getCivicSceneRowsPage` - open, unmoderated -
 * and a deadline still ahead of `nowIso`. Options carry id, text
 * and creation time only. Ordered by id so pages are disjoint and complete;
 * throws on failure.
 */
export async function getCivicBallotRowsPage(
  from: number,
  to: number,
  scope: string,
  nowIso: string
): Promise<CivicBallotRow[]> {
  const { data, error } = await supabaseAdmin
    .from('votes')
    .select(
      'id, title, description, municipality_id, category, participant_count, opened_at, end_date, vote_options (id, text, created_at), vote_sources (comments_count, reactions, post_count, source_url, fetched_at)'
    )
    .eq('status', 'active')
    .is('hidden_at', null)
    .eq('municipality_id', scope)
    .gt('end_date', nowIso)
    .order('id', { ascending: true })
    .range(from, to);

  if (error) throw new Error(`civic ballots read failed: ${error.message}`);
  return (data ?? []) as unknown as CivicBallotRow[];
}

/** The columns the closed-ballot record reads: final counts are public once a ballot closes. */
export interface ClosedBallotRow {
  id: string;
  title: string;
  municipality_id: string;
  category: CivicCategory | null;
  participant_count: number;
  opened_at: string | null;
  end_date: string;
  vote_options: { id: string; text: string; votes: number; created_at: string }[] | null;
}

/**
 * The discovery fleet's town ids, resolved to the names the site uses. The
 * fleet keys its topics by its own id (`il-500…`); `discovery.sources` rows
 * of type `municipality` carry that id beside the town's name, which is
 * `municipalities.name_he`. Read from data, never hardcoded. Throws on a
 * failed read.
 */
export async function getDiscoveryTownNames(): Promise<Map<string, string>> {
  const { data, error } = await supabaseAdmin
    .schema('discovery')
    .from('sources')
    .select('municipality_slug, name')
    .eq('type', 'municipality');
  if (error) throw error;
  return new Map(
    (data ?? [])
      .filter((row) => row.municipality_slug && row.name)
      .map((row) => [row.municipality_slug as string, (row.name as string).trim()])
  );
}

/**
 * The ledger's head counts (docs/SITE_BENTO_LIVE.md §3): each a count with
 * no rows read. Each throws on a failed read, so a failure never counts as
 * zero.
 */
/** Which heard topics a read takes: since a moment, in one town (by fleet id), about one category. */
export interface HeardTopicFilter {
  readonly sinceIso?: string;
  readonly slug?: string;
  readonly category?: CivicCategory;
}

/** The categories a topic is filed under by name: every one in the taxonomy but other. */
const NAMED_CATEGORIES = CIVIC_CATEGORIES.filter((category) => category !== 'other');

/**
 * One category's topics. A topic the classifier left without a category, or filed under one the
 * taxonomy does not know, counts as other, as the listening ledger counts it (`tallyHeard`), so
 * "other" takes every topic outside the named categories, and its count and examples agree.
 */
const byHeardCategory = <
  Q extends { eq: (column: 'category', value: string) => Q; or: (filters: string) => Q },
>(
  query: Q,
  category: CivicCategory
): Q =>
  category === 'other'
    ? query.or(`category.is.null,category.not.in.(${NAMED_CATEGORIES.join(',')})`)
    : query.eq('category', category);

export async function countHeardTopics(filter: HeardTopicFilter = {}): Promise<number> {
  let query = supabaseAdmin
    .schema('discovery')
    .from('topics')
    .select('id', { count: 'exact', head: true });
  if (filter.sinceIso) query = query.gte('created_at', filter.sinceIso);
  if (filter.slug) query = query.eq('municipality_slug', filter.slug);
  if (filter.category) query = byHeardCategory(query, filter.category);
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}

export async function countPublicVotes(statuses: readonly PublicVoteStatus[]): Promise<number> {
  const { count, error } = await supabaseAdmin
    .from('votes')
    .select('id', { count: 'exact', head: true })
    .in('status', [...statuses])
    .is('hidden_at', null);
  if (error) throw error;
  return count ?? 0;
}

export async function countKnessetItems(): Promise<number> {
  const { count, error } = await supabaseAdmin
    .from('knesset_items')
    .select('id', { count: 'exact', head: true });
  if (error) throw error;
  return count ?? 0;
}

/** Public groups the fleet watches: enabled group sources. */
export async function countWatchedSources(): Promise<number> {
  const { count, error } = await supabaseAdmin
    .schema('discovery')
    .from('sources')
    .select('id', { count: 'exact', head: true })
    .eq('type', 'facebook_group')
    .eq('enabled', true);
  if (error) throw error;
  return count ?? 0;
}

/** One page of the fleet town ids of topics heard since a moment. Throws. */
export async function getHeardTownSlugsPage(
  from: number,
  to: number,
  sinceIso?: string
): Promise<string[]> {
  let query = supabaseAdmin.schema('discovery').from('topics').select('municipality_slug');
  if (sinceIso) query = query.gte('created_at', sinceIso);
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, to);
  if (error) throw error;
  return (data ?? []).map((row) => row.municipality_slug);
}

/** Where a newest-first walk of the heard topics stands: the last topic it took, by sort key. */
export interface HeardCursor {
  readonly created_at: string;
  readonly id: string;
}

/** One topic as the heard ledger counts it: its town id, when it was heard, its category. */
export interface HeardLedgerRecord extends HeardCursor {
  readonly municipality_slug: string;
  readonly category: string | null;
}

/** A value inside a PostgREST logic tree, quoted: a timestamp carries its reserved `.` and `:`. */
const treeValue = (value: string): string => `"${value.replace(/["\\]/g, '\\$&')}"`;

/**
 * One page of the heard ledger, newest first on the total order (created_at, id): the `size`
 * topics after `after`, or the newest with none. A keyset page, not an offset: a topic heard
 * while a walk runs sorts before its first cursor, so no later page shifts, and no topic is
 * read twice or skipped. Throws.
 */
export async function getHeardLedgerPage(
  after: HeardCursor | null,
  size: number
): Promise<HeardLedgerRecord[]> {
  let query = supabaseAdmin
    .schema('discovery')
    .from('topics')
    .select('id, municipality_slug, created_at, category');
  if (after) {
    // (created_at, id) < (after.created_at, after.id), as a PostgREST logic tree.
    const at = treeValue(after.created_at);
    query = query.or(`created_at.lt.${at},and(created_at.eq.${at},id.lt.${treeValue(after.id)})`);
  }
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(size);
  if (error) throw error;
  return data ?? [];
}

/**
 * One page of the towns of public votes in some statuses, optionally only
 * those that closed since a moment. Throws.
 */
export async function getVoteTownsPage(
  from: number,
  to: number,
  filter: { statuses: readonly PublicVoteStatus[]; closedSinceIso?: string }
): Promise<string[]> {
  let query = supabaseAdmin
    .from('votes')
    .select('municipality_id')
    .in('status', [...filter.statuses])
    .is('hidden_at', null);
  if (filter.closedSinceIso) query = query.gte('end_date', filter.closedSinceIso);
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, to);
  if (error) throw error;
  return (data ?? []).map((row) => row.municipality_id);
}

/**
 * One page of heard topics, newest first: the columns a heard topic may
 * print (`HEARD_TOPIC_COLUMNS`), never the quoted posts or their links.
 * Optionally one town's (by fleet id) and only since a moment. Throws on a
 * failed read.
 */
export async function getHeardTopicRowsPage(
  from: number,
  to: number,
  filter: HeardTopicFilter = {}
): Promise<HeardTopicRow[]> {
  let query = supabaseAdmin.schema('discovery').from('topics').select(HEARD_TOPIC_COLUMNS);
  if (filter.sinceIso) query = query.gte('created_at', filter.sinceIso);
  if (filter.slug) query = query.eq('municipality_slug', filter.slug);
  if (filter.category) query = byHeardCategory(query, filter.category);
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .range(from, to);
  if (error) throw error;
  return data ?? [];
}

/**
 * One page of one scope's closed ballots - a town or the Knesset - closed
 * between `sinceIso` and `nowIso`, most recent first. A ballot is closed when
 * it ended, or when its deadline passed before the status sweep ran. Never a
 * moderated (hidden) one. Throws on failure.
 */
export async function getClosedBallotRowsPage(
  from: number,
  to: number,
  scope: string,
  sinceIso: string,
  nowIso: string
): Promise<ClosedBallotRow[]> {
  const { data, error } = await supabaseAdmin
    .from('votes')
    .select(
      'id, title, municipality_id, category, participant_count, opened_at, end_date, vote_options (id, text, votes, created_at)'
    )
    .in('status', ['active', 'ended'])
    .is('hidden_at', null)
    .eq('municipality_id', scope)
    .gte('end_date', sinceIso)
    .lte('end_date', nowIso)
    .order('end_date', { ascending: false })
    .order('id', { ascending: true })
    .range(from, to);

  if (error) throw new Error(`closed ballots read failed: ${error.message}`);
  return (data ?? []) as unknown as ClosedBallotRow[];
}

export async function getActiveVotesWithOptions(
  municipalityId?: string
): Promise<(Vote & { options: VoteOption[]; source: VoteSource | null })[]> {
  // Source engagement rides along as an embedded to-one relation rather than
  // a follow-up `.in('vote_id', ids)` query, which could only be issued once
  // the vote ids were known and so cost a second serial round-trip on every
  // render. A vote with no source row embeds as null, which is the same
  // "no metrics, never an empty desk" degradation the separate query gave.
  //
  // Paged to the end: the open ledger outgrows PostgREST's row cap (the
  // reopened topics alone are thousands), and a single request would stop at
  // the cap without saying so, printing the cap as the count of open votes.
  // The id breaks ties so pages never overlap or skip; a vote that moves
  // between two page reads is kept once.
  const rows = await readAllPages(async (from, to) => {
    let query = supabaseAdmin
      .from('votes')
      .select(`
        *,
        vote_options (*),
        vote_sources (*)
      `)
      .eq('status', 'active')
      // A vote moderation hid is off every public surface, open ones included.
      .is('hidden_at', null)
      .order('created_at', { ascending: false })
      .order('id', { ascending: true });

    if (municipalityId) {
      query = query.eq('municipality_id', municipalityId);
    }

    const { data, error } = await query.range(from, to);

    if (error) {
      console.error('Failed to get active votes with options:', error);
      throw error;
    }
    return data ?? [];
  });
  const seen = new Set<string>();
  const data = rows.filter((row: { id: string }) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });

  return data.map((row: any) => {
    // Destructured out of the spread on purpose: keeping them would ship the
    // option rows twice - once under the raw relation name and again under
    // `options` - through the RSC payload of every surface that renders a desk.
    const { vote_options, vote_sources, ...vote } = row;
    return {
      ...vote,
      options: vote_options || [],
      // Defensive: PostgREST embeds this as an object today (unique vote_id),
      // but an array here would silently become a truthy non-VoteSource.
      source: (Array.isArray(vote_sources) ? vote_sources[0] : vote_sources) ?? null,
    };
  });
}

/** A to-one relation as PostgREST may embed it: an object, an array of one, or nothing. */
type Embedded<T> = T | T[] | null;

/**
 * One row of the open index (docs/SITE_BENTO_LIVE.md §3, the open record):
 * only what a count, a per-town aggregate or a ranking reads.
 */
export type OpenIndexDbRow = Pick<
  Vote,
  'id' | 'title' | 'municipality_id' | 'category' | 'participant_count' | 'end_date' | 'created_at'
> & {
  vote_options: Pick<VoteOption, 'votes'>[] | null;
  vote_sources: Embedded<Pick<VoteSource, 'comments_count' | 'reactions'>>;
  knesset_rankings: Embedded<Pick<KnessetRanking, 'hotness'>>;
};

/**
 * One page of the open index: every open, unhidden vote in both scopes.
 * Ordered by id so `range()` pages are disjoint and complete. Throws on
 * failure: an empty page means the index has no more rows, never that the
 * read went wrong.
 */
export async function getOpenIndexPage(from: number, to: number): Promise<OpenIndexDbRow[]> {
  const { data, error } = await supabaseAdmin
    .from('votes')
    .select(
      'id, title, municipality_id, category, participant_count, end_date, created_at, vote_options (votes), vote_sources (comments_count, reactions), knesset_rankings (hotness)'
    )
    .eq('status', 'active')
    .is('hidden_at', null)
    .order('id', { ascending: true })
    .range(from, to);

  if (error) throw new Error(`open index read failed: ${error.message}`);
  return (data ?? []) as unknown as OpenIndexDbRow[];
}

/** The open details: what a surface prints of a vote, beyond the index. */
export type OpenDetailDbRow = Pick<
  Vote,
  | 'id'
  | 'title'
  | 'description'
  | 'municipality_id'
  | 'category'
  | 'participant_count'
  | 'end_date'
  | 'created_at'
  | 'reopened_at'
> & {
  vote_options: Pick<VoteOption, 'id' | 'text' | 'votes' | 'created_at'>[] | null;
  vote_sources: Embedded<
    Pick<VoteSource, 'post_count' | 'comments_count' | 'reactions' | 'source_url' | 'fetched_at'>
  >;
};

/**
 * The details of the given votes, if they are still open and unhidden: a vote
 * closed or hidden since its id was chosen is not returned. Chunked to the
 * REST line budget. Throws on failure.
 */
export async function getOpenDetailsByIds(ids: readonly string[]): Promise<OpenDetailDbRow[]> {
  const { data, error } = await queryInChunks(ids, 'id', (chunk) =>
    supabaseAdmin
      .from('votes')
      .select(
        'id, title, description, municipality_id, category, participant_count, end_date, created_at, reopened_at, vote_options (id, text, votes, created_at), vote_sources (post_count, comments_count, reactions, source_url, fetched_at)'
      )
      .in('id', chunk)
      .eq('status', 'active')
      .is('hidden_at', null)
  );

  if (error) throw new Error(`open details read failed: ${error.message}`);
  return data as unknown as OpenDetailDbRow[];
}

/**
 * Find a live-or-under-review vote by municipality + exact title (ingest dedup).
 *
 * The review states are part of the window on purpose: this is the only thing
 * stopping POST /api/ingest/topics from creating a second copy of a topic that
 * is already sitting in the review queue, unpublished and therefore invisible
 * to a `pending`/`active`-only lookup.
 *
 * Throws rather than degrading to null, unlike most readers in this file. Here
 * `null` is not "no answer" but "no such vote", and the only caller acts on it
 * by inserting one. A database that answered with an error has not said the
 * topic is absent, and treating it as if it had is how a single unapplied
 * migration turned every ingest run into a fresh copy of the whole batch: the
 * status window named enum labels the deployed database did not have yet, every
 * lookup came back 22P02, and 184 duplicate votes accumulated behind it.
 */
export async function findVoteByMunicipalityAndTitle(
  municipalityId: string,
  title: string
): Promise<Vote | null> {
  const { data, error } = await supabaseAdmin
    .from('votes')
    .select('*')
    .eq('municipality_id', municipalityId)
    .eq('title', title)
    .in('status', ['pending', 'active', ...REVIEW_VOTE_STATUSES])
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('Failed to find vote by title:', error);
    throw new Error(`vote lookup failed for "${title}": ${error.message}`);
  }
  return data;
}

/** Upsert the consolidated FB engagement for a vote (unique per vote_id). */
export async function upsertVoteSource(
  source: InsertTables<'vote_sources'>
): Promise<VoteSource | null> {
  const { data, error } = await supabaseAdmin
    .from('vote_sources')
    .upsert(
      { ...source, updated_at: new Date().toISOString() },
      { onConflict: 'vote_id' }
    )
    .select()
    .single();

  if (error) {
    console.error('Failed to upsert vote source:', error);
    return null;
  }
  return data;
}

/** Find a Knesset day-order item by its upstream OData ItemID (sync dedup). */
export async function getKnessetItemByItemId(
  itemId: number
): Promise<KnessetItem | null> {
  const { data, error } = await supabaseAdmin
    .from('knesset_items')
    .select('*')
    .eq('item_id', itemId)
    .maybeSingle();

  if (error) {
    console.error('Failed to find knesset item:', error);
    return null;
  }
  return data;
}

/** Upsert a Knesset day-order item (unique per upstream item_id). */
export async function upsertKnessetItem(
  item: InsertTables<'knesset_items'>
): Promise<KnessetItem | null> {
  const { data, error } = await supabaseAdmin
    .from('knesset_items')
    .upsert(
      { ...item, updated_at: new Date().toISOString() },
      { onConflict: 'item_id' }
    )
    .select()
    .single();

  if (error) {
    console.error('Failed to upsert knesset item:', error);
    return null;
  }
  return data;
}

/**
 * Day-order metadata for a set of votes. Fetched separately (mirroring
 * vote_sources) so a missing/errored knesset_items table degrades to
 * "no agenda metadata", never to an empty desk.
 */
export async function getKnessetItemsByVoteIds(
  voteIds: string[]
): Promise<KnessetItem[]> {
  if (voteIds.length === 0) return [];

  const { data, error } = await queryInChunks(voteIds, 'vote_id', (chunk) =>
    supabaseAdmin.from('knesset_items').select('*').in('vote_id', chunk)
  );

  if (error) {
    console.error('Failed to get knesset items (continuing without):', error);
    return [];
  }
  return data || [];
}

/**
 * Editorial hotness for a set of votes (agents/knesset-ranker output).
 * Degrades to an empty map on any failure - ranking is never load-bearing.
 */
export async function getKnessetRankingsByVoteIds(
  voteIds: string[]
): Promise<Map<string, KnessetRanking>> {
  const byVote = new Map<string, KnessetRanking>();
  if (voteIds.length === 0) return byVote;

  const { data, error } = await queryInChunks(voteIds, 'vote_id', (chunk) =>
    supabaseAdmin.from('knesset_rankings').select('*').in('vote_id', chunk)
  );

  if (error) {
    console.error('Failed to get knesset rankings (continuing without):', error);
    return byVote;
  }
  for (const row of (data || []) as KnessetRanking[]) {
    byVote.set(row.vote_id, row);
  }
  return byVote;
}

/**
 * Vote ids of the hottest ranked, still-active Knesset votes. The client
 * can't know which votes are hot before it has the rankings, so "give me
 * the top N" has to be answered server-side - picking N votes by
 * created_at and ranking those was how a routine item became the front
 * page. Degrades to [] on failure - ranking is never load-bearing.
 */
export async function getTopRankedKnessetVoteIds(
  limit: number
): Promise<string[]> {
  const { data, error } = await supabaseAdmin
    .from('knesset_rankings')
    .select('vote_id, votes!inner(status)')
    .eq('votes.status', 'active')
    .order('hotness', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('Failed to get top knesset rankings (continuing without):', error);
    return [];
  }
  return (data || []).map((row) => row.vote_id as string);
}

/**
 * Generated card-art plates for a set of votes (desk agents' art job).
 * Maps voteId → public image URL; rows without a stored plate are omitted.
 * Degrades to an empty map on any failure - art is never load-bearing.
 */
export async function getCardArtByVoteIds(
  voteIds: string[]
): Promise<Map<string, string>> {
  const byVote = new Map<string, string>();
  if (voteIds.length === 0) return byVote;

  const { data, error } = await queryInChunks(voteIds, 'vote_id', (chunk) =>
    supabaseAdmin
      .from('vote_card_art')
      .select('vote_id, image_url')
      .in('vote_id', chunk)
      .not('image_url', 'is', null)
  );

  if (error) {
    console.error('Failed to get vote card art (continuing without):', error);
    return byVote;
  }
  for (const row of data || []) {
    if (row.image_url) byVote.set(row.vote_id, row.image_url);
  }
  return byVote;
}

export async function createVote(
  voteData: InsertTables<'votes'>
): Promise<Vote> {
  const { data, error } = await supabaseAdmin
    .from('votes')
    .insert(voteData)
    .select()
    .single();

  if (error?.code === '23505') {
    // `ux_votes_live_topic`: this municipality already has an open ballot under
    // this exact title. Typed so the ingest path can answer it by re-reading
    // the winner instead of failing the run.
    throw new UniqueViolationError(
      error.details ?? undefined,
      `Vote already exists for ${voteData.municipality_id}: ${voteData.title}`
    );
  }
  if (error) throw new Error(`Failed to create vote: ${error.message}`);
  return data;
}

/**
 * Record the pipeline's category on a vote that does not have one yet.
 *
 * The `is null` guard is the whole contract: a retry or a later ingest run
 * can complete a vote the first attempt left unclassified, but never
 * reclassifies one - the category a resident has already seen a topic under
 * does not change behind them. Returns whether a row was written.
 */
export async function fillVoteCategory(
  voteId: string,
  category: CivicCategory
): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('votes')
    .update({ category })
    .eq('id', voteId)
    .is('category', null)
    .select('id');

  if (error) throw new Error(`Failed to set vote category: ${error.message}`);
  return (data ?? []).length > 0;
}

export async function createVoteOptions(
  options: InsertTables<'vote_options'>[]
): Promise<VoteOption[]> {
  const { data, error } = await supabaseAdmin
    .from('vote_options')
    .insert(options)
    .select();

  if (error) throw new Error(`Failed to create vote options: ${error.message}`);
  return data || [];
}

/**
 * Add whichever of `texts` this pending discovery vote is still missing.
 *
 * Idempotent, and safe to call on every ingest path: the database holds the
 * vote row while it compares, so two runs repairing the same vote cannot both
 * write the ballot. Returns how many options it inserted - 0 both when nothing
 * was missing and when the vote is not one this caller may assemble.
 */
export async function ensureIngestVoteOptions(
  voteId: string,
  ingestCreatorId: string,
  minCreatedAt: string,
  texts: string[]
): Promise<number> {
  const { data, error } = await supabaseAdmin.rpc('ensure_ingest_vote_options', {
    p_vote_id: voteId,
    p_ingest_creator_id: ingestCreatorId,
    p_min_created_at: minCreatedAt,
    p_texts: texts,
  });

  if (error) {
    throw new Error(`Failed to ensure ingest vote options: ${error.message}`);
  }
  return data ?? 0;
}

/**
 * Publish one fully assembled discovery vote. The database owns every
 * eligibility predicate, so a partial route failure can never ACTIVATE a
 * half-assembled ballot. It does not make `pending` private - the
 * municipality-scoped read already serves that status.
 *
 * Returns the row's status AFTER the call, or `null` when the vote is not one
 * this caller may publish. A boolean could not distinguish a fresh activation
 * from a vote that had already advanced to `ended`, so the route reported
 * `active` for rows the database knew were finished.
 */
export async function activateIngestVote(
  voteId: string,
  ingestCreatorId: string,
  minCreatedAt: string
): Promise<string | null> {
  const { data, error } = await supabaseAdmin.rpc('activate_ingest_vote', {
    p_vote_id: voteId,
    p_ingest_creator_id: ingestCreatorId,
    p_min_created_at: minCreatedAt,
  });

  if (error) {
    throw new Error(`Failed to activate ingest vote: ${error.message}`);
  }
  return data ?? null;
}

/** Why `cast_vote` refused a ballot. Mirrors the SQLSTATEs the function raises. */
export type CastVoteRejection =
  | 'VOTE_NOT_FOUND'
  | 'VOTE_ENDED'
  | 'VOTE_NOT_OPEN'
  | 'OPTION_NOT_IN_VOTE';

/** Thrown for a rejection the caller is expected to turn into a 4xx, not a 500. */
export class CastVoteRejected extends Error {
  constructor(readonly reason: CastVoteRejection, message: string) {
    super(message);
    this.name = 'CastVoteRejected';
  }
}

const CAST_VOTE_REJECTIONS: Readonly<Record<string, CastVoteRejection>> = {
  TV001: 'VOTE_NOT_FOUND',
  TV002: 'VOTE_ENDED',
  TV003: 'OPTION_NOT_IN_VOTE',
  TV004: 'VOTE_NOT_OPEN',
};

/**
 * `cast_vote` refuses a malformed cohort (TV005) before it touches the ballot.
 * It is a fault in the breakdown, never the voter's, so it is no rejection.
 */
const COHORT_REFUSED = 'TV005';

/** What `cast_vote` recorded. `cast` is a fresh ballot; `already_voted` is a replay. */
export interface CastVoteResult {
  readonly outcome: 'cast' | 'already_voted';
  readonly ballotId: string;
  readonly optionId: string;
  readonly optionVotes: number;
  readonly participantCount: number;
  readonly createdAt: string;
}

/**
 * Record a ballot through the one transactional path.
 *
 * `cast_vote` validates that the vote is open and that the option belongs to
 * it, inserts the ballot idempotently, and moves `vote_options.votes` and
 * `votes.participant_count` in the same transaction. There is deliberately no
 * fallback: the previous read-modify-write fallback here could only ever
 * produce the lost update it was meant to work around, and a tally that is
 * quietly wrong is worse than a request that fails and is retried.
 *
 * A replay returns `already_voted` with the ballot already cast, so callers do
 * not need to key anything off a prior existence check.
 *
 * A new ballot also counts its cohort into the vote's breakdowns
 * (docs/LIVE_TALLY.md §4.3). A cohort the function refuses is cast again
 * without it, so a fault in the breakdown never costs a resident their ballot.
 */
export async function castVote(args: {
  userId: string;
  voteId: string;
  optionId: string;
  paymentId?: string | null;
  /**
   * The voter's cohort at the moment of the ballot (`ballotCohort`). Required,
   * so no ballot path leaves it out by omission; `{}` is a ballot in no
   * breakdown.
   */
  cohort: Cohort;
}): Promise<CastVoteResult> {
  // A ballot in no breakdown names no cohort at all, so the call is the one
  // the function took before it had a cohort and a ballot never depends on
  // the breakdown's migration having been applied.
  const cast = (cohort: Cohort | null) =>
    supabaseAdmin
      .rpc('cast_vote', {
        p_user_id: args.userId,
        p_vote_id: args.voteId,
        p_option_id: args.optionId,
        p_payment_id: args.paymentId ?? null,
        ...(cohort && { p_cohort: cohort }),
      })
      .single();

  const sent = Object.keys(args.cohort).length > 0 ? args.cohort : null;
  const first = await cast(sent);
  const refused = sent !== null && first.error?.code === COHORT_REFUSED;
  // Logged without the cohort: which vote, never whose values.
  if (refused) {
    logger.warn('cast_vote refused the cohort; the ballot is cast in no breakdown', {
      voteId: args.voteId,
    });
  }
  const { data, error } = refused ? await cast(null) : first;

  // The message is safe to carry on: cast_vote's own messages name the vote
  // and the option, and a refused row's values would sit in the details,
  // which nothing here reads.
  if (error) {
    const rejection = CAST_VOTE_REJECTIONS[error.code ?? ''];
    if (rejection) throw new CastVoteRejected(rejection, error.message);
    throw new Error(`Failed to cast vote: ${error.message}`);
  }
  if (!data) throw new Error('Failed to cast vote: cast_vote returned no row');

  const row = data as {
    out_outcome: string;
    out_ballot_id: string;
    out_option_id: string;
    out_option_votes: number;
    out_participant_count: number;
    out_created_at: string;
  };

  // Not a fallback to 'already_voted': an outcome this code does not recognise
  // is a contract mismatch, and reporting it as a duplicate would turn it into
  // a successful-looking response that recorded nothing.
  if (row.out_outcome !== 'cast' && row.out_outcome !== 'already_voted') {
    throw new Error(`Failed to cast vote: unrecognised outcome ${JSON.stringify(row.out_outcome)}`);
  }

  return {
    outcome: row.out_outcome,
    ballotId: row.out_ballot_id,
    optionId: row.out_option_id,
    optionVotes: row.out_option_votes,
    participantCount: row.out_participant_count,
    createdAt: row.out_created_at,
  };
}

export async function getUserVote(
  userId: string,
  voteId: string
): Promise<UserVote | null> {
  const { data, error } = await supabaseAdmin
    .from('user_votes')
    .select('*')
    .eq('user_id', userId)
    .eq('vote_id', voteId)
    .single();

  if (error || !data) return null;
  return data;
}

export async function hasUserParticipated(
  userId: string,
  voteId: string
): Promise<boolean> {
  const vote = await getUserVote(userId, voteId);
  return !!vote;
}

export async function getUserVotes(userId: string): Promise<UserVote[]> {
  const { data, error } = await supabaseAdmin
    .from('user_votes')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Failed to get user votes:', error);
    return [];
  }
  return data || [];
}

export async function getUserVotesWithDetails(
  userId: string
): Promise<Array<UserVote & { vote: Vote; option: VoteOption | null }>> {
  const { data, error } = await supabaseAdmin
    .from('user_votes')
    .select(`
      *,
      votes (*),
      vote_options (*)
    `)
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Failed to get user votes with details:', error);
    return [];
  }

  return (data || []).map((item: any) => ({
    ...item,
    vote: item.votes,
    option: item.vote_options,
  }));
}

export async function getUserPayments(userId: string): Promise<Payment[]> {
  const { data, error } = await supabaseAdmin
    .from('payments')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Failed to get user payments:', error);
    return [];
  }
  return data || [];
}

// ============================================
// PUSH TOKEN OPERATIONS
// ============================================

export async function upsertPushToken(
  tokenData: InsertTables<'push_tokens'>
): Promise<PushToken> {
  const { data, error } = await supabaseAdmin
    .from('push_tokens')
    .upsert(tokenData, { onConflict: 'user_id,token' })
    .select()
    .single();

  if (error) throw new Error(`Failed to upsert push token: ${error.message}`);
  return data;
}

export async function getPushTokensByUserId(userId: string): Promise<PushToken[]> {
  const { data, error } = await supabaseAdmin
    .from('push_tokens')
    .select('*')
    .eq('user_id', userId)
    .eq('is_active', true);

  if (error) {
    console.error('Failed to get push tokens:', error);
    return [];
  }
  return data || [];
}

export async function getActiveUserPushTokens(userId: string): Promise<string[]> {
  const tokens = await getPushTokensByUserId(userId);
  return tokens.map((t) => t.token);
}

export async function deletePushToken(
  userId: string,
  token: string
): Promise<void> {
  const { error } = await supabaseAdmin
    .from('push_tokens')
    .delete()
    .eq('user_id', userId)
    .eq('token', token);

  if (error) throw new Error(`Failed to delete push token: ${error.message}`);
}

export async function deactivatePushToken(
  userId: string,
  token: string
): Promise<void> {
  const { error } = await supabaseAdmin
    .from('push_tokens')
    .update({ is_active: false })
    .eq('user_id', userId)
    .eq('token', token);

  if (error) throw new Error(`Failed to deactivate push token: ${error.message}`);
}

export async function updatePushTokenLastUsed(
  tokens: string[]
): Promise<void> {
  if (tokens.length === 0) return;

  const { error } = await supabaseAdmin
    .from('push_tokens')
    .update({ last_used: new Date().toISOString() })
    .in('token', tokens);

  if (error) {
    console.error('Failed to update push token last_used:', error);
  }
}

// ============================================
// WEBHOOK EVENT OPERATIONS (Replay Attack Prevention)
// ============================================

/**
 * Check if a webhook event has already been processed.
 * Returns the existing event if found, null otherwise.
 *
 * Why this matters:
 * - Prevents replay attacks where an attacker captures a valid webhook
 *   and sends it multiple times to trigger duplicate processing
 * - HMAC signatures prove authenticity but not uniqueness
 */
export async function getWebhookEventByEventId(
  eventId: string
): Promise<WebhookEvent | null> {
  const { data, error } = await supabaseAdmin
    .from('webhook_events')
    .select('*')
    .eq('event_id', eventId)
    .single();

  if (error || !data) return null;
  return data;
}

/**
 * Record a new webhook event before processing.
 * This creates a pending record that blocks duplicate processing.
 */
export async function createWebhookEvent(
  eventData: InsertTables<'webhook_events'>
): Promise<WebhookEvent> {
  const { data, error } = await supabaseAdmin
    .from('webhook_events')
    .insert(eventData)
    .select()
    .single();

  if (error) throw new Error(`Failed to create webhook event: ${error.message}`);
  return data;
}

/**
 * Update webhook event status after processing.
 */
export async function updateWebhookEventStatus(
  eventId: string,
  status: 'processed' | 'failed' | 'skipped',
  errorMessage?: string
): Promise<void> {
  const updates: UpdateTables<'webhook_events'> = {
    status,
    processed_at: status === 'processed' ? new Date().toISOString() : null,
    error_message: errorMessage || null,
  };

  const { error } = await supabaseAdmin
    .from('webhook_events')
    .update(updates)
    .eq('event_id', eventId);

  if (error) {
    console.error('Failed to update webhook event:', error);
  }
}

/**
 * Check if a webhook is stale (older than max age).
 *
 * @param timestamp - Webhook timestamp in seconds (Unix epoch)
 * @param maxAgeSeconds - Maximum allowed age in seconds (default 5 minutes)
 * @returns true if webhook is too old and should be rejected
 */
export function isWebhookStale(
  timestamp: number,
  maxAgeSeconds: number = 5 * 60
): boolean {
  const now = Math.floor(Date.now() / 1000);
  const age = Math.abs(now - timestamp);
  return age > maxAgeSeconds;
}

// ============================================
// USER STATISTICS OPERATIONS
// ============================================

/**
 * Count every registered user on the platform.
 *
 * Aggregate only - no row is ever returned, so this exposes nothing about any
 * individual. Uses a HEAD request so Postgres returns the count without
 * streaming rows.
 */
export async function countRegisteredUsers(): Promise<number> {
  const { count, error } = await supabaseAdmin
    .from('users')
    .select('*', { count: 'exact', head: true });

  if (error) {
    console.error('Failed to count registered users:', error);
    throw error;
  }
  return count || 0;
}

/**
 * Count registered users in a single municipality.
 *
 * Callers publishing this figure MUST apply a small-cohort floor: in a town
 * with one or two registrations the count is quasi-identifying, because a
 * reader who knows the town can infer who it is.
 */
export async function countRegisteredUsersByMunicipality(
  municipalityId: string
): Promise<number> {
  const { count, error } = await supabaseAdmin
    .from('users')
    .select('*', { count: 'exact', head: true })
    .eq('municipality_id', municipalityId);

  if (error) {
    console.error('Failed to count registered users by municipality:', error);
    throw error;
  }
  return count || 0;
}

/**
 * Count the number of votes a user has participated in.
 */
export async function countUserVoteParticipations(userId: string): Promise<number> {
  const { count, error } = await supabaseAdmin
    .from('user_votes')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId);

  if (error) {
    console.error('Failed to count user vote participations:', error);
    return 0;
  }
  return count || 0;
}

/**
 * Count the number of votes created by a user.
 *
 * Creator-scoped, so this is not a cross-user leak - but it feeds a "votes
 * created" statistic, and an unsubmitted draft or a rejected submission is not
 * an achievement. Those two are excluded from the count only; the listing below
 * stays unfiltered so the submitter can still see and act on them.
 */
export async function countVotesCreatedByUser(userId: string): Promise<number> {
  const { count, error } = await supabaseAdmin
    .from('votes')
    .select('*', { count: 'exact', head: true })
    .eq('creator_id', userId)
    .not('status', 'in', '("draft","rejected")');

  if (error) {
    console.error('Failed to count votes created by user:', error);
    return 0;
  }
  return count || 0;
}

/**
 * Get votes created by a user.
 *
 * Deliberately NOT filtered by PUBLIC_VOTE_STATUSES: this is creator-scoped, and
 * a submitter must be able to see their own draft and returned-for-changes
 * proposals. Any caller that renders this to somebody other than the creator is
 * the bug, not this query.
 */
export async function getVotesCreatedByUser(userId: string): Promise<Vote[]> {
  const { data, error } = await supabaseAdmin
    .from('votes')
    .select('*')
    .eq('creator_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Failed to get votes created by user:', error);
    return [];
  }
  return data || [];
}

/**
 * Get user voting statistics summary.
 * Returns counts for votes participated in and votes created.
 */
export async function getUserVoteStats(userId: string): Promise<{
  votesParticipated: number;
  votesCreated: number;
}> {
  const [votesParticipated, votesCreated] = await Promise.all([
    countUserVoteParticipations(userId),
    countVotesCreatedByUser(userId),
  ]);

  return {
    votesParticipated,
    votesCreated,
  };
}

// === Treasury Functions ===

/**
 * Get treasury by municipality ID
 */
export async function getTreasuryByMunicipality(municipalityId: string) {
  const { data, error } = await supabaseAdmin
    .from('treasury')
    .select('*')
    .eq('municipality_id', municipalityId)
    .single();

  if (error && error.code !== 'PGRST116') {
    console.error('Failed to get treasury:', error);
    throw error;
  }
  return data;
}

/**
 * Get treasury transactions with pagination.
 *
 * NOTE: this returns the municipality-wide ledger, including rows initiated by
 * OTHER users and rows with no owner at all. Callers exposing this over HTTP
 * must strip per-user identifiers. To read a single user's own contributions,
 * use `getUserTreasuryTransactions` instead - do not filter this result set in
 * the client.
 */
export async function getTreasuryTransactions(
  treasuryId: string,
  options: { limit?: number; offset?: number; type?: TreasuryTransactionType } = {}
) {
  const { limit = 50, offset = 0, type } = options;

  let query = supabaseAdmin
    .from('treasury_transactions')
    .select('*')
    .eq('treasury_id', treasuryId)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (type) {
    query = query.eq('type', type);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Failed to get treasury transactions:', error);
    throw error;
  }
  return data || [];
}

/**
 * Get the treasury transactions a specific user initiated.
 *
 * Ownership is enforced in the query (`user_id = :userId`), so rows belonging
 * to other users - and rows with a NULL `user_id`, which belong to nobody -
 * can never be returned. This is the only supported way to build a user's
 * personal contribution ledger.
 */
export async function getUserTreasuryTransactions(
  userId: string,
  options: { limit?: number; offset?: number; type?: TreasuryTransactionType } = {}
) {
  const { limit = 50, offset = 0, type } = options;

  let query = supabaseAdmin
    .from('treasury_transactions')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (type) {
    query = query.eq('type', type);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Failed to get user treasury transactions:', error);
    throw error;
  }
  return data || [];
}

/**
 * Create or get treasury for a municipality (calls the SQL function)
 */
export async function getOrCreateTreasury(municipalityId: string): Promise<string> {
  const { data, error } = await supabaseAdmin.rpc('get_or_create_treasury', {
    p_municipality_id: municipalityId,
  });

  if (error) {
    console.error('Failed to get or create treasury:', error);
    throw error;
  }
  return data;
}

/**
 * Accrue an ILS deposit into a municipality treasury ledger.
 * Wraps the record_treasury_deposit SQL function (atomic balance update + audit row).
 * For vote participation, pass voteId so the amount feeds that vote's bag at resolution.
 */
export async function recordTreasuryDeposit(params: {
  municipalityId: string;
  /** Amount in agorot (minor units) - treasury columns store agorot throughout */
  amountAgorot: number;
  paymentId: string;
  userId: string;
  voteId?: string | null;
  description?: string;
}): Promise<string> {
  const { data, error } = await supabaseAdmin.rpc('record_treasury_deposit', {
    p_municipality_id: params.municipalityId,
    p_amount_ils: params.amountAgorot,
    p_payment_id: params.paymentId,
    p_user_id: params.userId,
    p_vote_id: params.voteId ?? null,
    p_description: params.description ?? 'Vote payment deposit',
  });

  if (error) {
    console.error('Failed to record treasury deposit:', error);
    throw error;
  }
  return data;
}

/**
 * Sum confirmed ILS deposits (agorot) accrued for a single vote.
 * This is the pool that gets seeded into the vote's Bags.fm bag at resolution.
 */
export async function getAccruedIlsForVote(voteId: string): Promise<number> {
  const { data, error } = await supabaseAdmin
    .from('treasury_transactions')
    .select('amount_ils')
    .eq('vote_id', voteId)
    .eq('type', 'deposit')
    .eq('status', 'confirmed');

  if (error) {
    console.error('Failed to sum accrued ILS for vote:', error);
    throw error;
  }
  return (data || []).reduce((sum, row) => sum + (row.amount_ils || 0), 0);
}

/**
 * Record a treasury transaction (allocation, token_purchase, fee_claim, etc.).
 * Used by the bag-seeding flow to log the fiat→SOL conversion and liquidity add.
 */
export async function recordTreasuryTransaction(params: {
  treasuryId: string;
  type: TreasuryTransactionType;
  voteId?: string | null;
  amountIls?: number | null;
  amountSol?: number | null;
  description: string;
  bagsTxHash?: string | null;
  status?: 'pending' | 'confirmed' | 'failed';
  metadata?: Record<string, unknown> | null;
}): Promise<string> {
  const { data, error } = await supabaseAdmin
    .from('treasury_transactions')
    .insert({
      treasury_id: params.treasuryId,
      type: params.type,
      vote_id: params.voteId ?? null,
      amount_ils: params.amountIls ?? null,
      amount_sol: params.amountSol != null ? String(params.amountSol) : null,
      description: params.description,
      bags_tx_hash: params.bagsTxHash ?? null,
      status: params.status ?? 'confirmed',
      metadata: params.metadata ?? null,
    })
    .select('id')
    .single();

  if (error) {
    console.error('Failed to record treasury transaction:', error);
    throw error;
  }
  return data.id;
}

// === Issue Coin Functions ===

/**
 * Get Issue Coin by vote ID
 */
export async function getIssueCoinByVoteId(voteId: string) {
  const { data, error } = await supabaseAdmin
    .from('issue_coins')
    .select('*')
    .eq('vote_id', voteId)
    .single();

  if (error && error.code !== 'PGRST116') {
    console.error('Failed to get issue coin:', error);
    throw error;
  }
  return data;
}

/**
 * Get Issue Coin by token mint address
 */
export async function getIssueCoinByMint(tokenMint: string) {
  const { data, error } = await supabaseAdmin
    .from('issue_coins')
    .select('*')
    .eq('token_mint', tokenMint)
    .single();

  if (error && error.code !== 'PGRST116') {
    console.error('Failed to get issue coin by mint:', error);
    throw error;
  }
  return data;
}

/**
 * Create an Issue Coin for a vote
 */
export async function createIssueCoin(data: {
  voteId: string;
  tokenMint: string;
  tokenName: string;
  tokenSymbol: string;
  tokenDecimals?: number;
  totalSupply?: string;
  launchTxHash?: string;
}) {
  const { data: issueCoin, error } = await supabaseAdmin
    .from('issue_coins')
    .insert({
      vote_id: data.voteId,
      token_mint: data.tokenMint,
      token_name: data.tokenName,
      token_symbol: data.tokenSymbol,
      token_decimals: data.tokenDecimals || 9,
      total_supply: data.totalSupply,
      launch_tx_hash: data.launchTxHash,
    })
    .select()
    .single();

  if (error) {
    console.error('Failed to create issue coin:', error);
    throw error;
  }
  return issueCoin;
}

/**
 * Update Issue Coin
 */
export async function updateIssueCoin(
  issueCoinId: string,
  updates: {
    tradingEnabled?: boolean;
    isFrozen?: boolean;
    feeShareConfigured?: boolean;
    totalPurchased?: string;
    totalValueIls?: number;
  }
) {
  const updateData: Record<string, unknown> = {};
  if (updates.tradingEnabled !== undefined) updateData.trading_enabled = updates.tradingEnabled;
  if (updates.isFrozen !== undefined) {
    updateData.is_frozen = updates.isFrozen;
    if (updates.isFrozen) updateData.frozen_at = new Date().toISOString();
  }
  if (updates.feeShareConfigured !== undefined) updateData.fee_share_configured = updates.feeShareConfigured;
  if (updates.totalPurchased !== undefined) updateData.total_purchased = updates.totalPurchased;
  if (updates.totalValueIls !== undefined) updateData.total_value_ils = updates.totalValueIls;

  const { data, error } = await supabaseAdmin
    .from('issue_coins')
    .update(updateData)
    .eq('id', issueCoinId)
    .select()
    .single();

  if (error) {
    console.error('Failed to update issue coin:', error);
    throw error;
  }
  return data;
}

/**
 * Get Issue Coin holders
 */
export async function getIssueCoinHolders(
  issueCoinId: string,
  options: { limit?: number; offset?: number; residentsOnly?: boolean } = {}
) {
  const { limit = 100, offset = 0, residentsOnly = false } = options;

  let query = supabaseAdmin
    .from('issue_coin_holdings')
    .select('*, users(first_name, last_name, avatar_url)')
    .eq('issue_coin_id', issueCoinId)
    .order('token_amount', { ascending: false })
    .range(offset, offset + limit - 1);

  if (residentsOnly) {
    query = query.eq('is_local_resident', true);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Failed to get issue coin holders:', error);
    throw error;
  }
  return data || [];
}

/**
 * Record a purchase against a holder's single holding for one Issue Coin.
 *
 * This used to SELECT the holding and then UPDATE or INSERT it. Two overlapping
 * purchases by the same holder both read "no holding" and both inserted, which
 * split their tokens and invested ILS across two rows -- and the next purchase's
 * `.single()` lookup then errors on the two matches, so one race permanently
 * broke buying for that holder.
 *
 * `claim_issue_coin_holding` does the whole thing in one INSERT ... ON CONFLICT
 * DO UPDATE against `uq_issue_coin_holding_user` / `uq_issue_coin_holding_wallet`,
 * so the accumulate-or-create decision is made under the lock that enforces the
 * constraint. It lives in the database because inferring a PARTIAL unique index
 * as an ON CONFLICT arbiter requires restating its WHERE clause, which PostgREST
 * cannot express.
 *
 * Exactly one of userId / walletAddress must be given.
 */
export async function upsertIssueCoinHolding(data: {
  issueCoinId: string;
  userId?: string;
  walletAddress?: string;
  tokenAmount: string;
  investedIls: number;
  isLocalResident?: boolean;
}) {
  const { data: holding, error } = await supabaseAdmin.rpc('claim_issue_coin_holding', {
    p_issue_coin_id: data.issueCoinId,
    p_user_id: data.userId ?? null,
    p_wallet_address: data.walletAddress ?? null,
    p_token_amount: data.tokenAmount,
    p_invested_ils: data.investedIls,
    p_is_local_resident: data.isLocalResident ?? false,
  });

  if (error) {
    console.error('Failed to upsert issue coin holding:', error);
    throw error;
  }
  return holding;
}

/**
 * Get user's holding for a specific Issue Coin
 */
export async function getUserIssueCoinHolding(issueCoinId: string, userId: string) {
  const { data, error } = await supabaseAdmin
    .from('issue_coin_holdings')
    .select('*')
    .eq('issue_coin_id', issueCoinId)
    .eq('user_id', userId)
    .single();

  if (error && error.code !== 'PGRST116') {
    console.error('Failed to get user issue coin holding:', error);
    throw error;
  }
  return data;
}

/**
 * Count Issue Coin holders
 */
export async function countIssueCoinHolders(issueCoinId: string): Promise<number> {
  const { count, error } = await supabaseAdmin
    .from('issue_coin_holdings')
    .select('*', { count: 'exact', head: true })
    .eq('issue_coin_id', issueCoinId);

  if (error) {
    console.error('Failed to count issue coin holders:', error);
    return 0;
  }
  return count || 0;
}

// === Vote NFT Functions ===

/**
 * Get votes that need resolution (ended but not resolved)
 */
export async function getVotesNeedingResolution() {
  const { data, error } = await supabaseAdmin
    .from('votes')
    .select('*')
    .in('status', ['active', 'ended'])
    .lte('end_date', new Date().toISOString())
    .is('resolution_status', null);

  if (error) {
    console.error('Failed to get votes needing resolution:', error);
    throw error;
  }
  return data || [];
}

/**
 * Update vote resolution status
 */
export async function updateVoteResolutionStatus(
  voteId: string,
  status: 'pending' | 'resolving' | 'resolved' | 'failed',
  resolvedAt?: Date
) {
  const updateData: Record<string, unknown> = {
    resolution_status: status,
  };

  if (status === 'resolved' && resolvedAt) {
    updateData.resolved_at = resolvedAt.toISOString();
    updateData.status = 'resolved';
  } else if (status === 'resolving') {
    updateData.status = 'resolving';
  } else if (status === 'failed') {
    updateData.status = 'failed';
  }

  const { data, error } = await supabaseAdmin
    .from('votes')
    .update(updateData)
    .eq('id', voteId)
    .select()
    .single();

  if (error) {
    console.error('Failed to update vote resolution status:', error);
    throw error;
  }
  return data;
}

// `createVoteNft` was removed here. It took optional userId AND walletAddress
// and inserted them both, which `chk_nft_holder_identity` now refuses, and it
// inserted plainly, so a retry would raise on the holder indexes rather than be
// absorbed. It had no callers. Leaving it exported would have left a second,
// contract-breaking way to create these rows next to the one that honours them;
// use `bulkCreateVoteNfts` (a single-element list is fine).

/**
 * Update vote NFT status
 */
export async function updateVoteNft(
  nftId: string,
  updates: {
    status?: 'pending' | 'minting' | 'minted' | 'failed';
    mintAddress?: string;
    metadataUri?: string;
    mintTxHash?: string;
    /** null clears a message left by an earlier, since-retried failure. */
    errorMessage?: string | null;
    retryCount?: number;
  }
) {
  const updateData: Record<string, unknown> = {};

  if (updates.status !== undefined) {
    updateData.status = updates.status;
    if (updates.status === 'minted') {
      updateData.minted_at = new Date().toISOString();
    }
  }
  if (updates.mintAddress !== undefined) updateData.mint_address = updates.mintAddress;
  if (updates.metadataUri !== undefined) updateData.metadata_uri = updates.metadataUri;
  if (updates.mintTxHash !== undefined) updateData.mint_tx_hash = updates.mintTxHash;
  if (updates.errorMessage !== undefined) updateData.error_message = updates.errorMessage;
  if (updates.retryCount !== undefined) updateData.retry_count = updates.retryCount;

  const { data, error } = await supabaseAdmin
    .from('vote_nfts')
    .update(updateData)
    .eq('id', nftId)
    .select()
    .single();

  if (error) {
    console.error('Failed to update vote NFT:', error);
    throw error;
  }
  return data;
}

/**
 * Get vote NFTs by vote ID
 */
export async function getVoteNftsByVoteId(
  voteId: string,
  options: { status?: 'pending' | 'minting' | 'minted' | 'failed'; limit?: number; offset?: number } = {}
) {
  const { status, limit = 100, offset = 0 } = options;

  let query = supabaseAdmin
    .from('vote_nfts')
    .select('*')
    .eq('vote_id', voteId)
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (status) {
    query = query.eq('status', status);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Failed to get vote NFTs:', error);
    throw error;
  }
  return data || [];
}

/**
 * Get vote NFTs by user ID
 * Returns NFTs without vote joins - caller should fetch vote details separately if needed
 */
export async function getVoteNftsByUserId(
  userId: string,
  options: { type?: 'verified_voter' | 'civic_patron'; limit?: number; offset?: number } = {}
) {
  const { type, limit = 50, offset = 0 } = options;

  let query = supabaseAdmin
    .from('vote_nfts')
    .select('*')
    .eq('user_id', userId)
    .eq('status', 'minted')
    .order('minted_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (type) {
    query = query.eq('type', type);
  }

  const { data, error } = await query;

  if (error) {
    console.error('Failed to get user vote NFTs:', error);
    throw error;
  }

  return data || [];
}

/**
 * Count user's NFTs
 */
export async function countUserNfts(userId: string): Promise<number> {
  const { count, error } = await supabaseAdmin
    .from('vote_nfts')
    .select('*', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('status', 'minted');

  if (error) {
    console.error('Failed to count user NFTs:', error);
    return 0;
  }
  return count || 0;
}

/**
 * Get NFT stats for a vote
 */
export async function getVoteNftStats(voteId: string): Promise<{
  total: number;
  verified_voters: number;
  civic_patrons: number;
  minted: number;
  pending: number;
  failed: number;
}> {
  const { data, error } = await supabaseAdmin
    .from('vote_nfts')
    .select('type, status')
    .eq('vote_id', voteId);

  if (error) {
    console.error('Failed to get vote NFT stats:', error);
    return {
      total: 0,
      verified_voters: 0,
      civic_patrons: 0,
      minted: 0,
      pending: 0,
      failed: 0,
    };
  }

  const nfts = data || [];
  return {
    total: nfts.length,
    verified_voters: nfts.filter((n) => n.type === 'verified_voter').length,
    civic_patrons: nfts.filter((n) => n.type === 'civic_patron').length,
    minted: nfts.filter((n) => n.status === 'minted').length,
    pending: nfts.filter((n) => n.status === 'pending').length,
    failed: nfts.filter((n) => n.status === 'failed').length,
  };
}

/**
 * Get pending NFTs for minting (for batch processing)
 */
/** A pending NFT row with its mint recipient resolved (external wallet, else the user's wallet). */
export interface PendingNftWithRecipient {
  id: string;
  vote_id: string;
  type: 'verified_voter' | 'civic_patron';
  metadata: Record<string, unknown> | null;
  recipient: string | null;
}

/**
 * Pending NFTs across all votes, oldest first, for the batch minter. Recipient
 * is the external `wallet_address` (patrons) or the user's `qubik_wallet_address`
 * (voters); null when neither exists (left pending until a wallet is linked).
 */
export async function getPendingNfts(limit = 50): Promise<PendingNftWithRecipient[]> {
  const { data, error } = await supabaseAdmin
    .from('vote_nfts')
    .select('id, vote_id, type, metadata, wallet_address, users(qubik_wallet_address)')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(limit);

  if (error) {
    console.error('Failed to get pending NFTs:', error);
    return [];
  }

  return (data || []).map((row) => {
    const r = row as unknown as {
      id: string;
      vote_id: string;
      type: 'verified_voter' | 'civic_patron';
      metadata: Record<string, unknown> | null;
      wallet_address: string | null;
      users: { qubik_wallet_address: string | null } | null;
    };
    // Canonicalised the same way the holder columns are: surrounding whitespace
    // trimmed, anything still containing whitespace treated as unusable. A
    // padded address would otherwise be handed to the chain verbatim, and a
    // malformed one would be marked terminally failed rather than left pending
    // for the wallet to be corrected. Interior whitespace is never removed --
    // that would name a different wallet.
    const usable = (w: string | null | undefined) => {
      const trimmed = w?.trim();
      return trimmed && !/\s/.test(trimmed) ? trimmed : null;
    };
    return {
      id: r.id,
      vote_id: r.vote_id,
      type: r.type,
      metadata: r.metadata,
      recipient: usable(r.wallet_address) || usable(r.users?.qubik_wallet_address),
    };
  });
}

export async function getPendingNftsForVote(voteId: string, limit = 100) {
  const { data, error } = await supabaseAdmin
    .from('vote_nfts')
    .select('*')
    .eq('vote_id', voteId)
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
    .limit(limit);

  if (error) {
    console.error('Failed to get pending NFTs:', error);
    throw error;
  }
  return data || [];
}

/**
 * Get failed NFTs for retry (with retry count check)
 */
export async function getFailedNftsForRetry(voteId: string, maxRetries = 3, limit = 50) {
  const { data, error } = await supabaseAdmin
    .from('vote_nfts')
    .select('*')
    .eq('vote_id', voteId)
    .eq('status', 'failed')
    .lt('retry_count', maxRetries)
    .order('created_at', { ascending: true })
    .limit(limit);

  if (error) {
    console.error('Failed to get failed NFTs for retry:', error);
    throw error;
  }
  return data || [];
}

/**
 * Check if NFT exists for user/vote combination
 */
export async function hasVoteNft(voteId: string, userId: string): Promise<boolean> {
  const { count, error } = await supabaseAdmin
    .from('vote_nfts')
    .select('*', { count: 'exact', head: true })
    .eq('vote_id', voteId)
    .eq('user_id', userId);

  if (error) {
    console.error('Failed to check vote NFT existence:', error);
    return false;
  }
  return (count || 0) > 0;
}

/**
 * Claim the NFT rows for a set of vote participants, idempotently.
 *
 * The same participant list reaches this function more than once: vote
 * selection has no atomic claim (`getVotesNeedingResolution` reads
 * `resolution_status IS NULL` and `resolveVote` writes 'resolving' only after),
 * so overlapping cron ticks both enumerate it -- and a failed resolution is
 * never re-selected, making a hand re-run the only recovery. A plain batch
 * INSERT made that either a duplicate NFT (and, downstream, a second
 * irreversible on-chain mint for one person) or -- once
 * `uq_vote_nft_user_holder` and `uq_vote_nft_wallet_holder` existed -- a
 * unique_violation aborting the whole batch.
 *
 * `claim_vote_nft_records` inserts ON CONFLICT DO NOTHING against those two
 * partial indexes. It lives in the database because inferring a PARTIAL unique
 * index as an ON CONFLICT arbiter requires restating its WHERE clause, which
 * PostgREST cannot express.
 *
 * Returns how many rows this call actually created, so a no-op re-run returns 0.
 */
export async function bulkCreateVoteNfts(
  records: Array<{
    voteId: string;
    userId?: string;
    walletAddress?: string;
    type: 'verified_voter' | 'civic_patron';
    metadata?: Record<string, unknown>;
  }>
): Promise<number> {
  if (records.length === 0) {
    return 0;
  }

  // One vote per call, and refused rather than split. The old batch INSERT
  // committed every record together; looping the RPC over several votes would
  // instead leave earlier votes written when a later one throws, so a caller
  // could not tell what had happened. The only caller enumerates one vote.
  const voteId = records[0].voteId;
  if (records.some((record) => record.voteId !== voteId)) {
    throw new Error('bulkCreateVoteNfts: every record must belong to one vote');
  }

  const { data, error } = await supabaseAdmin.rpc('claim_vote_nft_records', {
    p_vote_id: voteId,
    p_records: records.map((record) => ({
      user_id: record.userId ?? null,
      wallet_address: record.walletAddress ?? null,
      type: record.type,
      metadata: record.metadata ?? null,
    })) as unknown as Json,
  });

  if (error) {
    console.error('Failed to claim vote NFT records:', error);
    throw error;
  }
  return data ?? 0;
}

/**
 * Atomically claim a single NFT row for minting.
 *
 * The status transition is the claim: `.eq('status', ...)` makes the UPDATE
 * conditional, so of two workers holding the same row exactly one sees a row
 * back and the other sees null and skips. Without it both would proceed to
 * `mintCompressedNft` and produce two irreversible on-chain NFTs from one
 * database row -- a duplicate no uniqueness constraint on this table can catch,
 * because there is only ever one row.
 *
 * Only `pending` is claimable. A `failed` row is NOT retryable from here: a
 * mint is marked failed whenever `mintCompressedNft` throws, which includes a
 * timeout on a transaction the chain may well have accepted. Re-minting such a
 * row would produce a second asset that no constraint on this table can see,
 * because there is only ever one row. Retrying failed mints needs the same
 * treatment the publication path got -- reconcile against the provider first,
 * and only re-submit on positive evidence that nothing was broadcast. Nothing
 * currently selects failed rows for minting, so narrowing this closes a door
 * rather than removing a feature.
 *
 * Returns false when another worker got there first.
 */
export async function claimNftForMinting(nftId: string): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('vote_nfts')
    .update({ status: 'minting' })
    .eq('id', nftId)
    .eq('status', 'pending')
    .select('id')
    .maybeSingle();

  if (error) {
    console.error('Failed to claim NFT for minting:', error);
    throw error;
  }
  return data !== null;
}

// ============================================
// MERCH ORDER OPERATIONS
// ============================================

/** Persist a new merch order (status 'pending') at checkout. */
export async function createMerchOrder(
  record: InsertTables<'merch_orders'>
): Promise<MerchOrderRow> {
  const { data, error } = await supabaseAdmin
    .from('merch_orders')
    .insert(record)
    .select()
    .single();

  if (error) {
    console.error('Failed to create merch order:', error);
    throw error;
  }
  return data;
}

/** Read a merch order by id (source of truth for the thank-you page). */
export async function getMerchOrderById(
  id: string
): Promise<MerchOrderRow | null> {
  const { data, error } = await supabaseAdmin
    .from('merch_orders')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (error) {
    console.error('Failed to fetch merch order:', error);
    return null;
  }
  return data;
}

/** Patch a merch order (webhook status flips, payment ids). */
export async function updateMerchOrder(
  id: string,
  updates: UpdateTables<'merch_orders'>
): Promise<MerchOrderRow | null> {
  const { data, error } = await supabaseAdmin
    .from('merch_orders')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();

  if (error) {
    console.error('Failed to update merch order:', error);
    return null;
  }
  return data;
}

/** Outcome of an atomic paid transition - distinguishes a no-op from a failure. */
export type MarkPaidResult =
  | { kind: 'updated'; row: MerchOrderRow }
  | { kind: 'noop' } // no pending row matched: already settled, or lost the race
  | { kind: 'error' }; // transient DB failure - caller should signal a retry

/**
 * Atomically flip an order `pending` → `paid`. The `status = 'pending'` guard
 * is enforced in the same statement, so concurrent webhook deliveries can't
 * both succeed - the loser matches zero rows and returns `noop` (idempotent).
 */
export async function markMerchOrderPaid(
  id: string,
  paymentId: string | null
): Promise<MarkPaidResult> {
  const { data, error } = await supabaseAdmin
    .from('merch_orders')
    .update({
      status: 'paid',
      payment_id: paymentId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('status', 'pending')
    .select()
    .maybeSingle();

  if (error) {
    console.error('Failed to mark merch order paid:', error);
    return { kind: 'error' };
  }
  return data ? { kind: 'updated', row: data } : { kind: 'noop' };
}

// ============================================
// MUNICIPALITY PROFILE OPERATIONS
// ============================================

export interface MunicipalityMetrics {
  residents: number;
  participants: number;
  /** Distinct voters / registered residents, 0-1 (null when no residents) */
  engagementRate: number | null;
  /** Average hours between a vote opening and a resident casting their ballot */
  avgTimeToEngageHours: number | null;
  /** Average onboarding satisfaction rating, 1-5 */
  satisfactionAvg: number | null;
  satisfactionCount: number;
}

export interface MunicipalityVoteSummary {
  id: string;
  title: string;
  description: string;
  status: string;
  startDate: string | null;
  endDate: string | null;
  participantCount: number;
  createdAt: string;
  options: { id: string; text: string; votes: number; pct: number }[];
  totalBallots: number;
  winningOption: string | null;
}

export interface MunicipalityProfile {
  metrics: MunicipalityMetrics;
  openVotes: MunicipalityVoteSummary[];
  closedVotes: MunicipalityVoteSummary[];
}

function summarizeVote(
  vote: Vote & { vote_options: VoteOption[] }
): MunicipalityVoteSummary {
  const options = vote.vote_options ?? [];
  const totalBallots = options.reduce((sum, o) => sum + (o.votes ?? 0), 0);
  const withPct = options.map((o) => ({
    id: o.id,
    text: o.text,
    votes: o.votes ?? 0,
    pct: totalBallots > 0 ? Math.round(((o.votes ?? 0) / totalBallots) * 100) : 0,
  }));
  // A vote nobody answered has no winner: participation alone is not a decision.
  const winner =
    vote.status === 'ended' && totalBallots > 0
      ? withPct.reduce((a, b) => (b.votes > a.votes ? b : a)).text
      : null;
  return {
    id: vote.id,
    title: vote.title,
    description: vote.description,
    status: vote.status,
    startDate: vote.start_date,
    endDate: vote.end_date,
    participantCount: vote.participant_count ?? 0,
    createdAt: vote.created_at,
    options: withPct,
    totalBallots,
    winningOption: winner,
  };
}

/**
 * Aggregate a municipality's civic profile: satisfaction (onboarding
 * ratings), engagement (distinct voters vs residents), time-to-engagement
 * (vote open -> ballot cast), and its open + closed votes with results.
 */
export async function getMunicipalityProfile(
  municipalityId: string,
  voteLimit = 20
): Promise<MunicipalityProfile> {
  // Metrics aggregate in SQL (municipality_profile_metrics RPC); only the
  // vote lists are fetched as rows.
  const [metricsRes, votesRes] = await Promise.all([
    supabaseAdmin.rpc('municipality_profile_metrics', { m: municipalityId }),
    supabaseAdmin
      .from('votes')
      .select('*, vote_options (*)')
      .eq('municipality_id', municipalityId)
      // The shared allow-list, not a private ['active','ended'] copy of it.
      // The copy was the drift `PUBLIC_VOTE_STATUSES` exists to prevent: a
      // scheduled ballot showed on /he/votes and vanished from its own
      // municipality's desk, and a vote in resolution disappeared from both
      // stretches rather than settling into the decided one.
      .in('status', PUBLIC_VOTE_STATUSES)
      .order('created_at', { ascending: false })
      .limit(voteLimit * 2),
  ]);

  if (metricsRes.error) {
    throw new Error(
      `municipality_profile_metrics failed: ${metricsRes.error.message}`
    );
  }

  const row = (Array.isArray(metricsRes.data)
    ? metricsRes.data[0]
    : metricsRes.data) as {
    residents: number | null;
    participants: number | null;
    avg_time_hours: number | null;
    satisfaction_avg: number | null;
    satisfaction_count: number | null;
  } | undefined;

  const residents = Number(row?.residents ?? 0);
  const participants = Number(row?.participants ?? 0);

  const votes = (votesRes.data ?? []) as unknown as (Vote & {
    vote_options: VoteOption[];
  })[];
  // Open is "the question is still standing" - a ballot taking votes now, or
  // one approved and waiting for its start_date. Closed is "the public has
  // answered": ended, plus the two resolution states, which are stages of
  // recording that answer on-chain rather than a return to being undecided.
  const openVotes = votes
    .filter((v) => v.status === 'active' || v.status === 'pending')
    .slice(0, voteLimit)
    .map(summarizeVote);
  const closedVotes = votes
    .filter((v) => (CLOSED_STATUSES as readonly string[]).includes(v.status))
    .slice(0, voteLimit)
    .map(summarizeVote);

  return {
    metrics: {
      residents,
      participants,
      engagementRate: residents > 0 ? participants / residents : null,
      avgTimeToEngageHours:
        row?.avg_time_hours !== null && row?.avg_time_hours !== undefined
          ? Number(row.avg_time_hours)
          : null,
      satisfactionAvg:
        row?.satisfaction_avg !== null && row?.satisfaction_avg !== undefined
          ? Number(row.satisfaction_avg)
          : null,
      satisfactionCount: Number(row?.satisfaction_count ?? 0),
    },
    openVotes,
    closedVotes,
  };
}

/** Raw shape of one `municipality_civic_stats()` row. */
interface CivicStatsRow {
  municipality_code: string;
  kind: string | null;
  residents: number | null;
  platform_users: number | null;
  active_participants: number | null;
  open_topics: number | null;
  engagement_score: number | null;
  cooperation_score: number | null;
  satisfaction_score: number | null;
  overall_score: number | null;
}

/** A score is either measured or it is not; 0 is a measurement, not a gap. */
const asScore = (value: number | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value);

/**
 * The row's authority kind, falling back to the column's own default.
 *
 * Unlike a score, an absent kind is not a gap worth printing: `municipalities.
 * kind` is NOT NULL DEFAULT 'municipality', so the only way to read one is
 * against a deployment whose `municipality_civic_stats()` predates the column
 * - exactly the deployment where every row it returned *was* a municipality.
 */
const asAuthorityKind = (value: string | null | undefined): LocalAuthorityKind =>
  (LOCAL_AUTHORITY_KINDS as readonly string[]).includes(value ?? '')
    ? (value as LocalAuthorityKind)
    : 'municipality';

/**
 * Every municipality's civic stats in one round-trip - size, platform
 * footprint, open topics, and the four -100..+100 scores.
 *
 * The dial prints all of them at once, so this is deliberately unscoped: one
 * RPC for the whole list rather than `getMunicipalityProfile` per city.
 */
export async function getMunicipalityCivicStats(): Promise<
  MunicipalityCivicStats[]
> {
  const { data, error } = await supabaseAdmin.rpc('municipality_civic_stats');

  if (error) {
    throw new Error(`municipality_civic_stats failed: ${error.message}`);
  }

  return ((data ?? []) as unknown as CivicStatsRow[]).map((row) => ({
    municipality: row.municipality_code,
    kind: asAuthorityKind(row.kind),
    residents: row.residents === null ? null : Number(row.residents),
    platformUsers: Number(row.platform_users ?? 0),
    activeParticipants: Number(row.active_participants ?? 0),
    openTopics: Number(row.open_topics ?? 0),
    engagementScore: asScore(row.engagement_score),
    cooperationScore: asScore(row.cooperation_score),
    satisfactionScore: asScore(row.satisfaction_score),
    overallScore: asScore(row.overall_score),
  }));
}
