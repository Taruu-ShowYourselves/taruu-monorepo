/**
 * The vote desk's view of a ballot (docs/HOME_VOTE_DESK.md §5): one shape for
 * both sources, so the desk never knows whether a ballot is on the record or
 * invented. Pure: no React, no DOM, no clock but the one passed in.
 */
import { KNESSET_SCOPE } from '@sync/shared';
import { chamberOf, type Chamber } from '@sync/civic/living-consensus/chamber';
import {
  DEMO_DESK,
  deskClosesAt,
  deskOptionsAt,
  type DeskStage,
} from '@sync/civic/living-consensus/demo-desk';
import { DEMO_QUERY_FLAG } from '@sync/civic/living-consensus/demo-mandate';
import type { TallyOption } from '@sync/civic/living-consensus/tally';
import type { DeskScope } from '@sync/civic/press/VoteDesk.copy';
import type { BoothVote } from '@/lib/home-bento';

export type DeskSource = 'demo' | 'record';

export interface DeskBallot {
  readonly id: string;
  readonly title: string;
  readonly brief: string | null;
  readonly place: string;
  readonly scope: DeskScope;
  readonly stage: DeskStage | null;
  readonly endDate: string;
  readonly chamber: Chamber;
  /** How the chamber itself voted, per option in authoring order, where known. */
  readonly chamberVote: readonly number[] | null;
  readonly options: readonly TallyOption[];
}

export const scopeOf = (place: string): DeskScope =>
  place === KNESSET_SCOPE ? 'knesset' : 'municipal';

/** The invented ballots as the desk prints them at `tick`: their counts and closes from the one clock. */
export const demoDeskBallots = (tick: number): DeskBallot[] =>
  DEMO_DESK.map((vote) => ({
    id: vote.id,
    title: vote.title,
    brief: vote.brief,
    place: vote.place,
    scope: scopeOf(vote.place),
    stage: vote.stage ?? null,
    endDate: new Date(deskClosesAt(vote, tick)).toISOString(),
    chamber: chamberOf(vote.place, vote.councilSeats),
    chamberVote: vote.chamberVote ?? null,
    options: deskOptionsAt(vote, tick),
  }));

/** A ballot on the record as the desk prints it. */
export const recordDeskBallot = (vote: BoothVote): DeskBallot => ({
  id: vote.id,
  title: vote.title,
  brief: null,
  place: vote.place,
  scope: scopeOf(vote.place),
  stage: null,
  endDate: vote.endDate,
  chamber: chamberOf(vote.place),
  chamberVote: null,
  options: vote.options,
});

/**
 * Which source a request reads: the query flag first (`?demo=1` / `?demo=0`),
 * then the deployment's `HOME_DESK_SOURCE`, then the environment's default -
 * the demo outside production, the record in it.
 */
export function deskSourceOf(
  query: string | readonly string[] | undefined,
  configured: string | undefined,
  production: boolean
): DeskSource {
  const flag = Array.isArray(query) ? query[0] : query;
  if (flag === '1') return 'demo';
  if (flag === '0') return 'record';
  if (configured === 'demo' || configured === 'record') return configured;
  return production ? 'record' : 'demo';
}

export const DESK_QUERY_FLAG = DEMO_QUERY_FLAG;
