/**
 * What a member's overall score says it rests on.
 *
 * What breaks if this fails: the plate prints an overall score beside
 * "measured over N matched votes" when the score rests on attendance alone,
 * or names an axis that has no evidence at all.
 */

import { describe, expect, it } from 'vitest';
import type { KnessetMember } from '@sync/shared/contracts';
import { GOV_COPY } from '@/components/press/government/copy';
import { memberAxesOf, overallBasisOf } from '@/components/press/government/member-axes';

const scores = (over: Partial<KnessetMember['scores']>): KnessetMember['scores'] => ({
  alignmentScore: null,
  participationScore: null,
  trustScore: null,
  overallScore: null,
  matchedVotes: 0,
  rollCalls: 0,
  recordedVotes: 0,
  reviewCount: 0,
  ratingAverage: null,
  ...over,
});

describe('overallBasisOf', () => {
  it('rests on attendance alone when that is the only axis measured', () => {
    const axes = memberAxesOf(
      scores({ participationScore: 64, overallScore: 64, rollCalls: 78, recordedVotes: 64 }),
      GOV_COPY.en
    );
    const basis = overallBasisOf(axes);
    expect(basis.map((axis) => axis.key)).toEqual(['participation']);
    expect(GOV_COPY.en.memberPlateBasis(basis)).toBe('Rests on attendance (64 of 78 recorded votes)');
  });

  it('names every measured axis, in both editions', () => {
    const basis = overallBasisOf(
      memberAxesOf(
        scores({
          alignmentScore: 20,
          participationScore: 64,
          overallScore: 40,
          matchedVotes: 3,
          rollCalls: 78,
          recordedVotes: 64,
        }),
        GOV_COPY.he
      )
    );
    expect(GOV_COPY.he.memberPlateBasis(basis)).toBe(
      'נשען על ייצוג (3 הצבעות תואמות) ונוכחות (64 מתוך 78 הצבעות שמיות)'
    );
  });

  it('rests on nothing when no axis has evidence, so the plate prints it unmeasured', () => {
    expect(overallBasisOf(memberAxesOf(scores({}), GOV_COPY.en))).toEqual([]);
  });
});
