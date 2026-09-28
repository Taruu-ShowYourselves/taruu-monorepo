/**
 * What a desk is composed from (docs/REAL_TIME_DIFFUSION_UI.md §8, §11): the
 * readable site's civic reads, one scope at a time, in the states every
 * component has - loading (the region unpainted), unavailable (the copy's
 * word for it), and ready with the open ballots and the closed record. Pure
 * types; the runtime fills them, the page composes them.
 */

import type { CivicBallot } from '@sync/civic/living-consensus/ballot';
import type { ClosedRecord } from '@sync/civic/living-consensus/closed';

export type DeskState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'unavailable' }
  | {
      readonly kind: 'ready';
      readonly ballots: readonly CivicBallot[];
      /** The scope's record of closures; null when that read failed alone. */
      readonly record: ClosedRecord | null;
    };

/** Why asking the device where it is found no town. */
export type LocateFailure = 'unsupported' | 'nearby' | 'permission';

export interface Locality {
  /** The reader's own town - their standing choice - or null before they chose one. */
  readonly town: string | null;
  /** The town the device's position matched, waiting for the reader to confirm it. */
  readonly detected: string | null;
  readonly failed: LocateFailure | null;
  /** The device is being asked. */
  readonly locating: boolean;
}

export interface Desks {
  readonly locality: Locality;
  /** The town's desk; loading while no town is chosen. */
  readonly local: DeskState;
  readonly national: DeskState;
  /** The civic clock the compositions read time left against. */
  readonly now: number;
}

export const DESK_LOADING: DeskState = { kind: 'loading' };

export const NO_DESKS: Desks = {
  locality: { town: null, detected: null, failed: null, locating: false },
  local: DESK_LOADING,
  national: DESK_LOADING,
  now: 0,
};
