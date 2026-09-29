import 'server-only';
import { KNESSET_SCOPE } from '@sync/shared';
import { activeVotesWithOptions } from '@/server/read/active-votes';
import { countRegisteredUsers } from '@/lib/supabase/db';
import { pointForMunicipality } from '@/components/press/CinematicIntro/israel-map';
import { reactionsTotalOf } from '@sync/shared';
import { mapPins } from '@sync/civic/press/map-pins';
import type { Locale } from '@/lib/i18n';
import { IsraelMapDeskClient } from './IsraelMapDeskClient';

/**
 * The live map - the whole country's open ledger, drawn as the country.
 *
 * Sits right below the locality desk: the reader has just told the paper
 * where they live, and this is the standing answer to "and where is everyone
 * else" - every open municipal topic, pinned to the town it belongs to on
 * the same stylised outline (and the same projection) the intro's signal map
 * uses, so the two can never disagree about where a town is. The paper's
 * weather map, one viewport tall.
 *
 * Data is the request-memoised ledger every other desk reads, plus the
 * platform-wide registration aggregate - a public count with nothing
 * per-user in it (the same number /api/stats/registrations serves). The
 * page revalidates every minute, which is what "live" means here. The pins
 * themselves come from the shared `mapPins`, the builder the diffusion
 * canvas reads the same ledger through.
 */

/** Ballots cast on one vote, read off the embedded option rows. The raw
 *  Supabase embed carries snake_case columns whatever the declared type
 *  says, so read both spellings. */
function ballotsOf(options: { votes?: number; voteCount?: number; vote_count?: number }[]) {
  return options.reduce(
    (sum, option) => sum + (option.votes ?? option.vote_count ?? option.voteCount ?? 0),
    0
  );
}

export async function IsraelMapDesk({ locale = 'he' }: { locale?: Locale }) {
  const [votes, signups] = await Promise.all([
    activeVotesWithOptions(),
    // Degrades to 0 on failure inside the helper; never fails the page.
    countRegisteredUsers().catch(() => 0),
  ]);

  const { pins, stats } = mapPins(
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

  return <IsraelMapDeskClient locale={locale} pins={pins} stats={stats} />;
}
