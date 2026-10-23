/**
 * A booth to present with, while no ballot has landed yet (docs/LIVE_TALLY.md
 * §5).
 *
 * The opening's vote boxes move only when a ballot lands. Until residents
 * answer, every bar stands empty, which is true and cannot show what the
 * booth does. So this, on the house's demo terms (`demo-mandate.ts`):
 * reachable only by asking for it (`?demo=1`), always stamped in the same
 * eyeline as the bars, and never touching the ledger. The topics are written
 * for this file, not lifted from open ballots: invented answers on a real
 * town's open question are the misreading the stamp exists to prevent.
 *
 * The stream is a pure function of a tick: each tick casts one invented
 * ballot into one box, round the boxes, with each box's lean drifting slowly
 * over a long period, so its boundary travels left and right the way a real
 * one does when a town's mind moves.
 */

import { DEFAULT_BALLOT_OPTIONS } from '@sync/shared';
import type { TallyOption } from './tally';

/** One invented box: its place, question, options in authoring order, and how it leans. */
export interface DemoBoothVote {
  readonly id: string;
  readonly title: string;
  readonly place: string;
  /** Days from the moment the demo is printed to the box's close. */
  readonly daysLeft: number;
  readonly options: readonly TallyOption[];
  /** The share of ballots each option draws at the middle of the drift, in option order. */
  readonly lean: readonly number[];
}

const AT = '2026-10-23T08:00:00.000Z';
const options = (id: string, counts: readonly number[]): TallyOption[] =>
  DEFAULT_BALLOT_OPTIONS.map((label, index) => ({
    id: `${id}-${index}`,
    label,
    votes: counts[index] ?? 0,
    createdAt: AT,
  }));

export const DEMO_BOOTH: readonly DemoBoothVote[] = [
  {
    id: 'demo-booth-shade',
    title: 'הצללה בכל תחנות האוטובוס בעיר עד הקיץ',
    place: 'חיפה',
    daysLeft: 9,
    options: options('demo-booth-shade', [24, 19, 3]),
    lean: [0.52, 0.42, 0.06],
  },
  {
    id: 'demo-booth-library',
    title: 'פתיחת הספרייה העירונית ומרכזי הלמידה בשכונות גם בשבתות ובחגים',
    place: 'רמת גן',
    daysLeft: 4,
    options: options('demo-booth-library', [31, 33, 4]),
    lean: [0.47, 0.46, 0.07],
  },
  {
    id: 'demo-booth-parking',
    title: 'חניה בתשלום ברחובות המגורים במרכז העיר',
    place: 'באר שבע',
    daysLeft: 12,
    options: options('demo-booth-parking', [12, 14, 2]),
    lean: [0.45, 0.48, 0.07],
  },
];

/**
 * The demo's pace and drift: one ballot per tick, a lean that swings over the
 * period. The boxes start small, as a vote's first hour does, so a swing in
 * the lean shows in the bar within a minute of watching.
 */
export const DEMO_BOOTH_PACE = {
  tickMs: 900,
  /** Ticks for a lean to swing from one side of its middle and back. */
  periodTicks: 120,
  /** How far the for-against split swings from its middle, as a share. */
  swing: 0.2,
} as const;

/** A deterministic draw in [0, 1) for a tick (mulberry32 on the tick). */
const drawAt = (tick: number): number => {
  let t = (tick + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/**
 * Where a box leans at a tick: its middle lean, with the for-against split
 * swung by a sine over the period (each box out of phase with the others),
 * abstention held. Shares stay non-negative and sum to 1.
 */
export function leanAt(vote: DemoBoothVote, index: number, tick: number): number[] {
  const phase = 2 * Math.PI * (tick / DEMO_BOOTH_PACE.periodTicks + index / DEMO_BOOTH.length);
  const swing = DEMO_BOOTH_PACE.swing * Math.sin(phase);
  const [first = 0, second = 0, ...rest] = vote.lean;
  const moved = [Math.max(0, first + swing), Math.max(0, second - swing), ...rest];
  const total = moved.reduce((sum, share) => sum + share, 0);
  return moved.map((share) => share / total);
}

/** The invented ballot cast at `tick`: which box, and which of its options. */
export function demoBallotAt(tick: number): { readonly voteId: string; readonly optionId: string } {
  const index = tick % DEMO_BOOTH.length;
  const vote = DEMO_BOOTH[index];
  const lean = leanAt(vote, index, tick);
  const draw = drawAt(tick);
  let reached = 0;
  const chosen = lean.findIndex((share) => (reached += share) > draw);
  const option = vote.options[chosen < 0 ? vote.options.length - 1 : chosen];
  return { voteId: vote.id, optionId: option.id };
}
