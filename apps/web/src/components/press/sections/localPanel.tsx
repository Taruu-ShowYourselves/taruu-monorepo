import { localePath, type Locale } from '@/lib/i18n';
import { civicVotesVariant } from '@/lib/features/civic-votes';
import { isLivingConsensusEnabled } from '@/lib/features/living-consensus';
import { CivicVotesDesk } from './civic-votes';
import { ConsensusDesk } from './ConsensusDesk';
import { LivingConsensusDesk } from './living-consensus/LivingConsensusDesk';

/**
 * The local desk in the front page's tabbed section: the civic votes variant
 * when its gate names one, else the Living Consensus canvas behind its own
 * gate, else the shipping ConsensusDesk. One rule for every page that prints
 * the tabbed desk under its own opening (the home, the bento study).
 */
export function localPanelFor(locale: Locale) {
  const variant = civicVotesVariant();
  if (variant) {
    return (
      <CivicVotesDesk
        locale={locale}
        variant={variant}
        scope={null}
        topic={null}
        concerns={null}
        query={null}
        path={localePath(locale)}
        mode="home"
      />
    );
  }
  return isLivingConsensusEnabled() ? (
    <LivingConsensusDesk locale={locale} />
  ) : (
    <ConsensusDesk locale={locale} embedded />
  );
}
