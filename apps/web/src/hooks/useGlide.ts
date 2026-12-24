'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';
import { glideBoxOf, glidesTo, glideVars, sameBox, type GlideBox } from '@/lib/glide';

/** The chosen segment of a group: a toggle button pressed. */
const CHOSEN = ':scope > [aria-pressed="true"]';

/**
 * Keeps a segmented control's chosen mark on its chosen segment
 * (docs/UI_DELIGHT.md §5.2, W04). Returns the group's ref; the group's
 * stylesheet draws the mark from `--glide-x/-y/-w/-h` while the group carries
 * `data-glide`, and moves it only while `data-glide="ready"`.
 *
 * - Without script, and until the first measure, the group has no
 *   `data-glide` and the chosen segment draws its own fill; the hand-over to
 *   the mark happens in one frame (the attribute and the box are written
 *   together).
 * - A change of choice along a row travels; a first placement, a move to
 *   another row, a resize, a reflow and the fonts settling land at once:
 *   the group is marked `placed`, the box written, the style flushed, and
 *   only then marked `ready`, so nothing animates from a stale box.
 * - `choice` is whatever names the chosen segment (its key); `layout` is
 *   anything else that moves segments without resizing them (their order,
 *   the locale), so the mark is placed again when it changes.
 */
export function useGlide<T extends HTMLElement>(
  choice: string | number | null,
  layout?: string
): RefObject<T | null> {
  const group = useRef<T | null>(null);
  const placed = useRef<GlideBox | null>(null);
  /** The choice the mark last stood on: only a new choice travels; a new layout lands. */
  const stood = useRef<string | number | null | undefined>(undefined);

  useLayoutEffect(() => {
    const element = group.current;
    if (!element) return undefined;

    const write = (box: GlideBox) => {
      for (const [name, value] of Object.entries(glideVars(box))) {
        element.style.setProperty(name, value);
      }
      placed.current = box;
    };

    /** Lands the mark on the chosen segment; `travel` lets it glide there. */
    const place = (travel: boolean) => {
      const chosen = element.querySelector<HTMLElement>(CHOSEN);
      if (!chosen) {
        delete element.dataset.glide;
        placed.current = null;
        return;
      }
      const box = glideBoxOf(chosen);
      const ready = element.dataset.glide === 'ready';
      // A remeasure that finds no change (an observer's first report, the
      // fonts already settled) leaves a running glide alone.
      if (ready && sameBox(placed.current, box)) return;
      if (travel && ready && glidesTo(placed.current, box)) {
        write(box);
        return;
      }
      element.dataset.glide = 'placed';
      write(box);
      // Flush: the box is computed with no transition before transitions return.
      void element.offsetWidth;
      element.dataset.glide = 'ready';
    };

    place(stood.current !== undefined && stood.current !== choice);
    stood.current = choice;

    const land = () => {
      place(false);
    };
    const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(land);
    if (resized) {
      resized.observe(element);
      for (const segment of Array.from(element.children)) resized.observe(segment);
    }
    let live = true;
    void document.fonts?.ready.then(() => {
      if (live) land();
    });

    return () => {
      live = false;
      resized?.disconnect();
    };
  }, [choice, layout]);

  return group;
}
