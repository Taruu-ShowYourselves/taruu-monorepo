/**
 * What the home's score sheet prints (docs/HOME_SHEETS.md §3.4).
 *
 * What breaks if this fails: the sheet prints a sample value where the house
 * has no reading, prints a measured zero as unmeasured, names a town the
 * read never returned, or ranks the Knesset among the authorities.
 */

import { describe, expect, it } from 'vitest';
import { KNESSET_SCOPE } from '@sync/shared';
import type { GovernmentCivicStats, MunicipalityCivicStats } from '@sync/shared/contracts';
import { GOV_COPY } from '@/components/press/government/copy';
import { busiestAuthorities, houseAxes } from '@/components/press/home/score-sheet';

const t = GOV_COPY.en;

const house = (over: Partial<GovernmentCivicStats>): GovernmentCivicStats => ({
  knessetNum: 25,
  members: 120,
  factions: 10,
  openTopics: 0,
  decidedTopics: 0,
  ballotsCounted: 0,
  platformUsers: 3,
  activeParticipants: 0,
  matchedItems: 0,
  agreedItems: 0,
  representationScore: null,
  engagementScore: null,
  cooperationScore: null,
  trustScore: null,
  overallScore: null,
  ...over,
});

const town = (
  municipality: string,
  over: Partial<MunicipalityCivicStats> = {}
): MunicipalityCivicStats => ({
  municipality,
  kind: 'municipality',
  residents: null,
  platformUsers: 0,
  activeParticipants: 0,
  openTopics: 0,
  engagementScore: null,
  cooperationScore: null,
  satisfactionScore: null,
  overallScore: null,
  ...over,
});

describe('houseAxes', () => {
  it('prints the overall, the two axes it rests on, then the public context, each as read', () => {
    const axes = houseAxes(house({ engagementScore: -100, trustScore: 0 }), t);
    expect(axes.map((axis) => [axis.key, axis.score])).toEqual([
      ['overall', null],
      ['representation', null],
      ['trust', 0],
      ['engagement', -100],
      ['agreement', null],
    ]);
    expect(axes.map((axis) => axis.label)).toEqual([
      t.plateLabel,
      t.scoreRepresentation,
      t.scoreTrust,
      t.scoreEngagement,
      t.scoreAgreement,
    ]);
  });

  it('is unmeasured on every axis before the first reading, never a sample value', () => {
    expect(houseAxes(null, t).every((axis) => axis.score === null)).toBe(true);
  });
});

describe('busiestAuthorities', () => {
  it('ranks by open topics, then by residents, an unstated count last', () => {
    const ranked = busiestAuthorities(
      [
        town('א', { residents: 900 }),
        town('ב', { openTopics: 2, residents: 10 }),
        town('ג'),
        town('ד', { residents: 50_000 }),
      ],
      3
    );
    expect(ranked.map((authority) => authority.municipality)).toEqual(['ב', 'ד', 'א']);
  });

  it('never ranks the Knesset, and adds nothing to an empty read', () => {
    expect(busiestAuthorities([town(KNESSET_SCOPE, { openTopics: 9 })], 3)).toEqual([]);
    expect(busiestAuthorities([], 3)).toEqual([]);
  });
});
