/**
 * The civic reads (docs/REAL_TIME_DIFFUSION_UI.md §11): a scope's open
 * ballots and its record of closures from the readable site's API, on the
 * same origin. A read that fails is a state, never a throw: the desk prints
 * the copy's `unavailable`. One scope's reads are cancelled together when the
 * reader changes town.
 */

import type { CivicBallot } from '@sync/civic/living-consensus/ballot';
import type { ClosedRecord } from '@sync/civic/living-consensus/closed';
import { buildScopes } from '@sync/civic/living-consensus/scopes';
import { bestCivicCity, type ScoredSignal } from '@sync/civic/press/civic-score';
import { pointForMunicipality } from '@sync/civic/press/israel-map';
import { mapPins } from '@sync/civic/press/map-pins';
import { NO_SCORES, type ScoreSource } from '@sync/civic/press/score-cards';
import { soonest, windowOf, type Read } from '../engine/data';
import type { DeskState } from '../pages/desks';
import type { FieldReadings } from '../pages/intro';

const BALLOTS = '/api/civic-ballots';
const RECORD = '/api/civic-record';

const scoped = (path: string, scope: string): string => {
  const url = new URL(path, 'http://same-origin');
  url.searchParams.set('municipality', scope);
  return `${url.pathname}${url.search}`;
};

/** A JSON read and its response's freshness window; a failure is a null value with none. */
async function readJson<T>(path: string, signal: AbortSignal): Promise<Read<T | null>> {
  try {
    const response = await fetch(path, { signal, headers: { accept: 'application/json' } });
    if (!response.ok) return { value: null, windowMs: null };
    return {
      value: (await response.json()) as T,
      windowMs: windowOf(response.headers.get('cache-control')),
    };
  } catch {
    return { value: null, windowMs: null };
  }
}

/** A scope's desk: its open ballots, and its record when that read succeeds too. */
export async function readDesk(scope: string, signal: AbortSignal): Promise<Read<DeskState>> {
  const [ballots, record] = await Promise.all([
    readJson<{ ballots: readonly CivicBallot[] }>(scoped(BALLOTS, scope), signal),
    readJson<{ record: ClosedRecord }>(scoped(RECORD, scope), signal),
  ]);
  const windowMs = soonest([ballots.windowMs, record.windowMs]);
  if (signal.aborted) return { value: { kind: 'loading' }, windowMs: null };
  if (!ballots.value) return { value: { kind: 'unavailable' }, windowMs };
  return {
    value: { kind: 'ready', ballots: ballots.value.ballots, record: record.value?.record ?? null },
    windowMs,
  };
}

const NETWORK = '/api/stats/network';
const REGISTRATIONS = '/api/stats/registrations';
const ACTIVE_VOTES = '/api/votes?status=active&include=options';
const SCORES = '/api/civic-scores';

/** The scores route's body: the site's civic stats contracts, read for what the cards need. */
interface ScoresBody {
  readonly gov: {
    readonly knessetNum?: number | null;
    readonly overallScore?: number | null;
    readonly representationScore?: number | null;
    readonly engagementScore?: number | null;
  } | null;
  readonly authorities?: readonly {
    readonly municipality: string;
    readonly openTopics?: number;
    readonly overallScore?: number | null;
  }[];
}

/** The civic scores as the claim's cards read them; nothing read is every card a demonstration. */
const scoresOf = (body: ScoresBody | null): ScoreSource => {
  if (!body) return NO_SCORES;
  const score = (value: unknown): number | null => (typeof value === 'number' ? value : null);
  return {
    gov: body.gov
      ? {
          knessetNum: score(body.gov.knessetNum),
          overallScore: score(body.gov.overallScore),
          representationScore: score(body.gov.representationScore),
          engagementScore: score(body.gov.engagementScore),
        }
      : null,
    authorities: (body.authorities ?? []).map((authority) => ({
      municipality: authority.municipality,
      openTopics: score(authority.openTopics) ?? 0,
      overallScore: score(authority.overallScore),
    })),
  };
};

/** A vote as the site's active list carries it: what the field and the map read off it. */
interface ActiveVote extends ScoredSignal {
  readonly title: string;
  readonly source?:
    | (NonNullable<ScoredSignal['source']> & { readonly commentsCount?: number })
    | null;
  /** The option tallies, with `include=options`. */
  readonly options?: readonly { readonly voteCount?: number }[];
}

/** Ballots cast on a vote: its options' tallies summed. */
const ballotsOf = (vote: ActiveVote): number =>
  (vote.options ?? []).reduce((sum, option) => sum + (option.voteCount ?? 0), 0);

/**
 * The opening's field (§13.7): the site's public ledger - the network's
 * counts, the registrations, and the active votes split by scope - read once
 * at boot the way the readable intro reads them. A read that fails leaves its
 * readings null: the field prints an empty instrument for each.
 */
export async function readField(
  nationalScope: string,
  signal: AbortSignal
): Promise<Read<FieldReadings>> {
  const reads = await Promise.all([
    readJson<{
      stats?: {
        municipalitiesInDatabase?: number;
        facebookGroups?: number;
        facebookPosts?: number;
      };
    }>(NETWORK, signal),
    readJson<{ stats?: { registeredTotal?: number } }>(REGISTRATIONS, signal),
    readJson<{ votes?: readonly ActiveVote[] }>(ACTIVE_VOTES, signal),
    readJson<ScoresBody>(SCORES, signal),
  ]);
  const [network, registrations, active, scores] = [
    reads[0].value,
    reads[1].value,
    reads[2].value,
    reads[3].value,
  ];
  const windowMs = soonest(reads.map((read) => read.windowMs));
  const count = (value: unknown): number | null => (typeof value === 'number' ? value : null);
  const votes = active?.votes ?? [];
  const national = votes.filter((vote) => vote.municipality === nationalScope);
  const municipal = votes.filter((vote) => vote.municipality !== nationalScope);
  const towns = [
    ...new Set(municipal.flatMap((vote) => (vote.municipality ? [vote.municipality] : []))),
  ];
  const addressed = municipal.filter(
    (vote): vote is ActiveVote & { municipality: string } => typeof vote.municipality === 'string'
  );
  const field: FieldReadings = {
    municipalities: count(network?.stats?.municipalitiesInDatabase),
    facebookGroups: count(network?.stats?.facebookGroups),
    facebookPosts: count(network?.stats?.facebookPosts),
    peopleInvolved: count(registrations?.stats?.registeredTotal),
    knessetTopics: active ? national.length : null,
    municipalTopics: active ? municipal.length : null,
    bestCity: bestCivicCity(municipal),
    pressingKnesset: national[0]?.title ?? null,
    dust: towns,
    towns: buildScopes(addressed),
    scores: scoresOf(scores),
    // A ledger that could not be read is no map, never an empty country (SITE_BENTO_LIVE.md §2).
    map: active
      ? mapPins(
          votes.map((vote) => ({ ...vote, ballots: ballotsOf(vote) })),
          pointForMunicipality,
          nationalScope,
          count(registrations?.stats?.registeredTotal)
        )
      : null,
  };
  return { value: field, windowMs };
}
