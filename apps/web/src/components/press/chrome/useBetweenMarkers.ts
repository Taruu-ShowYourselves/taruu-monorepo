'use client';

import { useEffect, useState } from 'react';
import {
  markerSelector,
  placeOf,
  showsBetween,
  type MarkerPlaces,
  type MarkerReach,
  type MarkerSpan,
} from './between-markers';

type Bound = keyof MarkerPlaces;
type Edge = keyof MarkerReach;

/**
 * The viewport stretched past any page's length, one way (as a share of the
 * viewport's height): an observer on it reports when a marker crosses the
 * viewport's other edge, and nothing else.
 */
const PAST_ANY_PAGE = '100000%';
const HALF_PLANES: Readonly<Record<Edge, string>> = {
  up: `${PAST_ANY_PAGE} 0px 0px 0px`,
  down: `0px 0px ${PAST_ANY_PAGE} 0px`,
};
const EDGES = Object.keys(HALF_PLANES) as Edge[];
const BOUNDS: readonly Bound[] = ['after', 'until'];

/**
 * Whether the reader is between the span's two census markers
 * (between-markers.ts). Two IntersectionObservers, one per half-plane,
 * report a marker the moment it crosses the viewport's head or foot, never
 * per scroll frame, and however far a scroll or a link jumps; a
 * MutationObserver takes the markers up as the page's pieces stream in or
 * mark themselves, since a piece waiting on its reads prints its marker late.
 * Off the server, and on the first client render, the answer is no.
 */
export function useBetweenMarkers({ after, until }: MarkerSpan): boolean {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const selectors: Readonly<Record<Bound, string>> = {
      after: markerSelector(after),
      until: markerSelector(until),
    };
    const held: Record<Bound, Element | null> = { after: null, until: null };
    // Each held marker's reach, edge by edge, once its first entries land.
    const reach = new Map<Element, Partial<Record<Edge, boolean>>>();

    const placeOfBound = (bound: Bound): MarkerPlaces[Bound] | undefined => {
      const element = held[bound];
      if (element === null) return null;
      const known = reach.get(element);
      return known?.up === undefined || known.down === undefined
        ? undefined
        : placeOf({ up: known.up, down: known.down });
    };

    const decide = () => {
      const after = placeOfBound('after');
      const until = placeOfBound('until');
      // A marker just taken up has no place until both its entries land.
      setShown(after !== undefined && until !== undefined && showsBetween({ after, until }));
    };

    const observers = Object.fromEntries(
      EDGES.map((edge) => [
        edge,
        new IntersectionObserver(
          (entries) => {
            entries.forEach((entry) => {
              const known = reach.get(entry.target);
              if (known) known[edge] = entry.isIntersecting;
            });
            decide();
          },
          { rootMargin: HALF_PLANES[edge] }
        ),
      ])
    ) as Record<Edge, IntersectionObserver>;

    /** Takes up each marker the page prints now; lets go of one it no longer prints. */
    const bind = () => {
      BOUNDS.forEach((bound) => {
        const element = document.querySelector(selectors[bound]);
        const previous = held[bound];
        if (element === previous) return;
        if (previous) {
          EDGES.forEach((edge) => observers[edge].unobserve(previous));
          reach.delete(previous);
        }
        held[bound] = element;
        if (element) {
          reach.set(element, {});
          EDGES.forEach((edge) => observers[edge].observe(element));
        }
      });
      decide();
    };

    bind();
    const mutations = new MutationObserver(bind);
    mutations.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-section'],
    });
    return () => {
      mutations.disconnect();
      EDGES.forEach((edge) => observers[edge].disconnect());
    };
  }, [after, until]);

  return shown;
}
