import 'server-only';
import { cache } from 'react';
import { ResultAsync, err, ok } from 'neverthrow';
import {
  GOV_OFFICE_ORDER,
  GovPositionSchema,
  type GovOffice,
  type GovPosition,
  type GovernmentCivicStats,
  type GovReview,
  type GovStance,
  type KnessetMember,
  type MatchedVote,
} from '@sync/shared/contracts';
import { supabaseAdmin } from '@/lib/supabase/server';
import type { Database } from '@/lib/supabase/types';
import { dbError, notFound, type AppError } from '@/server/http/errors';

/**
 * The government read models.
 *
 * Each returns a Result (docs/SITE_BENTO_LIVE.md §2): a failed read is a
 * failure, never an empty house, an unknown term, or a member who does not
 * exist. What a failure prints is the page's call: the read a page is about
 * goes through `subjectOf` (server/read/subject.ts), a panel prints that it
 * could not be read. All but the reviews are memoised per request - the
 * roster page prints the house's stats and all 120 members from one render.
 */

/**
 * One request as a Result. The client's own throw (a missing service-role
 * key, #39, throws at `supabaseAdmin.rpc` itself), a rejected request and a
 * resolved `{ error }` are all the read's failure; only a resolved `data` is
 * shaped.
 */
function read<Data, Out>(
  op: string,
  request: () => PromiseLike<{ data: Data; error: unknown }>,
  shape: (data: Data) => Out
): ResultAsync<Out, AppError> {
  return ResultAsync.fromPromise(Promise.resolve().then(request), (cause) =>
    dbError(op, cause)
  ).andThen(({ data, error }) => (error ? err(dbError(op, error)) : ok(shape(data))));
}

const asScore = (value: number | null | undefined): number | null =>
  value === null || value === undefined ? null : Number(value);

/** The highest office a member holds, for their one-line description. */
export function topOfficeOf(positions: GovPosition[]): GovOffice {
  for (const office of GOV_OFFICE_ORDER) {
    if (positions.some((position) => position.office === office)) return office;
  }
  return 'mk';
}

/**
 * The positions column arrives as JSON built in SQL. It is validated rather
 * than cast: the aggregate is assembled by hand in the RPC, and a silent
 * shape drift there would otherwise surface as a blank office line on a real
 * person's page.
 */
function parsePositions(raw: unknown): GovPosition[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    const parsed = GovPositionSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
}

export const knessetRoster = cache(
  (): ResultAsync<KnessetMember[], AppError> =>
    read(
      'government.roster',
      () => supabaseAdmin.rpc('knesset_roster_public'),
      (data) => (data ?? []).map(memberOf)
    )
);

type RpcRow<Name extends keyof Database['public']['Functions']> =
  Database['public']['Functions'][Name]['Returns'] extends readonly (infer Row)[] ? Row : never;

type RosterRow = RpcRow<'knesset_roster_public'>;

function memberOf(row: RosterRow): KnessetMember {
    const positions = parsePositions(row.positions);
    return {
      personId: Number(row.person_id),
      slug: row.slug,
      fullName: row.full_name,
      firstName: row.first_name,
      lastName: row.last_name,
      factionName: row.faction_name,
      positions,
      topOffice: topOfficeOf(positions),
      knessetNum: row.knesset_num,
      source: {
        name: row.source_name,
        url: row.source_url,
        asOf: row.as_of,
      },
      scores: {
        alignmentScore: asScore(row.alignment_score),
        participationScore: asScore(row.participation_score),
        trustScore: asScore(row.trust_score),
        overallScore: asScore(row.overall_score),
        matchedVotes: Number(row.matched_votes ?? 0),
        rollCalls: Number(row.roll_calls ?? 0),
        recordedVotes: Number(row.recorded_votes ?? 0),
        reviewCount: Number(row.review_count ?? 0),
        ratingAverage:
          row.rating_average === null || row.rating_average === undefined
            ? null
            : Number(row.rating_average),
      },
    };
}

/** The house's civic figures; `null` before the first roster sync writes a row. */
export const governmentStats = cache(
  (): ResultAsync<GovernmentCivicStats | null, AppError> =>
    read(
      'government.stats',
      () => supabaseAdmin.rpc('government_civic_stats'),
      (data) => {
        const row = Array.isArray(data) ? data[0] : data;
        return row ? statsOf(row) : null;
      }
    )
);

function statsOf(row: RpcRow<'government_civic_stats'>): GovernmentCivicStats {
  return {
      knessetNum: row.knesset_num,
      members: Number(row.members ?? 0),
      factions: Number(row.factions ?? 0),
      openTopics: Number(row.open_topics ?? 0),
      decidedTopics: Number(row.decided_topics ?? 0),
      ballotsCounted: Number(row.ballots_counted ?? 0),
      platformUsers: Number(row.platform_users ?? 0),
      activeParticipants: Number(row.active_participants ?? 0),
      matchedItems: Number(row.matched_items ?? 0),
      agreedItems: Number(row.agreed_items ?? 0),
      representationScore: asScore(row.representation_score),
      engagementScore: asScore(row.engagement_score),
      cooperationScore: asScore(row.cooperation_score),
      trustScore: asScore(row.trust_score),
      overallScore: asScore(row.overall_score),
    };
}

/** The term the roster is currently on; `null` before the first roster sync. */
export const currentKnessetNum = cache(
  (): ResultAsync<number | null, AppError> =>
    read(
      'government.term',
      () =>
        supabaseAdmin
          .from('knesset_persons')
          .select('knesset_num')
          .eq('is_current', true)
          .not('knesset_num', 'is', null)
          .order('knesset_num', { ascending: false })
          .limit(1)
          .maybeSingle(),
      (data) => data?.knesset_num ?? null
    )
);

const SIDES = new Set(['for', 'against']);
const asSide = (value: string | null): 'for' | 'against' | null =>
  value !== null && SIDES.has(value) ? (value as 'for' | 'against') : null;

const STANCES = new Set<GovStance>(['for', 'against', 'abstain', 'absent']);
const asStance = (value: string | null): GovStance | null =>
  value !== null && STANCES.has(value as GovStance) ? (value as GovStance) : null;

/**
 * The matched items behind one member's alignment score.
 *
 * A score is a claim about a person; this is the evidence for it, and the
 * member page prints them together on purpose.
 */
export const memberMatchedVotes = cache(
  (personId: number): ResultAsync<MatchedVote[], AppError> =>
    read(
      'government.memberVotes',
      () => supabaseAdmin.rpc('knesset_member_votes_public', { p_person_id: personId }),
      (data) =>
        (data ?? []).map((row) => ({
          ...matchedVoteOf(row),
          memberStance: asStance(row.member_stance),
        }))
    )
);

/**
 * The house's own record - every item where the public and the chamber both
 * voted. The member function returns the same rows with a stance column, so
 * both pages print them through one component.
 */
export const houseMatchedVotes = cache(
  (limit = 20): ResultAsync<MatchedVote[], AppError> =>
    read(
      'government.houseVotes',
      () => supabaseAdmin.rpc('knesset_matched_votes_public', { p_limit: limit }),
      (data) => (data ?? []).map(matchedVoteOf)
    )
);

/** One matched item, as both RPCs return it; the member's stance is the member read's to add. */
function matchedVoteOf(row: RpcRow<'knesset_matched_votes_public'>): MatchedVote {
  return {
    voteId: row.vote_id,
    title: row.title,
    itemId: Number(row.item_id),
    voteDate: row.vote_date,
    publicFor: Number(row.public_for ?? 0),
    publicAgainst: Number(row.public_against ?? 0),
    houseFor: Number(row.house_for ?? 0),
    houseAgainst: Number(row.house_against ?? 0),
    houseAbstain: Number(row.house_abstain ?? 0),
    houseAccepted: Boolean(row.house_accepted),
    publicSide: asSide(row.public_side),
    houseSide: asSide(row.house_side),
    memberStance: null,
  };
}

export interface MemberReviewsRead {
  reviewCount: number;
  ratingAverage: number | null;
  reviews: GovReview[];
}

/**
 * Published reviews of one member, plus the signed-in citizen's own row
 * whatever its status - so someone whose review was hidden still sees it and
 * can amend it, rather than being quietly told they never wrote one.
 *
 * Not request-memoised: the viewer is part of the answer, and caching a
 * viewer-shaped read is how one citizen ends up seeing another's row.
 */
export function memberReviews(
  personId: number,
  viewerId: string | null
): ResultAsync<MemberReviewsRead, AppError> {
  return read(
    'government.reviews',
    () => supabaseAdmin.rpc('knesset_member_reviews_public', { p_person_id: personId, viewer: viewerId }),
    (data) => reviewsOf(data ?? [])
  );
}

function reviewsOf(data: RpcRow<'knesset_member_reviews_public'>[]): MemberReviewsRead {
  const reviews: GovReview[] = data.map((row) => ({
    id: row.review_id,
    rating: Number(row.rating),
    body: row.body,
    createdAt: row.created_at,
    isMine: Boolean(row.is_mine),
  }));

  /* Only published rows count toward the public figure. The RPC also returns
     the viewer's own row whatever its status - so a citizen whose review was
     hidden still sees and can amend it - but a hidden review is not evidence
     about the member and must not move their average. */
  const published = data.filter((row) => row.status === 'published');
  const average =
    published.length > 0
      ? Math.round(
          (published.reduce((sum, row) => sum + Number(row.rating), 0) /
            published.length) *
            100
        ) / 100
      : null;

  return { reviewCount: published.length, ratingAverage: average, reviews };
}

/**
 * One member by URL slug, from the roster read. Not found only when the
 * roster was read and names no one by that slug; a roster that could not be
 * read is that failure, never a member who does not exist.
 */
export function knessetMemberBySlug(slug: string): ResultAsync<KnessetMember, AppError> {
  return knessetRoster().andThen((roster) => {
    const member = roster.find((candidate) => candidate.slug === slug);
    return member ? ok(member) : err(notFound('Knesset member'));
  });
}
