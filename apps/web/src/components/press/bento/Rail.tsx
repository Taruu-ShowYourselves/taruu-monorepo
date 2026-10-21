'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import type { EmblaCarouselType } from 'embla-carousel';
import { CARD_DETENTS, sidewaysWheel } from '@/components/press/sections/sidewaysWheel';
import { localeDirections, type Locale } from '@/lib/i18n';
import { useMotionPreferred } from './motion';
import { Arrow } from './parts';
import { nearestSnap } from './snaps';
import { pillClass } from './type';
import styles from './Bento.module.css';

/**
 * A rail (docs/HOME_SHEETS.md §3.6): one row of cards dragged sideways and
 * bounded by its tile, the last card cut at the tile's edge as the sign that
 * there is more; `drag` for large cards, `mid` for mid ones. It runs on the
 * desk's Embla and reads the wheel at the desk's card detents, but it is one
 * row, not the desk's river, and no card on it takes the pointer.
 */
export type RailSize = 'drag' | 'mid';

/** One card on a rail, keyed by what it shows, so a reorder moves the card. */
export interface RailItem {
  readonly key: string;
  readonly node: ReactNode;
}

/** A rail's carousel, shared by the rail and the keys that steer it. */
export interface RailHandle {
  /** Binds the rail's viewport. */
  readonly viewport: (node: HTMLElement | null) => void;
  readonly api: EmblaCarouselType | undefined;
  readonly direction: 'rtl' | 'ltr';
  /** The reader asked for less motion: every move jumps and nothing glides. */
  readonly still: boolean;
  readonly canPrevious: boolean;
  readonly canNext: boolean;
  readonly previous: () => void;
  readonly next: () => void;
}

/** The snap that shows a card: Embla groups the cards a trimmed end shows at once. */
const snapOf = (api: EmblaCarouselType, card: number): number =>
  Math.max(
    0,
    api.internalEngine().slideRegistry.findIndex((group) => group.includes(card))
  );

/** A card takes the focus at its first control; the viewport never scrolls for it. */
const focusCard = (card: HTMLElement) =>
  card
    .querySelector<HTMLElement>('a[href], button:not([disabled]), [tabindex="0"]')
    ?.focus({ preventScroll: true });

const keyOf = (node: Element | null): string | null =>
  node?.closest<HTMLElement>('[data-rail-key]')?.dataset.railKey ?? null;

/** Whether a card shows whole inside its rail's viewport. */
const shownWhole = (card: HTMLElement, viewport: HTMLElement): boolean => {
  const own = card.getBoundingClientRect();
  const view = viewport.getBoundingClientRect();
  return own.left >= view.left - 0.5 && own.right <= view.right + 0.5;
};

/** A rail's carousel, in the edition's direction. */
export function useRail(locale: Locale): RailHandle {
  const direction = localeDirections[locale];
  const still = !useMotionPreferred();
  const [viewport, api] = useEmblaCarousel({
    direction,
    align: 'start',
    containScroll: 'trimSnaps',
    skipSnaps: false,
    dragFree: false,
  });
  const [edges, setEdges] = useState({ canPrevious: false, canNext: false });

  useEffect(() => {
    if (!api) return undefined;
    const read = () => setEdges({ canPrevious: api.canScrollPrev(), canNext: api.canScrollNext() });
    read();
    api.on('select', read).on('reInit', read);
    return () => {
      api.off('select', read).off('reInit', read);
    };
  }, [api]);

  /* Still, a release settles on the card nearest where the track is painted,
     at once: Embla would otherwise throw it on with the drag's force. */
  useEffect(() => {
    if (!api || !still) return undefined;
    const settle = () =>
      api.scrollTo(nearestSnap(api.scrollSnapList(), api.scrollProgress(), false), true);
    api.on('pointerUp', settle);
    return () => {
      api.off('pointerUp', settle);
    };
  }, [api, still]);

  /* A sideways push moves one card; a vertical wheel is the page's. */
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

  const previous = useCallback(() => api?.scrollPrev(still), [api, still]);
  const next = useCallback(() => api?.scrollNext(still), [api, still]);
  return { viewport, api, direction, still, ...edges, previous, next };
}

interface RailProps {
  readonly rail: RailHandle;
  readonly size: RailSize;
  /** The rail's accessible name. */
  readonly label: string;
  readonly items: readonly RailItem[];
}

/**
 * The rail itself. The arrow keys move the focus one card along the line
 * (Home and End to its ends), and Tab reaches each card's control, Embla
 * bringing it into view. A new reading or a reorder keeps the focus on the
 * card that held it, by its key, and keeps that card in view wherever the
 * order moved it; a rail the focus is not in never takes it.
 */
export function Rail({ rail, size, label, items }: RailProps) {
  const track = useRef<HTMLOListElement>(null);
  /* Read while rendering, before the commit moves the cards: the card that
     holds the focus now, if the focus is in this rail at all. */
  const holder = useRef<string | null>(null);
  holder.current =
    typeof document !== 'undefined' && track.current?.contains(document.activeElement)
      ? keyOf(document.activeElement)
      : null;
  const order = items.map((item) => item.key).join('\n');

  useLayoutEffect(() => {
    const root = track.current;
    const key = holder.current;
    const api = rail.api;
    if (!root || key === null) return undefined;
    const cards = [...root.children] as HTMLElement[];
    const at = cards.findIndex((card) => card.dataset.railKey === key);
    const card = cards[at];
    if (!card) return undefined;
    if (!root.contains(document.activeElement)) focusCard(card);
    if (!api) return undefined;
    /* The card may keep the focus and still move out of view: follow it,
       now and once more when Embla has re-read the moved cards. */
    const follow = () => {
      if (!shownWhole(card, api.rootNode())) api.scrollTo(snapOf(api, at), true);
    };
    const settled = () => {
      api.off('reInit', settled);
      follow();
    };
    follow();
    api.on('reInit', settled);
    return () => {
      api.off('reInit', settled);
    };
  }, [order, rail.api]);

  const onKeyDown = (event: KeyboardEvent<HTMLOListElement>) => {
    const forward = rail.direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    const back = rail.direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
    if (![forward, back, 'Home', 'End'].includes(event.key)) return;
    const cards = [...event.currentTarget.children] as HTMLElement[];
    const at = cards.findIndex((card) => card.contains(event.target as Node));
    if (at < 0) return;
    event.preventDefault();
    const to =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? cards.length - 1
          : Math.min(Math.max(at + (event.key === forward ? 1 : -1), 0), cards.length - 1);
    if (to === at) return;
    focusCard(cards[to] as HTMLElement);
    if (rail.api) rail.api.scrollTo(snapOf(rail.api, to), rail.still);
  };

  return (
    <div className={styles.rail} data-size={size} role="region" aria-label={label}>
      <div className={styles.railViewport} ref={rail.viewport}>
        <ol ref={track} className={styles.railTrack} onKeyDown={onKeyDown}>
          {items.map((item) => (
            <li key={item.key} className={styles.railCard} data-rail-key={item.key}>
              {item.node}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

interface RailKeysProps {
  readonly rail: RailHandle;
  readonly previous: string;
  readonly next: string;
  /** Set between the keys: what the rail holds. */
  readonly children?: ReactNode;
}

/**
 * A rail's keys: one card back, one on, the arrows pointing the way the line
 * reads. A key keeps the focus, so it can be pressed again (the APG
 * carousel's rule); one that reaches its end hands the focus to the other,
 * so the keyboard never loses its place.
 */
export function RailKeys({ rail, previous, next, children }: RailKeysProps) {
  const back = useRef<HTMLButtonElement>(null);
  const on = useRef<HTMLButtonElement>(null);
  /* Read while rendering, before the commit disables a key: which one holds the focus. */
  const held = useRef<'back' | 'on' | null>(null);
  held.current =
    typeof document === 'undefined'
      ? null
      : document.activeElement === back.current
        ? 'back'
        : document.activeElement === on.current
          ? 'on'
          : null;
  useLayoutEffect(() => {
    if (held.current === 'back' && !rail.canPrevious) on.current?.focus();
    if (held.current === 'on' && !rail.canNext) back.current?.focus();
  }, [rail.canPrevious, rail.canNext]);

  return (
    <div className={styles.railKeys}>
      <button
        ref={back}
        type="button"
        className={pillClass}
        aria-label={previous}
        disabled={!rail.canPrevious}
        onClick={rail.previous}
      >
        <Arrow className={styles.railBack} />
      </button>
      {children}
      <button
        ref={on}
        type="button"
        className={pillClass}
        aria-label={next}
        disabled={!rail.canNext}
        onClick={rail.next}
      >
        <Arrow />
      </button>
    </div>
  );
}
