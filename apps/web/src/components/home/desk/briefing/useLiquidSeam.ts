'use client';

/**
 * A liquid seam's driver (the canvas board Desk-A's `paint`,
 * docs/HOME_CANVAS_BUILD.md §4.9): the page's scroll is the seam's progress,
 * merging two panels or parting them (`SeamDirection`). One passive scroll
 * listener and one resize listener, throttled to a frame, and only while the
 * strip is near the view (an IntersectionObserver gate); the strip's width
 * from a ResizeObserver, which also repaints when what stands around it
 * changes size. Every frame reads first - the strip's box, the box its drop
 * leaves from, and whatever the seam's other parts read - then writes: the
 * band's ink (the panels are the page itself, so any ground meets it), what
 * is clipped to it, then those parts. Never a React state per frame.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  CORNER,
  REST_WIDTH,
  STRIP_BOX,
  dripOf,
  seamProgressOf,
  inkPath,
  seamShapeOf,
  type SeamDirection,
} from './liquid';

/** How near the view the strip must come before the page's scroll is listened to. */
const NEAR = '50% 0px';

/** What one frame of a seam has read, for the parts that move with it. */
export interface SeamFrame {
  /** The seam's merge progress: 0 apart, 1 merged. */
  readonly p: number;
  /** Motion reduced: the seam holds its end. */
  readonly still: boolean;
  /** The element the drop leaves from, and its box this frame. */
  readonly source: Element | null;
  readonly sourceBox: DOMRect | null;
}

export interface SeamOptions {
  readonly direction: SeamDirection;
  /** The element a drop leaves from (its middle, its width); none, and the seam leans plain. */
  readonly dripFrom?: () => Element | null;
  /** The seam's other parts: they read during the frame's read and return their writes. */
  readonly parts?: (frame: SeamFrame) => (() => void) | undefined;
  /** What is printed on the band, clipped to its ink (the entry's words). */
  readonly clip?: RefObject<HTMLElement | null>;
  /** An element whose size moves the seam or its parts (the spotlight's row). */
  readonly watch?: RefObject<Element | null>;
  /** What changes the parts (the ballot, the view): a new one paints again. */
  readonly moment?: string;
}

export interface LiquidSeam {
  /**
   * The strip, bound by its node: a seam's strip comes and goes with what it
   * stands between, and the observers follow it.
   */
  readonly strip: (node: HTMLDivElement | null) => void;
  readonly stripNode: RefObject<HTMLDivElement | null>;
  /** The band's ink. */
  readonly ink: RefObject<SVGPathElement | null>;
}

const calmQuery = '(prefers-reduced-motion: reduce)';

export function useLiquidSeam(options: SeamOptions): LiquidSeam {
  const stripNode = useRef<HTMLDivElement | null>(null);
  const [band, setBand] = useState<HTMLDivElement | null>(null);
  const strip = useCallback((node: HTMLDivElement | null) => {
    stripNode.current = node;
    setBand(node);
  }, []);
  const ink = useRef<SVGPathElement>(null);
  /** The latest options, read by the frame: a render never restarts the listeners. */
  const latest = useRef(options);
  const frame = useRef(0);
  const width = useRef(0);
  /** The ink last drawn, so a frame that changes nothing draws nothing. */
  const drawn = useRef('');
  const { watch, moment } = options;

  useEffect(() => {
    latest.current = options;
  });

  const paint = useCallback(() => {
    frame.current = 0;
    const node = stripNode.current;
    const path = ink.current;
    if (!node || !path) return;
    const { direction, dripFrom, parts, clip } = latest.current;
    const still = window.matchMedia(calmQuery).matches;

    // Read.
    const across = width.current || node.clientWidth || REST_WIDTH;
    const box = node.getBoundingClientRect();
    const p = seamProgressOf(box.top + CORNER, window.innerHeight, direction);
    const source = dripFrom?.() ?? null;
    const sourceBox = source?.getBoundingClientRect() ?? null;
    const drip = sourceBox ? dripOf(sourceBox, box, across) : null;
    const writeParts = parts?.({ p, still, source, sourceBox });

    // Write.
    const shape = seamShapeOf(p, direction, still);
    const key = `${shape.toFixed(4)}|${across}|${drip ? `${drip.x.toFixed(1)}|${drip.w.toFixed(1)}` : ''}`;
    if (key !== drawn.current) {
      drawn.current = key;
      const d = inkPath(shape, across, drip);
      path.setAttribute('d', d);
      // The ink is drawn in the strip's own pixels once it is measured.
      path.ownerSVGElement?.setAttribute('viewBox', `0 0 ${across} ${STRIP_BOX}`);
      // Merged, the band is gone, and so is what it carries.
      if (clip?.current) clip.current.style.clipPath = d ? `path('${d}')` : 'inset(50%)';
    }
    writeParts?.();
  }, []);

  const queue = useCallback(() => {
    if (!frame.current) frame.current = window.requestAnimationFrame(paint);
  }, [paint]);

  useEffect(() => {
    if (!band) return undefined;
    // A new strip is measured and drawn afresh.
    width.current = 0;
    drawn.current = '';
    const calm = window.matchMedia(calmQuery);
    let listening = false;
    const listen = (on: boolean) => {
      if (on === listening) return;
      listening = on;
      if (on) {
        window.addEventListener('scroll', queue, { passive: true });
        window.addEventListener('resize', queue, { passive: true });
      } else {
        window.removeEventListener('scroll', queue);
        window.removeEventListener('resize', queue);
      }
    };
    // Far from the view a seam stands at one end or the other: one paint as
    // the strip leaves, none while it is away.
    const gate =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(
            ([entry]) => {
              listen(entry?.isIntersecting ?? true);
              queue();
            },
            { rootMargin: NEAR }
          );
    if (gate) gate.observe(band);
    else listen(true);
    const measure =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(() => {
            width.current = band.clientWidth;
            queue();
          });
    measure?.observe(band);
    // What stands before the strip moves it: its own container grows with the panel above it.
    if (band.parentElement?.parentElement) measure?.observe(band.parentElement.parentElement);
    if (watch?.current) measure?.observe(watch.current);
    calm.addEventListener('change', queue);
    queue();
    return () => {
      gate?.disconnect();
      measure?.disconnect();
      listen(false);
      calm.removeEventListener('change', queue);
      window.cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [band, queue, watch]);

  useEffect(() => {
    queue();
  }, [moment, queue]);

  return { strip, stripNode, ink };
}
