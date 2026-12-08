'use client';

import { useEffect, useRef } from 'react';
import { press } from '@sync/design-tokens/press';
import { animeEase } from '@/lib/anime-ease';
import styles from './Bento.module.css';
import { useBentoPrint } from './BentoStage';
import { useMotionAllowed } from './motion';
import {
  DRUM_SPOT,
  RISO_MOTION,
  cellsOf,
  containPlacement,
  coverCrop,
  dotRadius,
  hash01,
  rgbOfCss,
  type RisoInks,
} from './riso-cells';

const ease = animeEase(press.motion.ease);

/** How the source fills the field: cropped to cover it, or whole inside it. */
export type FieldFit = 'cover' | 'contain';

interface Dot {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly spot: boolean;
  readonly row: number;
  readonly seed: number;
}

interface Print {
  readonly width: number;
  readonly height: number;
  readonly cell: number;
  readonly rows: number;
  readonly dots: readonly Dot[];
  readonly inks: RisoInks;
  /** The settled print, drawn once per invalidation. */
  readonly settled: HTMLCanvasElement;
}

const css = (rgb: readonly number[]): string => `rgb(${rgb.join(' ')})`;

/** A canvas holding `source` halved until it is within twice the target, so no pixel is skipped. */
function halvedOf(source: CanvasImageSource, sw: number, sh: number, tw: number, th: number) {
  let current = source;
  let [w, h] = [sw, sh];
  while (w / 2 >= tw * 2 && h / 2 >= th * 2) {
    const step = document.createElement('canvas');
    step.width = Math.round(w / 2);
    step.height = Math.round(h / 2);
    step.getContext('2d')?.drawImage(current, 0, 0, w, h, 0, 0, step.width, step.height);
    current = step;
    [w, h] = [step.width, step.height];
  }
  return { current, w, h };
}

/** The source averaged to one sample per cell, on paper where it does not reach. */
function sampleOf(
  image: HTMLImageElement,
  fit: FieldFit,
  cols: number,
  rows: number,
  paper: RisoInks['paper']
) {
  const grid = document.createElement('canvas');
  grid.width = cols;
  grid.height = rows;
  const context = grid.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.imageSmoothingQuality = 'high';
  context.fillStyle = css(paper);
  context.fillRect(0, 0, cols, rows);
  const [iw, ih] = [image.naturalWidth, image.naturalHeight];
  if (fit === 'cover') {
    const { sx, sy, sw, sh } = coverCrop(iw, ih, cols, rows);
    const crop = document.createElement('canvas');
    crop.width = Math.max(1, Math.round(sw));
    crop.height = Math.max(1, Math.round(sh));
    crop.getContext('2d')?.drawImage(image, sx, sy, sw, sh, 0, 0, crop.width, crop.height);
    const { current, w, h } = halvedOf(crop, crop.width, crop.height, cols, rows);
    context.drawImage(current, 0, 0, w, h, 0, 0, cols, rows);
  } else {
    const { dx, dy, dw, dh } = containPlacement(iw, ih, cols, rows);
    const { current, w, h } = halvedOf(image, iw, ih, dw, dh);
    context.drawImage(current, 0, 0, w, h, dx, dy, dw, dh);
  }
  return context.getImageData(0, 0, cols, rows).data;
}

function inksOf(element: Element): RisoInks | null {
  const style = getComputedStyle(element);
  const paper = rgbOfCss(style.getPropertyValue('--bento-paper'));
  const ink = rgbOfCss(style.getPropertyValue('--bento-ink'));
  const spot = rgbOfCss(style.getPropertyValue('--bento-spot'));
  return paper && ink && spot ? { paper, ink, spot } : null;
}

function drawDots(
  context: CanvasRenderingContext2D,
  dots: readonly Dot[],
  inks: RisoInks,
  place: (dot: Dot) => readonly [number, number, number] | null
) {
  for (const spot of [false, true]) {
    context.beginPath();
    for (const dot of dots) {
      if (dot.spot !== spot) continue;
      const placed = place(dot);
      if (!placed) continue;
      const [x, y, r] = placed;
      if (r <= 0) continue;
      context.moveTo(x + r, y);
      context.arc(x, y, r, 0, Math.PI * 2);
    }
    context.fillStyle = css(spot ? inks.spot : inks.ink);
    context.fill();
  }
}

function printOf(canvas: HTMLCanvasElement, image: HTMLImageElement, fit: FieldFit): Print | null {
  const { width, height } = canvas.getBoundingClientRect();
  const inks = inksOf(canvas);
  // The screen's cell is the stylesheet's (`--bento-cell` set as the canvas's column gap).
  const cell = Number.parseFloat(getComputedStyle(canvas).columnGap);
  if (!inks || !(cell > 0) || width < cell || height < cell) return null;
  const cols = Math.floor(width / cell);
  const rows = Math.floor(height / cell);
  const rgba = sampleOf(image, fit, cols, rows, inks.paper);
  if (!rgba) return null;
  const cells = cellsOf(rgba, cols, rows, inks);
  const offsetX = (width - cols * cell) / 2 + cell / 2;
  const offsetY = (height - rows * cell) / 2 + cell / 2;
  const dots: Dot[] = [];
  for (let i = 0; i < cols * rows; i += 1) {
    const r = dotRadius(cells.coverage[i] ?? 0, cell);
    if (r < RISO_MOTION.minRadiusPx) continue;
    const row = Math.floor(i / cols);
    dots.push({
      x: offsetX + (i % cols) * cell,
      y: offsetY + row * cell,
      r,
      spot: cells.drum[i] === DRUM_SPOT,
      row,
      seed: hash01(i),
    });
  }
  const dpr = Math.min(window.devicePixelRatio || 1, RISO_MOTION.maxDpr);
  const settled = document.createElement('canvas');
  settled.width = Math.round(width * dpr);
  settled.height = Math.round(height * dpr);
  const context = settled.getContext('2d');
  if (!context) return null;
  context.scale(dpr, dpr);
  drawDots(context, dots, inks, (dot) => [dot.x, dot.y, dot.r]);
  return { width, height, cell, rows, dots, inks, settled };
}

interface RisoFieldProps {
  readonly src: string;
  readonly alt: string;
  readonly fit?: FieldFit;
  readonly className?: string;
}

/**
 * An image printed as press dots on spot red and ink (docs/SITE_BENTO.md §4.2).
 * The dots of a field on screen at load fall into place; a field first met
 * further down is already printed. While in view a slow roller band swells
 * the dots it passes, sleeping between draws. A size that moves reprints
 * once it has rested (`RISO_MOTION.restSeconds`). Under
 * `prefers-reduced-motion` the settled print is drawn once per invalidation
 * (size, source); off screen, with the tab hidden and in the wireframe print
 * nothing animates.
 */
/** The kit's field class with a page's own, each once. */
const fieldClassOf = (className?: string): string =>
  [...new Set([styles.field, ...(className?.split(/\s+/) ?? [])])].filter(Boolean).join(' ');

export function RisoField({ src, alt, fit = 'cover', className }: RisoFieldProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const entered = useRef(false);
  const { print } = useBentoPrint();
  const allowed = useMotionAllowed();

  // A new source falls into place like the first one did.
  useEffect(() => {
    entered.current = false;
  }, [src]);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return undefined;
    const blank = () => {
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
    };
    if (print === 'wire') {
      blank();
      return undefined;
    }

    let current: Print | null = null;
    let frame = 0;
    let timer = 0;
    // The entry's clock starts on the first frame the field is actually seen.
    let started = 0;
    let visible = false;
    let disposed = false;
    /** The print the canvas holds settled, so a settle that would change nothing draws nothing. */
    let showing: Print | null = null;

    const frameOf = (now: number) => {
      frame = 0;
      if (disposed || !current) return;
      const p = current;
      if (!started) started = now;
      const dpr = canvas.width / p.width;
      const elapsed = (now - started) / 1000;
      const entry = !entered.current;
      showing = null;
      blank();
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (entry) {
        const { entrySeconds, entrySpread, scatterCells } = RISO_MOTION;
        const span = entrySeconds - entrySpread;
        drawDots(context, p.dots, p.inks, (dot) => {
          const delay = (dot.row / p.rows) * entrySpread * (0.6 + 0.4 * dot.seed);
          const t = ease(Math.min(1, Math.max(0, (elapsed - delay) / span)));
          const drift = (1 - t) * scatterCells * p.cell;
          return [dot.x + (dot.seed - 0.5) * drift, dot.y - drift, dot.r * t];
        });
        if (elapsed >= entrySeconds) entered.current = true;
      } else {
        const { bandSeconds, bandCells, swell } = RISO_MOTION;
        const reach = bandCells * p.cell;
        const travel = p.height + 2 * reach;
        const centre = ((elapsed % bandSeconds) / bandSeconds) * travel - reach;
        context.drawImage(p.settled, 0, 0, p.width, p.height);
        context.clearRect(0, centre - reach, p.width, 2 * reach);
        drawDots(context, p.dots, p.inks, (dot) => {
          const distance = Math.abs(dot.y - centre);
          if (distance > reach + p.cell) return null;
          const bump = Math.max(0, Math.cos((Math.min(distance, reach) / reach) * (Math.PI / 2)));
          return [dot.x, dot.y, dot.r * (1 + swell * bump)];
        });
      }
      schedule();
    };

    /* The entry runs every frame; the idle band sleeps between draws rather
       than waking each frame to skip it. */
    const schedule = () => {
      if (!visible || document.hidden) return;
      if (!entered.current) {
        frame = requestAnimationFrame(frameOf);
        return;
      }
      timer = window.setTimeout(() => {
        frame = requestAnimationFrame(frameOf);
      }, 1000 / RISO_MOTION.idleFps);
    };

    const settle = () => {
      if (!current || showing === current) return;
      blank();
      context.drawImage(current.settled, 0, 0, canvas.width, canvas.height);
      showing = current;
    };

    const run = () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      frame = 0;
      if (!current) return;
      // The kit's gate is closed: the settled print stands. The entry is not
      // marked done, so a gate that opens once the page hydrates still lets
      // the fields a reader lands on fall into place.
      if (!allowed) {
        settle();
        return;
      }
      if (!visible) {
        /* Unseen: the settled print stands. The entry belongs to the fields a
           reader lands on; one first met below the fold is already printed,
           and only the band moves it once it is in view. */
        entered.current = true;
        settle();
        return;
      }
      schedule();
    };

    const onScreen = () => {
      const box = canvas.getBoundingClientRect();
      return box.bottom > 0 && box.top < window.innerHeight && box.right > 0 && box.left < window.innerWidth;
    };

    const image = new Image();
    image.decoding = 'async';
    image.src = src;

    const layout = () => {
      if (disposed || !image.complete || !image.naturalWidth) return;
      // An observer's report at the size already printed changes nothing.
      const box = canvas.getBoundingClientRect();
      if (current && box.width === current.width && box.height === current.height) return;
      current = printOf(canvas, image, fit);
      if (!current) return;
      // Resizing the canvas clears it.
      canvas.width = current.settled.width;
      canvas.height = current.settled.height;
      showing = null;
      // Read the viewport directly: the observer's first report may still be pending.
      visible = onScreen();
      run();
    };

    image
      .decode()
      .then(layout)
      .catch(() => {
        // An undecodable source leaves the paper; the canvas keeps its label.
      });

    /* A field not yet printed prints on the next frame. A printed one whose
       size moves keeps its print (scaled to cover, `.field`) until the new
       size has held for `restSeconds`, then reprints once: a print is a
       whole pass over the image, too dear to pay on every frame of a move. */
    let resizeFrame = 0;
    let resizeTimer = 0;
    const relayout = () => {
      resizeFrame = requestAnimationFrame(layout);
    };
    const resized = new ResizeObserver(() => {
      cancelAnimationFrame(resizeFrame);
      window.clearTimeout(resizeTimer);
      if (!current) {
        relayout();
        return;
      }
      const box = canvas.getBoundingClientRect();
      if (box.width === current.width && box.height === current.height) return;
      resizeTimer = window.setTimeout(relayout, RISO_MOTION.restSeconds * 1000);
    });
    resized.observe(canvas);
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? false;
      run();
    });
    seen.observe(canvas);
    document.addEventListener('visibilitychange', run);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(resizeFrame);
      window.clearTimeout(resizeTimer);
      window.clearTimeout(timer);
      resized.disconnect();
      seen.disconnect();
      document.removeEventListener('visibilitychange', run);
    };
  }, [src, print, fit, allowed]);

  return (
    <span className={styles.fieldHold} data-field-hold="">
      <canvas
        ref={ref}
        className={fieldClassOf(className)}
        role={alt ? 'img' : undefined}
        aria-label={alt || undefined}
        aria-hidden={alt ? undefined : true}
        data-riso-field=""
      />
    </span>
  );
}
