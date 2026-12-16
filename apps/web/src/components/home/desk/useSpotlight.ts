'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import { press } from '@sync/design-tokens';
import { useMotionPreferred } from '@/components/press/bento/motion';
import { CARD_DETENTS, sidewaysWheel } from '@/components/press/sections/sidewaysWheel';
import {
  frameAt,
  framesFor,
  ringDistance,
  ringIndex,
  settleAt,
  speedOf,
  type PointerSample,
  type SpotlightFrames,
} from './spotlight';

/** Travel below this is a press or a wobble, never a drag, in CSS px. */
const DRAG_PX = 48;
/** Pointer readings a drag keeps: enough for its newest speed. */
const DRAG_SAMPLES = 32;
/** The glide to a settled step: the press reveal, eased out. */
const GLIDE_MS = press.motion.durationRevealMs;
const easeOut = (t: number): number => 1 - (1 - t) ** 3;

interface Drag {
  readonly x0: number;
  readonly from: number;
  readonly samples: PointerSample[];
  held: boolean;
}

/** The spotlight row's handlers, spread on its element. */
export interface SpotlightHandlers {
  readonly onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
  readonly onPointerMove: (event: PointerEvent<HTMLDivElement>) => void;
  readonly onPointerUp: (event: PointerEvent<HTMLDivElement>) => void;
  readonly onPointerCancel: (event: PointerEvent<HTMLDivElement>) => void;
  readonly onClickCapture: (event: MouseEvent<HTMLDivElement>) => void;
}

/** The spotlight (docs/HOME_VOTE_DESK.md §2 Spotlight): its row, the ballot in the middle, and the ways to move it. */
export interface Spotlight {
  readonly row: RefObject<HTMLDivElement | null>;
  /** The index of the ballot in the middle. */
  readonly current: number;
  /** Set once the row has been measured and every card placed. */
  readonly ready: boolean;
  /** Brings a ballot to the middle the short way round. */
  readonly goTo: (index: number) => void;
  /** One ballot along the reading direction, or back. */
  readonly move: (step: 1 | -1) => void;
  readonly handlers: SpotlightHandlers;
}

/**
 * The spotlight of `count` ballots in a row read `rtl` or not, starting over
 * at the first whenever `start` changes (a new scope). The row's
 * position is a continuous index: every card is placed from its distance to
 * it (`frameAt`), written straight to the card's style, so a drag slides
 * every card from slot to slot and React renders only when the middle
 * ballot changes. A release settles on the nearest ballot its speed
 * carries; a press on a neighbour, a key, a sideways wheel or "next" glides
 * there; under reduced motion every move lands at once. `onPick` hears a
 * press on a neighbour.
 */
export function useSpotlight(
  count: number,
  rtl: boolean,
  start: string,
  onPick: () => void
): Spotlight {
  const still = !useMotionPreferred();
  const row = useRef<HTMLDivElement | null>(null);
  const position = useRef(0);
  const frames = useRef<SpotlightFrames | null>(null);
  const glide = useRef<number | null>(null);
  const drag = useRef<Drag | null>(null);
  /** Set by a drag: the click its release fires is not a press. */
  const dragged = useRef(false);
  /** The row's height while it moves, held so the page under it stays put. */
  const heldHeight = useRef<number | null>(null);
  const picked = useRef(onPick);
  picked.current = onPick;
  const [current, setCurrent] = useState(0);
  const [ready, setReady] = useState(false);

  /** Places every card from its distance to the row's position. */
  const paint = useCallback(() => {
    const element = row.current;
    const measured = frames.current;
    if (!element || !measured || count === 0) return;
    const ahead = rtl ? -1 : 1;
    for (const card of element.querySelectorAll<HTMLElement>('[data-spot]')) {
      const distance = ringDistance(Number(card.dataset.spot), position.current, count);
      const frame = frameAt(distance, measured);
      card.style.setProperty('--x', `${ahead * frame.offset}px`);
      card.style.setProperty('--w', `${frame.width}px`);
      card.style.setProperty('--depth', String(frame.depth));
      card.style.setProperty('--presence', String(frame.presence));
      card.style.zIndex = String(count - Math.round(Math.abs(distance)));
      card.dataset.hidden = frame.presence > 0 ? 'false' : 'true';
    }
    const middle = ringIndex(position.current, count);
    setCurrent((was) => (was === middle ? was : middle));
  }, [count, rtl]);

  const stop = () => {
    if (glide.current !== null) cancelAnimationFrame(glide.current);
    glide.current = null;
  };

  /**
   * Holds the row at its height while the cards move: a card reflows as it
   * slides between slots, and a row that followed it would shake the page
   * below on every frame.
   */
  const hold = () => {
    const element = row.current;
    if (!element || heldHeight.current !== null) return;
    delete element.dataset.settling;
    heldHeight.current = element.offsetHeight;
    element.style.blockSize = `${heldHeight.current}px`;
    // The cards leave the flow while they move (VoteDesk.module.css): one in
    // flight rewraps every frame and must not stretch the others with it.
    element.dataset.moving = 'true';
  };

  /**
   * Lets the row take the settled ballot's height: one eased step (the
   * row's `data-settling`), at once where motion is unwanted.
   */
  const letGo = useCallback(() => {
    const element = row.current;
    const from = heldHeight.current;
    if (!element || from === null) return;
    heldHeight.current = null;
    delete element.dataset.moving;
    element.style.blockSize = '';
    const to = element.offsetHeight;
    if (still || to === from) return;
    element.style.blockSize = `${from}px`;
    void element.offsetHeight;
    element.dataset.settling = 'true';
    element.style.blockSize = `${to}px`;
    const done = (event: TransitionEvent) => {
      if (event.target !== element) return;
      element.removeEventListener('transitionend', done);
      delete element.dataset.settling;
      if (heldHeight.current === null) element.style.blockSize = '';
    };
    element.addEventListener('transitionend', done);
  }, [still]);

  /** Moves the row's position to `target`, gliding unless motion is unwanted. */
  const settle = useCallback(
    (target: number) => {
      stop();
      hold();
      if (still) {
        position.current = target;
        paint();
        letGo();
        return;
      }
      const from = position.current;
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / GLIDE_MS);
        position.current = from + (target - from) * easeOut(t);
        paint();
        glide.current = t < 1 ? requestAnimationFrame(step) : null;
        if (t >= 1) letGo();
      };
      glide.current = requestAnimationFrame(step);
    },
    [letGo, paint, still]
  );

  // Measured once mounted and again whenever the row's width changes.
  useLayoutEffect(() => {
    const element = row.current;
    if (!element) return undefined;
    const measure = () => {
      const gap = parseFloat(getComputedStyle(element).columnGap) || 0;
      const measured = framesFor(element.clientWidth, gap);
      frames.current = measured;
      // The sizer stands at the ballot's slot width (VoteDesk.module.css .sizer).
      const ballot = measured.slots[measured.reach];
      element.style.setProperty('--ballot-w', `${ballot ? ballot.width : element.clientWidth}px`);
      paint();
      setReady(true);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [paint]);

  // A new scope's ballots start at the first, the row at its own height.
  useLayoutEffect(() => {
    stop();
    heldHeight.current = null;
    if (row.current) {
      row.current.style.blockSize = '';
      delete row.current.dataset.settling;
      delete row.current.dataset.moving;
    }
    position.current = 0;
    paint();
  }, [count, start, paint]);

  useEffect(() => stop, []);

  const goTo = useCallback(
    (index: number) => settle(position.current + ringDistance(index, position.current, count)),
    [count, settle]
  );
  const move = useCallback(
    (step: 1 | -1) => {
      if (count > 1) settle(Math.round(position.current) + step);
    },
    [count, settle]
  );
  const moveRef = useRef(move);
  moveRef.current = move;
  const goToRef = useRef(goTo);
  goToRef.current = goTo;

  // A sideways wheel or trackpad push moves one ballot (the kit's detents);
  // a press on a neighbour brings it to the middle.
  useEffect(() => {
    const element = row.current;
    if (!element) return undefined;
    const onWheel = sidewaysWheel({
      ...CARD_DETENTS,
      direction: rtl ? 'rtl' : 'ltr',
      onStep: (forward) => moveRef.current(forward ? 1 : -1),
    });
    const onClick = (event: globalThis.MouseEvent) => {
      const card = (event.target as Element | null)?.closest<HTMLElement>('[data-spot]');
      if (!card || card.dataset.current === 'true' || card.dataset.hidden === 'true') return;
      picked.current();
      goToRef.current(Number(card.dataset.spot));
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    element.addEventListener('click', onClick);
    return () => {
      element.removeEventListener('wheel', onWheel);
      element.removeEventListener('click', onClick);
    };
  }, [rtl]);

  const handlers: SpotlightHandlers = {
    onPointerDown: (event) => {
      // A new press starts clean: only the click that ends a drag is swallowed.
      dragged.current = false;
      if (event.button !== 0 || count < 2) return;
      drag.current = {
        x0: event.clientX,
        from: position.current,
        samples: [{ x: event.clientX, t: event.timeStamp }],
        held: false,
      };
    },
    onPointerMove: (event) => {
      const held = drag.current;
      const measured = frames.current;
      if (!held || !measured) return;
      const travelled = event.clientX - held.x0;
      held.samples.push({ x: event.clientX, t: event.timeStamp });
      if (held.samples.length > DRAG_SAMPLES) held.samples.shift();
      if (!held.held) {
        if (Math.abs(travelled) < DRAG_PX) return;
        held.held = true;
        stop();
        hold();
        try {
          event.currentTarget.setPointerCapture(event.pointerId);
        } catch {
          // A pointer that has already ended cannot be captured; the drag goes on uncaptured.
        }
        event.currentTarget.dataset.dragging = 'true';
      }
      // Pulled toward increasing x, the row brings what lies toward decreasing x.
      position.current = held.from + ((rtl ? 1 : -1) * travelled) / measured.pitch;
      paint();
    },
    onPointerUp: (event) => {
      const held = drag.current;
      drag.current = null;
      delete event.currentTarget.dataset.dragging;
      const measured = frames.current;
      if (!held?.held || !measured) return;
      dragged.current = true;
      const speed = ((rtl ? 1 : -1) * speedOf(held.samples)) / measured.pitch;
      settle(settleAt(position.current, speed, GLIDE_MS, held.from, count));
    },
    onPointerCancel: (event) => {
      const held = drag.current;
      drag.current = null;
      delete event.currentTarget.dataset.dragging;
      if (held?.held) settle(Math.round(position.current));
    },
    onClickCapture: (event) => {
      if (!dragged.current) return;
      dragged.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };

  return { row, current, ready, goTo, move, handlers };
}
