/**
 * A booth to present with, while no ballot has landed yet (docs/LIVE_TALLY.md
 * §5, docs/HOME_SPOTLIGHT.md §3.10).
 *
 * The opening's votes move only when a ballot lands. Until residents answer,
 * every bar stands empty and no population cut prints, which is true and
 * cannot show what the opening does. So this, on the house's demo terms
 * (`demo-mandate.ts`): reachable only by asking for it (`?demo=1`), always
 * stamped in the same eyeline as the bars, and never touching the ledger.
 * The topics are written for this file, not lifted from open ballots:
 * invented answers on a real town's open question are the misreading the
 * stamp exists to prevent.
 *
 * The stream is a pure function of a tick: each tick casts one invented
 * ballot into one vote, round the votes, with each vote's lean drifting
 * slowly over a long period, so its boundary travels left and right the way
 * a real one does when a town's mind moves. The cuts are a pure function of
 * the tally (`demoReadingAt`): they rise with it, in the floor's steps.
 */

import { DEFAULT_BALLOT_OPTIONS } from '@sync/shared';
import {
  DIMENSIONS,
  type BreakdownCell,
  type BreakdownReading,
  type DimensionId,
} from './breakdown';
import type { Tally, TallyOption } from './tally';

/**
 * How an invented vote's answers split across the invented residents
 * (`DEMO_RESIDENTS`): the share of its answers given under a consent, and
 * how far its groups lean apart, and which way (1 as the residents lean, -1
 * the other way, 0 every group alike).
 */
export interface DemoCuts {
  readonly declared: number;
  readonly tilt: number;
}

/** One invented vote: its place, question, clock, options in authoring order, and how it leans. */
export interface DemoBoothVote {
  readonly id: string;
  readonly title: string;
  readonly place: string;
  /** Days from the moment the demo is printed to the vote's close; under one, it closes today. */
  readonly daysLeft: number;
  /** Hours from its window's opening to the moment the demo is printed. */
  readonly hoursOpen: number;
  readonly options: readonly TallyOption[];
  /** The share of ballots each option draws at the middle of the drift, in option order. */
  readonly lean: readonly number[];
  /** How its cuts read (`demoReadingAt`). */
  readonly cuts: DemoCuts;
}

const AT = '2026-10-23T08:00:00.000Z';
const options = (id: string, counts: readonly number[]): TallyOption[] =>
  DEFAULT_BALLOT_OPTIONS.map((label, index) => ({
    id: `${id}-${index}`,
    label,
    votes: counts[index] ?? 0,
    createdAt: AT,
  }));

/**
 * The invented votes, most pressing first, as the spotlight ranks the
 * record's. More of them than the spotlight shows to each side of a vote
 * (`SPOTLIGHT.reach`), so both sides of the cascade print; the booth prints
 * the first of them (`BENTO_LIMITS.booth`). Each opens with enough answers
 * that its cuts print some groups and withhold others, and their clocks
 * hold a window closing within the day and one opened within it.
 */
export const DEMO_BOOTH: readonly DemoBoothVote[] = [
  {
    id: 'demo-booth-shade',
    title: 'הצללה בכל תחנות האוטובוס בעיר עד הקיץ',
    place: 'חיפה',
    daysLeft: 0.6,
    hoursOpen: 320,
    options: options('demo-booth-shade', [168, 131, 21]),
    lean: [0.52, 0.42, 0.06],
    cuts: { declared: 0.82, tilt: 1 },
  },
  {
    id: 'demo-booth-library',
    title: 'פתיחת הספרייה העירונית ומרכזי הלמידה בשכונות גם בשבתות ובחגים',
    place: 'רמת גן',
    daysLeft: 4,
    hoursOpen: 3,
    options: options('demo-booth-library', [142, 149, 17]),
    lean: [0.47, 0.46, 0.07],
    cuts: { declared: 0.76, tilt: -1 },
  },
  {
    id: 'demo-booth-parking',
    title: 'חניה בתשלום ברחובות המגורים במרכז העיר',
    place: 'באר שבע',
    daysLeft: 12,
    hoursOpen: 70,
    options: options('demo-booth-parking', [96, 104, 12]),
    lean: [0.45, 0.48, 0.07],
    cuts: { declared: 0.71, tilt: 0.6 },
  },
  {
    id: 'demo-booth-rent',
    title: 'הצעת חוק להגבלת עליית שכר הדירה בחידוש חוזה',
    place: 'כנסת ישראל',
    daysLeft: 1.4,
    hoursOpen: 230,
    options: options('demo-booth-rent', [214, 88, 19]),
    lean: [0.64, 0.3, 0.06],
    cuts: { declared: 0.8, tilt: 1 },
  },
  {
    id: 'demo-booth-trees',
    title: 'נטיעת עצים לאורך השדרות והרחובות הראשיים',
    place: 'פתח תקווה',
    daysLeft: 7,
    hoursOpen: 11,
    options: options('demo-booth-trees', [131, 37, 9]),
    lean: [0.72, 0.22, 0.06],
    cuts: { declared: 0.78, tilt: -0.5 },
  },
  {
    id: 'demo-booth-pool',
    title: 'הארכת שעות הפתיחה של הבריכה העירונית בחודשי הקיץ',
    place: 'אשדוד',
    daysLeft: 9,
    hoursOpen: 140,
    options: options('demo-booth-pool', [77, 69, 8]),
    lean: [0.5, 0.44, 0.06],
    cuts: { declared: 0.74, tilt: 0.8 },
  },
];

/** Whether an id is one of the demo's invented votes, never the record's. */
export const isDemoBoothId = (id: string): boolean => DEMO_BOOTH.some((vote) => vote.id === id);

/**
 * The demo's pace, drift and cuts: one ballot per tick, a lean that swings
 * over the period, and the floor its invented cuts release in steps of. The
 * floor is the demo's own, an invented reading's setting, never the
 * record's (`breakdown_release_floor()`).
 */
export const DEMO_BOOTH_PACE = {
  tickMs: 900,
  /** Ticks for a lean to swing from one side of its middle and back. */
  periodTicks: 120,
  /** How far the for-against split swings from its middle, as a share. */
  swing: 0.2,
  /** No invented group prints smaller, and none moves by less. */
  floor: 10,
} as const;

/**
 * How a set of invented votes drifts: how many share the cycle (each one out
 * of phase with the others), the ticks of one swing and back, and how far
 * the for-against split swings from its middle.
 */
export interface DemoCycle {
  readonly size: number;
  readonly periodTicks: number;
  readonly swing: number;
}

const BOOTH_CYCLE: DemoCycle = {
  size: DEMO_BOOTH.length,
  periodTicks: DEMO_BOOTH_PACE.periodTicks,
  swing: DEMO_BOOTH_PACE.swing,
};

/** A deterministic draw in [0, 1) for a tick (mulberry32 on the tick). */
export const drawAt = (tick: number): number => {
  let t = (tick + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/**
 * Where a vote leans at a tick: its middle lean, with the for-against split
 * swung by a sine over the period (each vote out of phase with the others),
 * abstention held. Shares stay non-negative and sum to 1.
 */
export function leanAt(
  vote: Pick<DemoBoothVote, 'lean'>,
  index: number,
  tick: number,
  cycle: DemoCycle = BOOTH_CYCLE
): number[] {
  const phase = 2 * Math.PI * (tick / cycle.periodTicks + index / cycle.size);
  const swing = cycle.swing * Math.sin(phase);
  const [first = 0, second = 0, ...rest] = vote.lean;
  const moved = [Math.max(0, first + swing), Math.max(0, second - swing), ...rest];
  const total = moved.reduce((sum, share) => sum + share, 0);
  return moved.map((share) => share / total);
}

/** The invented ballot cast at `tick`: which vote, and which of its options. */
export function demoBallotAt(tick: number): { readonly voteId: string; readonly optionId: string } {
  const index = tick % DEMO_BOOTH.length;
  const vote = DEMO_BOOTH[index];
  const lean = leanAt(vote, index, tick);
  const option = vote.options[pickAt(lean, drawAt(tick))];
  return { voteId: vote.id, optionId: option.id };
}

/** The index a draw in [0, 1) lands on among shares summing to 1; the last when it runs past. */
export function pickAt(shares: readonly number[], draw: number): number {
  let reached = 0;
  const chosen = shares.findIndex((share) => (reached += share) > draw);
  return chosen < 0 ? shares.length - 1 : chosen;
}

/* ---- the invented cuts ---------------------------------------------------- */

/** One value of a dimension among the invented residents. */
export interface DemoGroup {
  /** Its share of the answers given under a consent. */
  readonly share: number;
  /** How far it leans to the first option and from the second, as a share of its answers. */
  readonly lean: number;
}

/**
 * The invented residents the demo's cuts split by: each dimension's values
 * in the table's order (`DIMENSIONS`), each with its share and its lean.
 * Written for this file, never read from a survey or the record.
 */
export const DEMO_RESIDENTS: Readonly<Record<DimensionId, readonly DemoGroup[]>> = {
  gender: [
    { share: 0.52, lean: 0.06 },
    { share: 0.48, lean: -0.06 },
  ],
  community: [
    { share: 0.74, lean: 0.08 },
    { share: 0.2, lean: -0.24 },
    { share: 0.02, lean: 0 },
    { share: 0.04, lean: 0 },
  ],
  camp: [
    { share: 0.42, lean: 0.28 },
    { share: 0.33, lean: 0 },
    { share: 0.25, lean: -0.34 },
  ],
  religiosity: [
    { share: 0.11, lean: 0.2 },
    { share: 0.12, lean: 0.14 },
    { share: 0.3, lean: 0 },
    { share: 0.47, lean: -0.14 },
  ],
  age: [
    { share: 0.13, lean: -0.22 },
    { share: 0.2, lean: -0.1 },
    { share: 0.2, lean: 0 },
    { share: 0.17, lean: 0.06 },
    { share: 0.14, lean: 0.12 },
    { share: 0.16, lean: 0.2 },
  ],
};

/** An option's pull on a group's lean: the first option toward it, the second away, the rest neither. */
const pullOf = (position: number): number => (position === 0 ? 1 : position === 1 ? -1 : 0);

/**
 * How the answers of the option at `position` spread over a dimension's
 * invented groups: each group's share, leaning by the vote's tilt toward the
 * first option and away from the second. Shares sum to 1, in the table's order.
 */
export function groupSharesOf(dimension: DimensionId, position: number, tilt: number): number[] {
  const weights = DEMO_RESIDENTS[dimension].map(
    (group) => group.share * (1 + group.lean * tilt * pullOf(position))
  );
  const whole = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map((weight) => (whole > 0 ? weight / whole : 0));
}

/** A count as the database releases it: whole steps of the floor, so none is smaller or moves by less. */
const releasedOf = (count: number, floor: number): number => Math.floor(count / floor) * floor;

/**
 * An invented vote's cuts at its tally (docs/HOME_SPOTLIGHT.md §3.10): each
 * option's answers, the declared share of them, split across each
 * dimension's values by the residents' shares, each group leaning by the
 * vote's tilt; then released in the demo floor's steps, as the database
 * releases real counters. A cell under the floor is not released, so a
 * small group's row is withheld, and `breakdownOf` prints the reading
 * exactly as it prints a real one. Pure: no clock, no request.
 */
export function demoReadingAt(vote: Pick<DemoBoothVote, 'cuts'>, tally: Tally): BreakdownReading {
  const floor = DEMO_BOOTH_PACE.floor;
  const cells = DIMENSIONS.flatMap((dimension) =>
    tally.segments.flatMap((segment): BreakdownCell[] => {
      const shares = groupSharesOf(dimension.id, segment.position, vote.cuts.tilt);
      return dimension.values.flatMap((value, at) => {
        const share = shares[at] ?? 0;
        const released = releasedOf(Math.floor(segment.votes * vote.cuts.declared * share), floor);
        return released > 0
          ? [{ dimension: dimension.id, value, optionId: segment.id, released }]
          : [];
      });
    })
  );
  return { floor, ballots: tally.total, cells };
}
