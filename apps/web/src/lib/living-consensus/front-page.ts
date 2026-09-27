/**
 * The front page: a running order (`rankByPressure`) set as a newspaper.
 *
 * Three compositions over the same order, each a pure function - geometry is
 * CSS grid, not computed here. A composition says which stories run, at
 * which weight, in which block; the component prints them.
 *
 *   broadsheet  lead · features · briefs rail · index below the fold
 *   columns     one column per closing horizon (today · this week · later)
 *   collage     headlines only, type step halving with rank
 */

import { FRONT } from './params';
import { hoursLeft, type RankedVote } from './pressure';

export const FRONT_VARIANTS = ['broadsheet', 'columns', 'collage'] as const;
export type FrontVariant = (typeof FRONT_VARIANTS)[number];

export const isFrontVariant = (value: string): value is FrontVariant =>
  (FRONT_VARIANTS as readonly string[]).includes(value);

export type StoryWeight = 'lead' | 'feature' | 'brief' | 'index';

export interface Story extends RankedVote {
  readonly weight: StoryWeight;
  /** Collage type step, 0 = largest; 0 elsewhere. */
  readonly step: number;
}

export type BlockKey =
  | 'lead'
  | 'features'
  | 'briefs'
  | 'index'
  | 'today'
  | 'week'
  | 'later'
  | 'collage';

export interface Block {
  readonly key: BlockKey;
  readonly stories: readonly Story[];
}

export interface FrontPage {
  readonly variant: FrontVariant;
  readonly blocks: readonly Block[];
}

const story = (ranked: RankedVote, weight: StoryWeight, step = 0): Story => ({
  ...ranked,
  weight,
  step,
});

export function composeBroadsheet(ranked: readonly RankedVote[]): FrontPage {
  const { leads, features, briefs } = FRONT.broadsheet;
  const cut = (from: number, to: number, weight: StoryWeight) =>
    ranked.slice(from, to).map((entry) => story(entry, weight));
  const f = leads + features;
  const b = f + briefs;
  return {
    variant: 'broadsheet',
    blocks: [
      { key: 'lead', stories: cut(0, leads, 'lead') },
      { key: 'features', stories: cut(leads, f, 'feature') },
      { key: 'briefs', stories: cut(f, b, 'brief') },
      { key: 'index', stories: cut(b, ranked.length, 'index') },
    ],
  };
}

const HORIZON_KEYS = ['today', 'week', 'later'] as const;

/** The closing horizon a ballot falls under. */
export function horizonOf(endDate: string, now: number): (typeof HORIZON_KEYS)[number] {
  const hours = hoursLeft(endDate, now);
  const index =
    hours === null ? -1 : FRONT.columnHorizonsHours.findIndex((limit) => hours <= limit);
  return HORIZON_KEYS[index === -1 ? HORIZON_KEYS.length - 1 : index];
}

export function composeColumns(ranked: readonly RankedVote[], now: number): FrontPage {
  return {
    variant: 'columns',
    blocks: HORIZON_KEYS.map((key) => {
      const members = ranked.filter((entry) => horizonOf(entry.vote.endDate, now) === key);
      return {
        key,
        stories: members.map((entry, i) =>
          story(entry, i === 0 ? 'feature' : i < FRONT.columnStories ? 'brief' : 'index')
        ),
      };
    }),
  };
}

/** Collage type step for a rank: step k holds 2^k stories (1, 2, 4, 8, ...). */
export function collageStep(rank: number): number {
  return Math.min(FRONT.collageSteps - 1, Math.floor(Math.log2(rank + 1)));
}

export function composeCollage(ranked: readonly RankedVote[]): FrontPage {
  return {
    variant: 'collage',
    blocks: [
      {
        key: 'collage',
        stories: ranked
          .slice(0, FRONT.collageMax)
          .map((entry) => story(entry, 'feature', collageStep(entry.rank))),
      },
      {
        key: 'index',
        stories: ranked.slice(FRONT.collageMax).map((entry) => story(entry, 'index')),
      },
    ],
  };
}

export function composeFrontPage(
  variant: FrontVariant,
  ranked: readonly RankedVote[],
  now: number
): FrontPage {
  switch (variant) {
    case 'broadsheet':
      return composeBroadsheet(ranked);
    case 'columns':
      return composeColumns(ranked, now);
    case 'collage':
      return composeCollage(ranked);
  }
}
