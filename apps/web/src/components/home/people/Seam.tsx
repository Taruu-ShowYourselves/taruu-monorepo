'use client';

/**
 * The seam that opens the people section (docs/HOME_CANVAS_BUILD.md §4.5, §4.9): a dark strip
 * whose edges are rounded corners, carrying one line, closing as the reader scrolls past. It does
 * not read its neighbours: its upper half is the page's ground, its lower half the section's sheet.
 *
 * The motion is the browser's: a CSS scroll timeline on the seam plays keyframes of the strip's
 * outline (Seam.module.css, behind `@supports`). The outline depends on the strip's width, so this
 * island draws the frames for the measured box (`seamKeyframes`) and re-draws them only when the
 * box changes size; nothing here runs per scroll. Until the frames exist, and wherever scroll
 * timelines or motion are not available, the seam is still: open, its line printed.
 */
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { seamKeyframes, seamRange, type SeamBox } from './seam-geometry';

/** The range the strip and its line play over, from the canvas's progress mapping. */
const SEAM_RANGE = seamRange();
import styles from './Seam.module.css';

/** Where the frames would play: scroll timelines, path clips, and a reader who allows motion. */
const canPlay = (): boolean =>
  typeof CSS !== 'undefined' &&
  CSS.supports('animation-timeline', '--seam') &&
  CSS.supports('clip-path', "path('M0 0')") &&
  !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const boxOf = (seam: HTMLElement, strip: HTMLElement): SeamBox => ({
  width: strip.clientWidth,
  strip: seam.clientHeight,
  corner: (strip.clientHeight - seam.clientHeight) / 2,
});

export function Seam({ line }: { readonly line: string }) {
  const seam = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [frames, setFrames] = useState<string | null>(null);
  const name = `people-seam-${useId().replace(/[^a-z0-9]/gi, '')}`;

  useEffect(() => {
    const root = seam.current;
    const ink = strip.current;
    if (!root || !ink || !canPlay()) return;
    const draw = () => {
      const box = boxOf(root, ink);
      if (box.width > 0 && box.strip > 0) setFrames(seamKeyframes(name, box));
    };
    draw();
    const resize = new ResizeObserver(draw);
    resize.observe(ink);
    resize.observe(root);
    return () => resize.disconnect();
  }, [name]);

  return (
    <div
      ref={seam}
      className={styles.seam}
      style={
        {
          '--seam-strip-frames': name,
          '--seam-line-frames': `${name}-line`,
          '--seam-range': SEAM_RANGE,
        } as CSSProperties
      }
    >
      {frames ? <style>{frames}</style> : null}
      <div ref={strip} className={styles.strip} data-theme="dark" aria-hidden="true" />
      <p className={styles.line} data-theme="dark">
        {line}
      </p>
    </div>
  );
}
