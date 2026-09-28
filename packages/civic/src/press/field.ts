/**
 * The civic field behind the opening and the score chapter: where each
 * reading, plate, dust mark and score card hangs, at what depth, drawn with
 * which instrument. One table for the readable site (CinematicIntro,
 * BeatStages) and the diffusion canvas; the positions are the ones
 * CinematicIntro.module.css pins (`.ledgerMetric:nth-child(n)`), stated here
 * so a second surface prints the same field.
 */

import type { LedgerMarkKind } from './ledger-marks';

/** A place in the field: a share of its width from the start or end edge, of its height from the top or bottom. */
export interface FieldSlot {
  readonly x: number;
  readonly from: 'start' | 'end';
  readonly y: number;
  readonly edge: 'top' | 'bottom';
  /** 0 far, 1 near: scale, blur and opacity follow it. */
  readonly depth: number;
}

/** The eight readings, in the order the field prints them, each with its own instrument. */
export const LEDGER_METRICS = [
  { key: 'municipalities', kind: 'dots', depth: 0.6 },
  { key: 'knessetTopics', kind: 'bars', depth: 0.92 },
  { key: 'municipalTopics', kind: 'tally', depth: 0.75 },
  { key: 'facebookGroups', kind: 'ring', depth: 0.35 },
  { key: 'facebookPosts', kind: 'hatch', depth: 1 },
  { key: 'peopleInvolved', kind: 'trace', depth: 0.45 },
  { key: 'bestCity', kind: 'plate', depth: 0.7 },
  { key: 'pressingKnesset', kind: 'plate', depth: 0.55 },
] as const satisfies readonly { key: string; kind: LedgerMarkKind; depth: number }[];
export type LedgerMetricKey = (typeof LEDGER_METRICS)[number]['key'];

/** Where each reading is pinned (CinematicIntro.module.css `.ledgerMetric:nth-child(1..8)`). */
export const METRIC_SLOTS: readonly FieldSlot[] = [
  { x: 0.06, from: 'start', y: 0.15, edge: 'top', depth: 0.6 },
  { x: 0.09, from: 'end', y: 0.08, edge: 'top', depth: 0.92 },
  { x: 0.15, from: 'start', y: 0.36, edge: 'top', depth: 0.75 },
  { x: 0.03, from: 'start', y: 0.58, edge: 'top', depth: 0.35 },
  { x: 0.07, from: 'end', y: 0.17, edge: 'bottom', depth: 1 },
  { x: 0.04, from: 'end', y: 0.33, edge: 'top', depth: 0.45 },
  { x: 0.24, from: 'end', y: 0.09, edge: 'bottom', depth: 0.7 },
  { x: 0.13, from: 'start', y: 0.13, edge: 'bottom', depth: 0.55 },
];

/** The dust: town names from the map, far back. */
export const DUST_SLOTS: readonly FieldSlot[] = [
  { x: 0.16, from: 'start', y: 0.09, edge: 'top', depth: 0.3 },
  { x: 0.42, from: 'start', y: 0.05, edge: 'top', depth: 0.2 },
  { x: 0.68, from: 'start', y: 0.1, edge: 'top', depth: 0.35 },
  { x: 0.86, from: 'start', y: 0.21, edge: 'top', depth: 0.25 },
  { x: 0.07, from: 'start', y: 0.44, edge: 'top', depth: 0.2 },
  { x: 0.91, from: 'start', y: 0.48, edge: 'top', depth: 0.3 },
  { x: 0.12, from: 'start', y: 0.7, edge: 'top', depth: 0.25 },
  { x: 0.82, from: 'start', y: 0.68, edge: 'top', depth: 0.2 },
  { x: 0.3, from: 'start', y: 0.84, edge: 'top', depth: 0.3 },
  { x: 0.6, from: 'start', y: 0.86, edge: 'top', depth: 0.25 },
];

export type MotifKind = 'map' | 'ballot' | 'statute' | 'ledger';

/** The four plates of the argument, farthest back. */
export const MOTIF_PLATES: readonly (FieldSlot & { readonly kind: MotifKind })[] = [
  { kind: 'map', x: 0.21, from: 'start', y: 0.25, edge: 'top', depth: 0.28 },
  { kind: 'ballot', x: 0.62, from: 'start', y: 0.13, edge: 'top', depth: 0.42 },
  { kind: 'statute', x: 0.26, from: 'start', y: 0.7, edge: 'top', depth: 0.34 },
  { kind: 'ledger', x: 0.58, from: 'start', y: 0.56, edge: 'top', depth: 0.24 },
];

/** Where the score chapter's cards hang, clear of the centred column. */
export const CARD_SLOTS: readonly FieldSlot[] = [
  { x: 0.03, from: 'start', y: 0.1, edge: 'top', depth: 0.9 },
  { x: 0.7, from: 'start', y: 0.08, edge: 'top', depth: 0.55 },
  { x: 0.74, from: 'start', y: 0.46, edge: 'top', depth: 0.95 },
  { x: 0.02, from: 'start', y: 0.52, edge: 'top', depth: 0.45 },
  { x: 0.1, from: 'start', y: 0.78, edge: 'top', depth: 0.72 },
  { x: 0.64, from: 'start', y: 0.76, edge: 'top', depth: 0.5 },
];

/** Each card's instrument, one kind per slot, never repeated. */
export const CARD_MARKS: readonly LedgerMarkKind[] = ['ring', 'bars', 'dots', 'tally', 'trace', 'hatch'];

/**
 * Demonstration scores for a ledger too young to have measured any: fixed,
 * plausible, always stamped on the face of the card, never written anywhere.
 * The government reads critical and the towns mixed because that is the shape
 * a real reading would take.
 */
export const DEMO_GOV = { overall: -38, representation: -52, engagement: 21 } as const;
export const DEMO_AUTHORITIES = [
  { municipality: 'בת ים', score: 34, openTopics: 46 },
  { municipality: 'חיפה', score: 27, openTopics: 21 },
  { municipality: 'עכו', score: -18, openTopics: 27 },
] as const;
