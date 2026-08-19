'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from '@/hooks';

interface UseDeckStageOptions {
  /** The snapping scroll container - the IntersectionObserver root. */
  rootRef: React.RefObject<HTMLDivElement | null>;
  /** This card's position in the stream, reported back on every stage change. */
  index: number;
  onPosition: (index: number, stage: number) => void;
  /** Decks behind this card's shell. 1 (the default) means no depth to page. */
  deckCount?: number;
}

/**
 * Deck paging for a card that owns exactly one scroll stop.
 *
 * Depth used to cost scroll: a three-deck topic took three flicks to pass, so
 * reaching the fourth topic meant scrolling nine times. Readers told us that
 * was too much work for a stream they scan. Now one scroll is one topic, and
 * the depth is a tap - the deck is component state, and the only thing scroll
 * decides is which *card* the reader is on.
 *
 * The observer still watches the card's single stop, because the reader's
 * position in the edition (the masthead count, the progress rail) is a scroll
 * fact, not a state fact.
 */
export function useDeckStage({
  rootRef,
  index,
  onPosition,
  deckCount = 1,
}: UseDeckStageOptions) {
  const cardRef = useRef<HTMLElement | null>(null);
  const [stage, setStage] = useState(0);
  const reduced = useReducedMotion();

  /** Live mirrors: the observer callback must not re-subscribe per stage. */
  const stageRef = useRef(0);
  const activeRef = useRef(false);
  stageRef.current = stage;

  useEffect(() => {
    const root = rootRef.current;
    const card = cardRef.current;
    if (!root || !card) return;

    const stop = card.querySelector<HTMLElement>('[data-stop]');
    if (!stop) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          activeRef.current = entry.isIntersecting;
          if (entry.isIntersecting) {
            onPosition(index, stageRef.current);
          } else if (stageRef.current !== 0) {
            // A card scrolled past keeps no reading position: coming back to
            // it should open on its front page, not mid-ballot.
            setStage(0);
          }
        }
      },
      // A one-pixel band across the middle: exactly one card can own it.
      { root, rootMargin: '-50% 0px -50% 0px', threshold: 0 }
    );

    observer.observe(stop);
    return () => observer.disconnect();
  }, [rootRef, index, onPosition]);

  /** Open a specific deck of this card. */
  const goToStage = useCallback(
    (next: number) => {
      const clamped = Math.min(Math.max(next, 0), Math.max(deckCount - 1, 0));
      setStage(clamped);
      if (activeRef.current) onPosition(index, clamped);
    },
    [deckCount, index, onPosition]
  );

  /** Next deck of this card, or the next card once the last deck is read. */
  const advance = useCallback(() => {
    const card = cardRef.current;
    if (!card) return;

    if (stageRef.current < deckCount - 1) {
      goToStage(stageRef.current + 1);
      return;
    }

    const behavior: ScrollBehavior = reduced ? 'auto' : 'smooth';
    card.nextElementSibling
      ?.querySelector<HTMLElement>('[data-stop]')
      ?.scrollIntoView({ block: 'start', behavior });
  }, [deckCount, goToStage, reduced]);

  return { cardRef, stage, goToStage, advance };
}
