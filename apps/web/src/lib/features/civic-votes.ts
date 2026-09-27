import { isVoteVariant, type VoteVariant } from '@/lib/living-consensus/civic-votes';
import { isLivingConsensusEnabled } from './living-consensus';

/**
 * Server-side rollout gate for the civic votes section
 * (docs/CIVIC_VOTES_SECTION.md §6).
 *
 * `CIVIC_VOTES_VARIANT` names the variant that fills the homepage's local
 * panel. Unset or unknown, the panel keeps the Living Consensus desk.
 * Requires the Living Consensus gate. The homepage is ISR-cached, so a change
 * takes effect on the next deploy plus at most one revalidation window.
 */
export function civicVotesVariant(): VoteVariant | null {
  const value = process.env.CIVIC_VOTES_VARIANT?.trim() ?? '';
  return isLivingConsensusEnabled() && isVoteVariant(value) ? value : null;
}
