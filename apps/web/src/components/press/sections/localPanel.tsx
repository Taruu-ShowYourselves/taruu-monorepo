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
 * the tabbed desk under its own opening (the home, the bento study). `path`
 * is the page the desk's links return to: the locale home unless a page
 * names its own.
 */
export function localPanelFor(locale: Locale, path: string = localePath(locale)) {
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
        path={path}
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

/**
 * Whether the local edition leads with the record when nothing is open: the
 * shipping desk does; a gated variant (civic votes, the Living Consensus
 * canvas) prints its own empty state, so its panel always prints.
 */
export const localPanelLeadsWithRecord = (): boolean => !isLivingConsensusEnabled();
