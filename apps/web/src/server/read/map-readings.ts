import 'server-only';
import { cache } from 'react';
import { KNESSET_SCOPE, reactionsTotalOf } from '@sync/shared';
import { mapPins, type MapReadings } from '@sync/civic/press/map-pins';
import { pointForMunicipality } from '@/components/press/CinematicIntro/israel-map';
import { countRegisteredUsers } from '@/lib/supabase/db';
import { activeVotesWithOptions } from './active-votes';

/** Ballots cast on one vote, read off the embedded option rows. The raw
 *  Supabase embed carries snake_case columns whatever the declared type
 *  says, so read both spellings. */
function ballotsOf(options: { votes?: number; voteCount?: number; vote_count?: number }[]) {
  return options.reduce(
    (sum, option) => sum + (option.votes ?? option.vote_count ?? option.voteCount ?? 0),
    0
  );
}

/**
 * The live map's readings - every open municipal topic pinned to its town,
 * and the platform's figures - memoised for one request. The map desk and
 * the home's hero both print the country from it, so the two can never
 * disagree about where a topic is. The pins come from the shared `mapPins`,
 * the builder the diffusion canvas reads the same ledger through.
 */
export const mapReadings = cache(async (): Promise<MapReadings> => {
  const [votes, signups] = await Promise.all([
    activeVotesWithOptions(),
    // A public count with nothing per-user in it; degrades to 0, never fails the page.
    countRegisteredUsers().catch(() => 0),
  ]);
  return mapPins(
    votes.map((vote) => ({
      title: vote.title,
      municipality: vote.municipality_id,
      source: vote.source
        ? {
            commentsCount: vote.source.comments_count ?? 0,
            reactionsTotal: reactionsTotalOf(
              (vote.source.reactions ?? {}) as Record<string, number>
            ),
          }
        : null,
      ballots: ballotsOf(vote.options ?? []),
    })),
    pointForMunicipality,
    KNESSET_SCOPE,
    signups
  );
});
