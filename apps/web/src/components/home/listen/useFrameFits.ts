'use client';

import { useLayoutEffect, useState, type RefObject } from 'react';

/**
 * Whether the frame fits one screen (docs/HOME_CANVAS_BUILD.md §4.9): the scroll may hold it
 * only then, or the part of it under the screen would stay out of reach while it is held. It
 * starts true, as the server prints it, and is measured again whenever the frame or its content
 * resizes, never on a scroll: a frame held to the screen fits when nothing overflows it, a frame left
 * in the flow fits when it is no taller than the screen.
 */
export function useFrameFits(frame: RefObject<HTMLElement | null>): boolean {
  const [fits, setFits] = useState(true);

  useLayoutEffect(() => {
    const node = frame.current;
    if (!node) return undefined;
    const measure = () => setFits(node.scrollHeight <= window.innerHeight + 1);
    measure();
    // A held frame keeps its size while its content grows (the fonts settling, a longer
    // edition), so the content's own boxes are watched too.
    const resized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    for (const box of [node, ...node.querySelectorAll<HTMLElement>(':scope > * > *')]) {
      resized?.observe(box);
    }
    let live = true;
    void document.fonts?.ready.then(() => {
      if (live) measure();
    });
    return () => {
      live = false;
      resized?.disconnect();
    };
  }, [frame]);

  return fits;
}
