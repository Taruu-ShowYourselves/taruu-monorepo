/**
 * The source post's counts as words, shared by the section's React parts and the
 * zero-DOM surface (which cannot take a React module into its bundle).
 */

import type { Locale } from '../i18n/config';
import type { SourceActivity } from '../living-consensus/ballot';
import { countOf } from '../living-consensus/civic-format';
import type { CivicVotesCopy } from './CivicVotes.copy';

export type SourceCount = 'comments' | 'reactions';

/**
 * The source post's counts as one line - "6 תגובות · 59 סימונים בפוסט
 * המקורי". A zero is left out rather than printed, and so is a count the
 * caller already shows; null when nothing is left to say.
 */
export function sourceFacts(
  t: CivicVotesCopy,
  source: SourceActivity,
  locale: Locale,
  shown: readonly SourceCount[] = []
): string | null {
  const words: readonly (readonly [SourceCount, CivicVotesCopy['comments']])[] = [
    ['comments', t.comments],
    ['reactions', t.reactions],
  ];
  const facts = words
    .filter(([key]) => source[key] > 0 && !shown.includes(key))
    .map(([key, word]) => word(countOf(source[key], locale)));
  return facts.length > 0 ? t.onSource(facts.join(' · ')) : null;
}
