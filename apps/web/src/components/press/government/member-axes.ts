import type { KnessetMember } from '@sync/shared/contracts';
import type { GovernmentCopy } from './copy';

/** One axis of a member's civic index, with the evidence it rests on. */
export interface MemberAxis {
  readonly key: 'alignment' | 'participation' | 'trust';
  readonly label: string;
  readonly method: string;
  /** Null when the axis has no evidence: unmeasured, never a low score. */
  readonly score: number | null;
  readonly evidence: string;
}

/**
 * A member's three axes, each with its score and the evidence under it: the
 * index prints all three, and the overall score names the ones it rests on
 * (`overallBasisOf`), from this one list.
 */
export function memberAxesOf(scores: KnessetMember['scores'], t: GovernmentCopy): readonly MemberAxis[] {
  return [
    {
      key: 'alignment',
      label: t.memberScoreAlignment,
      method: t.memberMethodAlignment,
      score: scores.alignmentScore,
      evidence: scores.matchedVotes === 0 ? t.unmeasured : t.memberEvidenceAlignment(scores.matchedVotes),
    },
    {
      key: 'participation',
      label: t.memberScoreParticipation,
      method: t.memberMethodParticipation,
      score: scores.participationScore,
      evidence:
        scores.rollCalls === 0
          ? t.unmeasured
          : t.memberEvidenceParticipation(scores.recordedVotes, scores.rollCalls),
    },
    {
      key: 'trust',
      label: t.memberScoreTrust,
      method: t.memberMethodTrust,
      score: scores.trustScore,
      evidence: scores.reviewCount === 0 ? t.unmeasured : t.memberEvidenceTrust(scores.reviewCount),
    },
  ];
}

/**
 * What a member's overall score rests on: the measured axes only. The roster
 * read renormalises the overall over these, so naming any other axis beside
 * it would claim evidence the score does not have.
 */
export const overallBasisOf = (axes: readonly MemberAxis[]): readonly MemberAxis[] =>
  axes.filter((axis) => axis.score !== null);
