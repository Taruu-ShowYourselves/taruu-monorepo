'use client';

import { useEffect, useRef } from 'react';
import { press } from '@sync/design-tokens/press';
import { animeEase } from '@/lib/anime-ease';
import { useBentoPrint } from './BentoStage';
import {
  DRUM_SPOT,
  RISO_MOTION,
  cellsOf,
  coverCrop,
  dotRadius,
  hash01,
  rgbOfCss,
  type Crop,
  type RisoInks,
} from './riso-cells';

const ease = animeEase(press.motion.ease);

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

/** The image averaged to one sample per cell, halving first so no pixel is skipped. */
function sampleOf(image: CanvasImageSource, crop: Crop, cols: number, rows: number) {
  let source = image;
  let { sx, sy, sw, sh } = crop;
  while (sw / 2 >= cols * 2 && sh / 2 >= rows * 2) {
    const step = document.createElement('canvas');
    step.width = Math.round(sw / 2);
    step.height = Math.round(sh / 2);
    step.getContext('2d')?.drawImage(source, sx, sy, sw, sh, 0, 0, step.width, step.height);
    source = step;
    [sx, sy, sw, sh] = [0, 0, step.width, step.height];
  }
  const grid = document.createElement('canvas');
  grid.width = cols;
  grid.height = rows;
  const context = grid.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.imageSmoothingQuality = 'high';
  context.drawImage(source, sx, sy, sw, sh, 0, 0, cols, rows);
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

function printOf(canvas: HTMLCanvasElement, image: HTMLImageElement): Print | null {
  const { width, height } = canvas.getBoundingClientRect();
  const inks = inksOf(canvas);
  // The screen's cell is the stylesheet's (`--bento-cell` set as the canvas's column gap).
  const cell = Number.parseFloat(getComputedStyle(canvas).columnGap);
  if (!inks || !(cell > 0) || width < cell || height < cell) return null;
  const cols = Math.floor(width / cell);
  const rows = Math.floor(height / cell);
  const crop = coverCrop(image.naturalWidth, image.naturalHeight, cols, rows);
  const rgba = sampleOf(image, crop, cols, rows);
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
  readonly className?: string;
}

/**
 * An image printed as press dots on spot red and ink (docs/HOME_BENTO_STUDY.md
 * §4.4). The dots fall into place on entry, then a slow roller band swells the
 * dots it passes. Under `prefers-reduced-motion` the settled print is drawn
 * once per invalidation (size, plate); in the wireframe print nothing draws.
 */
export function RisoField({ src, alt, className }: RisoFieldProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const entered = useRef(false);
  const { print } = useBentoPrint();

  // A new plate falls into place like the first one did.
  useEffect(() => {
    entered.current = false;
  }, [src]);

  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return undefined;
    const blank = () => context.clearRect(0, 0, canvas.width, canvas.height);
    if (print === 'wire') {
      blank();
      return undefined;
    }

    const still = window.matchMedia('(prefers-reduced-motion: reduce)');
    let current: Print | null = null;
    let frame = 0;
    let timer = 0;
    let started = 0;
    let visible = true;
    let disposed = false;

    const frameOf = (now: number) => {
      frame = 0;
      if (disposed || !current) return;
      const p = current;
      const dpr = canvas.width / p.width;
      const elapsed = (now - started) / 1000;
      const entry = !entered.current;
      context.setTransform(1, 0, 0, 1, 0, 0);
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
      if (!current) return;
      const dpr = canvas.width / current.width;
      context.setTransform(1, 0, 0, 1, 0, 0);
      blank();
      context.drawImage(current.settled, 0, 0, current.width * dpr, current.height * dpr);
    };

    const run = () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      frame = 0;
      if (!current) return;
      if (still.matches) {
        entered.current = true;
        settle();
        return;
      }
      schedule();
    };

    const image = new Image();
    image.decoding = 'async';
    image.src = src;

    const layout = () => {
      if (disposed || !image.complete || !image.naturalWidth) return;
      current = printOf(canvas, image);
      if (!current) return;
      canvas.width = current.settled.width;
      canvas.height = current.settled.height;
      started = performance.now();
      run();
    };

    image
      .decode()
      .then(layout)
      .catch(() => {
        // An undecodable plate leaves the paper; the canvas keeps its label.
      });

    let resizeFrame = 0;
    const resized = new ResizeObserver(() => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(layout);
    });
    resized.observe(canvas);
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      run();
    });
    seen.observe(canvas);
    document.addEventListener('visibilitychange', run);
    still.addEventListener('change', run);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      cancelAnimationFrame(resizeFrame);
      resized.disconnect();
      seen.disconnect();
      document.removeEventListener('visibilitychange', run);
      still.removeEventListener('change', run);
    };
  }, [src, print]);

  return <canvas ref={ref} className={className} role="img" aria-label={alt} />;
}
