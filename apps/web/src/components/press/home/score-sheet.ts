import { KNESSET_SCOPE } from '@sync/shared';
import type { GovernmentCivicStats, MunicipalityCivicStats } from '@sync/shared/contracts';
import type { SignedScore } from '@/components/press/bento/parts';
import type { GovernmentCopy } from '@/components/press/government/copy';

/**
 * The house's score on the five axes its read carries (docs/HOME_SHEETS.md
 * §3.4): the overall, the two axes it rests on (representation, trust),
 * then the two that measure the public and print as context (engagement,
 * agreement). An axis with no reading is unmeasured, never a sample value.
 */
export function houseAxes(stats: GovernmentCivicStats | null, t: GovernmentCopy): SignedScore[] {
  return [
    { key: 'overall', label: t.plateLabel, score: stats?.overallScore ?? null },
    {
      key: 'representation',
      label: t.scoreRepresentation,
      score: stats?.representationScore ?? null,
    },
    { key: 'trust', label: t.scoreTrust, score: stats?.trustScore ?? null },
    { key: 'engagement', label: t.scoreEngagement, score: stats?.engagementScore ?? null },
    { key: 'agreement', label: t.scoreAgreement, score: stats?.cooperationScore ?? null },
  ];
}

/**
 * The authorities a reader looks for first: the most open topics, then the
 * most residents (an unstated count last). The Knesset is not an authority
 * here, and nothing is added to an empty read.
 */
export function busiestAuthorities(
  stats: readonly MunicipalityCivicStats[],
  count: number
): MunicipalityCivicStats[] {
  return stats
    .filter((authority) => authority.municipality !== KNESSET_SCOPE)
    .sort((a, b) => b.openTopics - a.openTopics || (b.residents ?? -1) - (a.residents ?? -1))
    .slice(0, count);
}
