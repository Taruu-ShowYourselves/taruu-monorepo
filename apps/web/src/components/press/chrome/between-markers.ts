/**
 * When the home's floating app call shows (docs/HOME_CANVAS_BUILD.md §4.8):
 * between two census markers (`data-section`, home-sections.ts) - once the
 * reader is past the first and until the second comes into view - so it holds
 * whatever the composer places between them. A marker the page does not print
 * bounds nothing; with neither printed the call does not show. Pure: the
 * observer that feeds it is `useBetweenMarkers`.
 */
import type { HomeSection } from '@sync/civic/press/home-sections';

/** Where a marker stands against the viewport. */
export type MarkerPlace = 'above' | 'within' | 'below';

/**
 * What two half-plane observers say about a marker: whether any of it lies
 * above the viewport's foot (`up`: the viewport stretched up past any page),
 * and whether any of it lies below the viewport's head (`down`: stretched
 * down). Each reports the moment its edge is crossed, however far one scroll
 * jumps, so a marker never skips from below to above unseen.
 */
export interface MarkerReach {
  readonly up: boolean;
  readonly down: boolean;
}

/** A marker's place, from its reach: nothing below the head is above; nothing above the foot is below. */
export const placeOf = ({ up, down }: MarkerReach): MarkerPlace =>
  !down ? 'above' : !up ? 'below' : 'within';

/** The two bounds, by their census names. */
export interface MarkerSpan {
  readonly after: HomeSection;
  readonly until: HomeSection;
}

/** The desk's census name and the join section's: the span the spec gives the call. */
export const APP_CALL_SPAN: MarkerSpan = { after: 'opening', until: 'join' };

/** Each bound's place, null where the page prints no such marker. */
export interface MarkerPlaces {
  readonly after: MarkerPlace | null;
  readonly until: MarkerPlace | null;
}

export const NO_MARKERS: MarkerPlaces = { after: null, until: null };

/** Past the first bound, short of the second; never with neither on the page. */
export const showsBetween = ({ after, until }: MarkerPlaces): boolean =>
  (after !== null || until !== null) &&
  (after === null || after === 'above') &&
  (until === null || until === 'below');

/** The selector a census marker answers to. */
export const markerSelector = (section: HomeSection): string => `[data-section="${section}"]`;
