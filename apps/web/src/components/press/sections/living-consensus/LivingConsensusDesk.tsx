import { civicSceneVotes } from '@/server/read/civic-scene';
import { municipalityCivicStats } from '@/server/read/municipality-stats';
import { buildScopes } from '@/lib/living-consensus/build-scene';
import {
  isLivingConsensusLiveEnabled,
  livingConsensusDiffusionUrl,
} from '@/lib/features/living-consensus';
import type { Locale } from '@/lib/i18n';
import { LivingConsensusField } from './LivingConsensusField';

/**
 * The Living Consensus desk - the homepage's local panel when the rollout gate
 * is on.
 *
 * One complete read of the public municipal ledger per revalidation window.
 * The client receives the scope index and the leading scope's topics only;
 * other scopes load from /api/civic-scene on demand, so the page payload stays
 * bounded however many topics are open. A failed read renders the field's
 * unavailable state, never an empty field.
 */
export async function LivingConsensusDesk({ locale = 'he' }: { locale?: Locale }) {
  const [scene, stats] = await Promise.all([civicSceneVotes(), municipalityCivicStats()]);

  return scene.match(
    (votes) => {
      const scopes = buildScopes(votes);
      const initialScope = scopes[0]?.id ?? null;
      return (
        <LivingConsensusField
          locale={locale}
          scopes={scopes}
          initialScope={initialScope}
          initialVotes={votes.filter((vote) => vote.municipality === initialScope)}
          stats={stats}
          live={isLivingConsensusLiveEnabled()}
          diffusionUrl={livingConsensusDiffusionUrl()}
        />
      );
    },
    () => (
      <LivingConsensusField
        locale={locale}
        scopes={[]}
        initialScope={null}
        initialVotes={[]}
        stats={stats}
        unavailable
      />
    )
  );
}
