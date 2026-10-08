import { formatScore } from '@/lib/civic/score';

/**
 * A signed score as text. `formatScore` sets the sign before the digits; in a
 * Hebrew line the bidi algorithm carries a leading sign to the number's other
 * side ("12+"), so the run is isolated and takes its direction from its own
 * content (bdi): a sign and digits read left to right, the unmeasured dash
 * reads as it stands.
 */
export function ScoreText({ score }: { readonly score: number | null }) {
  return <bdi>{formatScore(score)}</bdi>;
}
