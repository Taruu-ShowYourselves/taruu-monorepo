import type { Locale } from '@/lib/i18n';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import type { CivicVotesCopy } from './copy';
import type { Answer } from './parts';

/** What every list-shaped variant receives. */
export interface VariantProps {
  readonly ballots: readonly CivicBallot[];
  readonly locale: Locale;
  readonly t: CivicVotesCopy;
  readonly now: number;
  readonly topicHref: (voteId: string) => string;
  readonly onAnswer: Answer;
  readonly pendingId: string | null;
  /** Topics answered in this visit - their answers give way to the result. */
  readonly answered: ReadonlyMap<string, string>;
}
