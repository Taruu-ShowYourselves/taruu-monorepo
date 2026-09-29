/**
 * The field's "leading town" reading: which municipality's open topics carry
 * the most civic weight. One rule for the readable intro and the diffusion
 * canvas (docs/REAL_TIME_DIFFUSION_UI.md §13.7): participants count four,
 * a comment three, a reaction and a post one each; the town whose topics sum
 * highest leads, and no topic without a town counts.
 */

export interface ScoredSignal {
  readonly municipality: string | null | undefined;
  readonly participantCount: number;
  readonly source?: {
    readonly reactionsTotal?: number;
    readonly commentsCount?: number;
    readonly postCount?: number;
  } | null;
}

/** The weights (the readable intro's `bestCivicCity`). */
export const CIVIC_WEIGHTS = { participant: 4, comment: 3, reaction: 1, post: 1 } as const;

export const civicScore = (signal: ScoredSignal): number =>
  signal.participantCount * CIVIC_WEIGHTS.participant +
  (signal.source?.reactionsTotal ?? 0) * CIVIC_WEIGHTS.reaction +
  (signal.source?.commentsCount ?? 0) * CIVIC_WEIGHTS.comment +
  (signal.source?.postCount ?? 0) * CIVIC_WEIGHTS.post;

/** The town whose topics score highest, or null with no towns. */
export function bestCivicCity(signals: readonly ScoredSignal[]): string | null {
  const scores = new Map<string, number>();
  for (const signal of signals) {
    if (!signal.municipality) continue;
    scores.set(signal.municipality, (scores.get(signal.municipality) ?? 0) + civicScore(signal));
  }
  return [...scores.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
