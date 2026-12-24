'use client';

import { useCallback, useEffect, type RefObject } from 'react';
import type { ListenView } from '@sync/civic/press/ListenSection.copy';

/** Whether the stylesheet drives the views by scroll here: it says so as `--drive: scroll`. */
const drivesByScroll = (track: HTMLElement): boolean =>
  getComputedStyle(track).getPropertyValue('--drive').trim() === 'scroll';

const calm = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The line the zones are read against: the top of the viewport, where the held frame stands.
 * A zone reports when the line enters it, so a jump into the track (a link, a restored scroll)
 * is seen as surely as a scroll through it.
 */
const TOP_LINE: IntersectionObserverInit = { rootMargin: '0px 0px -99% 0px' };

/**
 * The views' scroll drive (docs/HOME_CANVAS_BUILD.md §4.9). Where the stylesheet turns the views
 * with the page's scroll (a scroll-driven animation on the track, behind `@supports`, wide and not
 * reduced), the track holds two zones, the scroll each view holds, and the selection follows the
 * zone the viewport's top stands in, by an IntersectionObserver: never a React update per frame.
 * The switch then scrolls to the end it names. Anywhere else the switch alone sets the view.
 * Returns what the switch calls.
 */
export function useScrollDrive(
  track: RefObject<HTMLElement | null>,
  zones: readonly [RefObject<HTMLElement | null>, RefObject<HTMLElement | null>],
  views: readonly [ListenView, ListenView],
  setView: (view: ListenView) => void
): (view: ListenView) => void {
  const [first, other] = views;
  const [firstZone, otherZone] = zones;

  useEffect(() => {
    const host = track.current;
    const held = firstZone.current;
    const after = otherZone.current;
    if (!host || !held || !after || typeof IntersectionObserver === 'undefined') return undefined;
    const watch = new IntersectionObserver((entries) => {
      if (!drivesByScroll(host)) return;
      const entered = entries.filter((entry) => entry.isIntersecting).pop();
      if (entered) setView(entered.target === held ? first : other);
    }, TOP_LINE);
    watch.observe(held);
    watch.observe(after);
    return () => watch.disconnect();
  }, [track, firstZone, otherZone, first, other, setView]);

  return useCallback(
    (view: ListenView) => {
      setView(view);
      const host = track.current;
      if (!host || !drivesByScroll(host)) return;
      const top = host.getBoundingClientRect().top + window.scrollY;
      const end = top + host.offsetHeight - window.innerHeight;
      window.scrollTo({ top: view === first ? top : end, behavior: calm() ? 'auto' : 'smooth' });
    },
    [track, first, setView]
  );
}
