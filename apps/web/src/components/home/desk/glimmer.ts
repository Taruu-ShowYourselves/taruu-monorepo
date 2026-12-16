/**
 * The glimmer (docs/HOME_VOTE_DESK.md §2, The hero is live): the site's
 * ledger shimmer (`SHIMMER`, ledger-marks) on a live instrument. The table
 * owns the pattern and the trough; the loop is the motion tokens' when the
 * Uxy layer is loaded, the table's own until then (Glimmer.module.css).
 * Pure: the server and the browser print the same vars.
 */
import type { CSSProperties } from 'react';
import {
  SHIMMER,
  cascadeDelayMs,
  strokeGroup,
  type LedgerMarkKind,
} from '@sync/civic/press/ledger-marks';

/** A phase as printed: four places, far under a frame of any loop. */
const at = (value: number): number => Math.round(value * 1e4) / 1e4;

/** On the instrument: the table's loop and trough, read by every stroke in it. */
export const GLIMMER_VARS = {
  '--glimmer-loop': `${SHIMMER.ms}ms`,
  '--glimmer-trough': SHIMMER.trough.opacity,
} as CSSProperties;

/**
 * A stroke's start, as a share of the loop: its cascade delay in the
 * table over the table's loop, so the pattern holds whatever loop plays it.
 */
export const glimmerPhase = (kind: LedgerMarkKind, index: number): number =>
  at(cascadeDelayMs(SHIMMER.cascade, strokeGroup(kind, index)) / SHIMMER.ms);
