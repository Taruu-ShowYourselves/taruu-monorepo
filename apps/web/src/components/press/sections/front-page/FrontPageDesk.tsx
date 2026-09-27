import { civicSceneVotes } from '@/server/read/civic-scene';
import { municipalityCivicStats } from '@/server/read/municipality-stats';
import { buildScopes } from '@/lib/living-consensus/build-scene';
import type { FrontVariant } from '@/lib/living-consensus/front-page';
import {
  isLivingConsensusLiveEnabled,
  livingConsensusDiffusionUrl,
} from '@/lib/features/living-consensus';
import type { Locale } from '@/lib/i18n';
import { FrontPageDeskClient } from './FrontPageDeskClient';

/**
 * The front-page desk: the same public read as the Living Consensus field
 * (one complete read per revalidation window, the leading scope's topics in
 * the payload, other scopes on demand), set as a newspaper front page.
 */
export async function FrontPageDesk({
  locale = 'he',
  variant,
}: {
  locale?: Locale;
  variant: FrontVariant;
}) {
  const [scene, stats] = await Promise.all([civicSceneVotes(), municipalityCivicStats()]);
  const votes = scene.unwrapOr([]);
  const scopes = buildScopes(votes);
  const initialScope = scopes[0]?.id ?? null;
  return (
    <FrontPageDeskClient
      locale={locale}
      variant={variant}
      scopes={scopes}
      initialScope={initialScope}
      initialVotes={votes.filter((vote) => vote.municipality === initialScope)}
      stats={stats}
      live={isLivingConsensusLiveEnabled()}
      diffusionUrl={livingConsensusDiffusionUrl()}
      renderedAt={Date.now()}
    />
  );
}
