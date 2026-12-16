'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import type { EmblaCarouselType } from 'embla-carousel';
import { useMotionPreferred } from '@/components/press/bento/motion';
import { nearestSnap } from '@/components/press/bento/snaps';
import { CARD_DETENTS, sidewaysWheel } from '@/components/press/sections/sidewaysWheel';
import { localeDirections, type Locale } from '@/lib/i18n';

/** The desk's reel of ballots (docs/HOME_VOTE_DESK.md §2 Reel). */
export interface DeskReel {
  /** Binds the reel's viewport. */
  readonly viewport: (node: HTMLElement | null) => void;
  /** The ballot in the middle. */
  readonly selected: number;
  /** Brings a ballot to the middle: gliding, or at once under reduced motion. */
  readonly scrollTo: (index: number) => void;
  /** One ballot along the reading direction, or back. */
  readonly move: (step: 1 | -1) => void;
}

/**
 * A reel of `count` ballots in the edition's direction. It loops once there
 * are enough ballots to ring the screen, a fling crosses as many ballots as
 * its force carries (`skipSnaps`), a sideways wheel moves one ballot a push,
 * and under reduced motion a release settles at once on the nearest ballot.
 * A press on a neighbour brings it to the middle and tells `onPick`. Embla
 * swallows the click that ends a drag before it reaches a key or a
 * neighbour, so a drag never presses and never picks.
 */
export function useDeskReel(
  locale: Locale,
  count: number,
  onPick: (index: number) => void
): DeskReel {
  const direction = localeDirections[locale];
  const still = !useMotionPreferred();
  const loop = count > 2;
  const [viewport, api] = useEmblaCarousel({
    direction,
    align: 'center',
    loop,
    skipSnaps: true,
    dragFree: false,
    containScroll: false,
  });
  const [selected, setSelected] = useState(0);
  const picked = useRef(onPick);
  picked.current = onPick;

  useEffect(() => {
    if (!api) return undefined;
    const read = (carousel: EmblaCarouselType) => setSelected(carousel.selectedScrollSnap());
    read(api);
    api.on('select', read).on('reInit', read);
    return () => {
      api.off('select', read).off('reInit', read);
    };
  }, [api]);

  useEffect(() => {
    if (!api || !still) return undefined;
    const settle = () =>
      api.scrollTo(nearestSnap(api.scrollSnapList(), api.scrollProgress(), loop), true);
    api.on('pointerUp', settle);
    return () => {
      api.off('pointerUp', settle);
    };
  }, [api, loop, still]);

  useEffect(() => {
    const root = api?.rootNode();
    if (!api || !root) return undefined;
    const onWheel = sidewaysWheel({
      ...CARD_DETENTS,
      direction,
      onStep: (forward) => (forward ? api.scrollNext(still) : api.scrollPrev(still)),
    });
    root.addEventListener('wheel', onWheel, { passive: false });
    return () => root.removeEventListener('wheel', onWheel);
  }, [api, direction, still]);

  useEffect(() => {
    if (!api) return undefined;
    const container = api.containerNode();
    const onClick = (event: MouseEvent) => {
      const slide = (event.target as Element | null)?.closest('[data-reel-slide]');
      const index = api.slideNodes().findIndex((node) => node === slide);
      if (index < 0 || index === api.selectedScrollSnap()) return;
      picked.current(index);
      api.scrollTo(index, still);
    };
    container.addEventListener('click', onClick);
    return () => container.removeEventListener('click', onClick);
  }, [api, still]);

  const scrollTo = useCallback((index: number) => api?.scrollTo(index, still), [api, still]);
  const move = useCallback(
    (step: 1 | -1) => (step > 0 ? api?.scrollNext(still) : api?.scrollPrev(still)),
    [api, still]
  );
  return { viewport, selected, scrollTo, move };
}
