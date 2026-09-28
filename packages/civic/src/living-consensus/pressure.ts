/**
 * How pressing an open topic is right now - the front page's running order.
 *
 * Two structural facts, each 0-1: the desk's heat and urgency (how soon the
 * ballot closes, halving every `urgencyHalfLifeHours`). Nothing that says
 * which way residents lean, and nothing about when they vote either: live
 * activity comes from ballots being cast, so it may pulse a story but never
 * reorder the page, and participation is displayed, never weighted
 * (docs/LIVING_CONSENSUS_ARCHITECTURE.md §4).
 */

import { compareVotes } from './metrics';
import { PRESSURE } from './params';
import type { SceneVote } from './domain';

const HOUR_MS = 3_600_000;
const unit = (value: number) => (Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0);

/** 1 at (or past) the close, halving every half-life before it; 0 when unknown. */
export function urgencyOf(endDate: string, now: number): number {
  const closesAt = Date.parse(endDate);
  if (!Number.isFinite(closesAt)) return 0;
  const hoursLeft = Math.max(0, (closesAt - now) / HOUR_MS);
  return Math.pow(0.5, hoursLeft / PRESSURE.urgencyHalfLifeHours);
}

export function pressureOf(vote: Pick<SceneVote, 'heat' | 'endDate'>, now: number): number {
  const { heatWeight, urgencyWeight } = PRESSURE;
  return (
    (heatWeight * unit(vote.heat / 100) + urgencyWeight * urgencyOf(vote.endDate, now)) /
    (heatWeight + urgencyWeight)
  );
}

export interface RankedVote {
  readonly vote: SceneVote;
  readonly pressure: number;
  /** 0-based position in the running order. */
  readonly rank: number;
}

/** Most pressing first; ties fall back to desk order, so the order is total. */
export function rankByPressure(votes: readonly SceneVote[], now: number): RankedVote[] {
  return votes
    .map((vote) => ({ vote, pressure: pressureOf(vote, now) }))
    .sort((a, b) => b.pressure - a.pressure || compareVotes(a.vote, b.vote))
    .map((entry, rank) => ({ ...entry, rank }));
}

/** Hours until the ballot closes, never negative; null when unknown. */
export function hoursLeft(endDate: string, now: number): number | null {
  const closesAt = Date.parse(endDate);
  return Number.isFinite(closesAt) ? Math.max(0, (closesAt - now) / HOUR_MS) : null;
}
