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
import { useMotionPreferred } from '@/components/press/bento/motion';
import { CARD_DETENTS, sidewaysWheel } from '@/components/press/sections/sidewaysWheel';
import { durationOf, MOTION_DURATION } from '@/lib/motion-duration';
import {
  coastOf,
  facesAt,
  frameAt,
  framesFor,
  ringDistance,
  ringIndex,
  settleAt,
  speedOf,
  springAt,
  springRate,
  springRests,
  withoutOvershoot,
  type PointerSample,
  type SpotlightFrames,
} from './spotlight';

/** Travel below this is a press or a wobble, never a drag, in CSS px. */
const DRAG_PX = 48;
/** Pointer readings a drag keeps: enough for its newest speed. */
const DRAG_SAMPLES = 32;
/** The motion tokens the row moves by (DESIGN_TOKENS §6): a slide between slots is a scene, a face changing in place a swap. */
const { scene: SCENE, swap: SWAP } = MOTION_DURATION;

/** Where the glide counts as landed: half a device pixel from its mark. */
const LANDED_DEVICE_PX = 0.5;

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
  /** The live ballot's height at rest: what a slot of the row's height stands for between slots. */
  const ballotHeight = useRef<number | null>(null);
  const picked = useRef(onPick);
  picked.current = onPick;
  /** Where the row is heading: its mark while it glides, so steps taken mid-glide add up. */
  const target = useRef(0);
  /** The scene and swap durations, read off the page when the row is measured and when it moves. */
  const timing = useRef({ scene: 0, swap: 0 });
  /** The ballot the row last came to rest on: the one live card. */
  const [current, setCurrent] = useState(0);
  const landed = useRef(0);
  /** Set while the row waits for a newly landed ballot to go live before it lets go. */
  const releasing = useRef(false);
  const [ready, setReady] = useState(false);

  /** Places every card from its distance to the row's position. */
  const paint = useCallback(() => {
    const element = row.current;
    const measured = frames.current;
    if (!element || !measured || count === 0) return;
    const ahead = rtl ? -1 : 1;
    const { scene, swap } = timing.current;
    const band = still || scene <= 0 ? 0 : Math.min(1, swap / scene);
    const ballotWidth = measured.slots[measured.reach]?.width ?? 0;
    const previewWidth = Math.max(
      0,
      ...measured.slots.filter((_, index) => index !== measured.reach).map((slot) => slot.width)
    );
    for (const card of element.querySelectorAll<HTMLElement>('[data-spot]')) {
      const distance = ringDistance(Number(card.dataset.spot), position.current, count);
      const frame = frameAt(distance, measured, ballotHeight.current);
      const x = ahead * frame.offset;
      card.style.setProperty('--x', `${x}px`);
      card.style.setProperty('--w', `${frame.width}px`);
      // A card stands at its depth's height, or the row's; it leans away from the middle.
      if (frame.height === null) card.style.removeProperty('--h');
      else card.style.setProperty('--h', `${frame.height}px`);
      card.style.setProperty('--tilt', `${Math.sign(x) * frame.tilt}deg`);
      card.style.setProperty('--fade', String(frame.fade));
      card.style.setProperty('--depth', String(frame.depth));
      card.style.setProperty('--presence', String(frame.presence));
      const faces = facesAt(distance, band);
      card.style.setProperty('--ballot-face', String(faces.ballot));
      card.style.setProperty('--preview-face', String(faces.preview));
      // The ballot face shrinks with a card narrower than it, never cut by its edge.
      card.style.setProperty(
        '--ballot-scale',
        String(ballotWidth > 0 ? Math.min(1, frame.width / ballotWidth) : 1)
      );
      // So does the preview, laid out at the widest neighbour's width.
      card.style.setProperty(
        '--preview-scale',
        String(previewWidth > 0 ? Math.min(1, frame.width / previewWidth) : 1)
      );
      card.style.zIndex = String(count - Math.round(Math.abs(distance)));
      card.dataset.hidden = frame.presence > 0 ? 'false' : 'true';
    }
  }, [count, rtl, still]);

  /** Reads the motion tokens off the page: they change with the reduced set. */
  const timingOf = useCallback(() => {
    const element = row.current;
    if (element)
      timing.current = { scene: durationOf(element, SCENE), swap: durationOf(element, SWAP) };
    return timing.current;
  }, []);

  /**
   * The glide's spring for the row as measured: a one-step move from rest
   * lands within half a device pixel in a scene; none where motion is
   * unwanted or the scene is 0 (the reduced set).
   */
  const springOf = useCallback((): { readonly rate: number; readonly tolerance: number } | null => {
    const measured = frames.current;
    const { scene } = timingOf();
    if (still || scene <= 0 || !measured || measured.pitch <= 0) return null;
    const tolerance = LANDED_DEVICE_PX / ((window.devicePixelRatio || 1) * measured.pitch);
    return { rate: springRate(scene, tolerance), tolerance };
  }, [still, timingOf]);

  const stop = useCallback(() => {
    if (glide.current !== null) cancelAnimationFrame(glide.current);
    glide.current = null;
  }, []);

  /**
   * Holds the row at its height while the cards move: a card reflows as it
   * slides between slots, and a row that followed it would shake the page
   * below on every frame.
   */
  const hold = useCallback(() => {
    const element = row.current;
    if (!element || heldHeight.current !== null) return;
    delete element.dataset.settling;
    heldHeight.current = element.offsetHeight;
    element.style.blockSize = `${heldHeight.current}px`;
    // The cards leave the flow while they move (VoteDesk.module.css): the
    // live ballot stands over the others, none of them sizing the row.
    element.dataset.moving = 'true';
  }, []);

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

  /**
   * The row has come to rest on its mark: that ballot goes live. A focus
   * left inside the row's outgoing ballot (which turns inert) goes to the
   * new one's question, as a press would take it.
   */
  const land = useCallback(() => {
    const index = ringIndex(target.current, count);
    if (index === landed.current) {
      letGo();
      return;
    }
    const element = row.current;
    const active = document.activeElement;
    if (element && active && active !== element && element.contains(active)) picked.current();
    landed.current = index;
    // The row lets go once the new ballot is live (the layout effect below):
    // released before, the outgoing ballot would stand in flow for a frame
    // at its new slot and size the row.
    releasing.current = true;
    setCurrent(index);
  }, [count, letGo]);

  useLayoutEffect(() => {
    if (!releasing.current) return;
    releasing.current = false;
    letGo();
  }, [current, letGo]);

  /**
   * Moves the row to `to` on the spring (docs/HOME_VOTE_DESK.md "The cards
   * move as one scene"): from the speed it is handed - a release's, so the
   * glide goes on at the finger's pace - or, for a press, a key or a wheel
   * step (`'launch'`), at the fastest start that never passes the mark, which
   * eases out. Lands at once where motion is unwanted.
   */
  const settle = useCallback(
    (to: number, start: number | 'launch') => {
      stop();
      hold();
      target.current = to;
      const spring = springOf();
      if (!spring) {
        position.current = to;
        paint();
        land();
        return;
      }
      const { rate, tolerance } = spring;
      const offset = position.current - to;
      const launch = start === 'launch' ? -rate * offset : withoutOvershoot(offset, start, rate);
      const began = performance.now();
      const step = (now: number) => {
        // A frame's time can precede the glide's start by a little: it starts at 0.
        const state = springAt(offset, launch, rate, Math.max(0, now - began));
        const rests = springRests(state, rate, tolerance);
        position.current = rests ? to : to + state.offset;
        paint();
        glide.current = rests ? null : requestAnimationFrame(step);
        if (rests) land();
      };
      glide.current = requestAnimationFrame(step);
    },
    [hold, land, paint, springOf, stop]
  );

  // Measured once mounted and again whenever the row's width changes.
  useLayoutEffect(() => {
    const element = row.current;
    if (!element) return undefined;
    const measure = () => {
      const style = getComputedStyle(element);
      const gap = parseFloat(style.columnGap) || 0;
      // The slots fill the row's content box: its padding only widens where it clips.
      const width =
        element.clientWidth -
        (parseFloat(style.paddingInlineStart) || 0) -
        (parseFloat(style.paddingInlineEnd) || 0);
      const measured = framesFor(width, gap);
      frames.current = measured;
      // The sizer stands at the ballot's slot width (VoteDesk.module.css .sizer).
      const ballot = measured.slots[measured.reach];
      element.style.setProperty('--ballot-w', `${ballot ? ballot.width : width}px`);
      // A preview is laid out once, at the widest slot a preview stands in; narrower, it shrinks.
      const previews = measured.slots.filter((_, index) => index !== measured.reach);
      const preview = previews.length > 0 ? Math.max(...previews.map((slot) => slot.width)) : 0;
      element.style.setProperty('--preview-w', `${preview || width}px`);
      timingOf();
      paint();
      setReady(true);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [paint, timingOf]);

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
    target.current = 0;
    landed.current = 0;
    releasing.current = false;
    setCurrent(0);
    paint();
  }, [count, start, paint, stop]);

  useEffect(() => stop, [stop]);

  // The live ballot stands at its own height; while the row moves, a card in
  // the ballot's slot keeps that height, so a drag never stretches it.
  useLayoutEffect(() => {
    const element = row.current;
    const live = element?.querySelector<HTMLElement>('[data-current="true"]');
    if (!element || !live || typeof ResizeObserver === 'undefined') return undefined;
    const hold = () => {
      if (element.dataset.moving !== undefined) return;
      ballotHeight.current = live.offsetHeight;
      element.style.setProperty('--ballot-h', `${live.offsetHeight}px`);
    };
    hold();
    const observer = new ResizeObserver(hold);
    observer.observe(live);
    return () => observer.disconnect();
  }, [current, count, start]);

  /** Where a new step starts from: the mark while the row glides, so quick steps add up. */
  const base = useCallback(
    () => (glide.current !== null ? target.current : Math.round(position.current)),
    []
  );
  const goTo = useCallback(
    (index: number) => {
      const from = base();
      settle(from + ringDistance(index, from, count), 'launch');
    },
    [base, count, settle]
  );
  const move = useCallback(
    (step: 1 | -1) => {
      if (count > 1) settle(base() + step, 'launch');
    },
    [base, count, settle]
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
      const spring = springOf();
      const coast = spring ? coastOf(speed, spring.rate) : 0;
      settle(settleAt(position.current, coast, held.from, count), speed);
    },
    onPointerCancel: (event) => {
      const held = drag.current;
      drag.current = null;
      delete event.currentTarget.dataset.dragging;
      if (held?.held) settle(Math.round(position.current), 0);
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
