'use client';

import { useEffect, useRef, type RefObject } from 'react';
import {
  CURSOR,
  INTERACTIVE_SELECTOR,
  boxAtRest,
  boxOf,
  boxSpringAt,
  inkCursor,
  markBox,
  markness,
  ringAround,
  splashAt,
  stepBox,
  type Box,
  type BoxSpring,
  type Point,
  type Splash,
} from '@/lib/site-diffusion/cursor';
import type { PrintPalette } from '@/lib/site-diffusion/palette';
import styles from './SiteDiffusion.module.css';

interface CursorInkProps {
  /** The captured site root: the ink cursor lives over it, and only over it. */
  readonly rootRef: RefObject<HTMLElement | null>;
  readonly palette: PrintPalette | null;
  readonly active: boolean;
  readonly reducedMotion: boolean;
}

const INSTANT = Number.POSITIVE_INFINITY;

const rectOf = (element: Element): Box => {
  const box = element.getBoundingClientRect();
  return { x: box.x, y: box.y, width: box.width, height: box.height };
};

/**
 * The ink cursor (docs/SITE_DIFFUSION.md, Cursor): feedback at display rate
 * while the page is shown through the model - whose own frames trail the
 * pointer by a render. The arrow and the hand become ink CSS cursors; a
 * canvas outside the captured root draws a ring that trails the pointer and
 * turns into crop marks around whatever it can press, crop marks around the
 * keyboard focus, and an ink splash on press. Decoration only: the real
 * cursor, the real focus ring and every hit test stay the page's own.
 */
export function CursorInk({ rootRef, palette, active, reducedMotion }: CursorInkProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    const fine = window.matchMedia('(pointer: fine)').matches;
    const forced = window.matchMedia('(forced-colors: active)').matches;
    if (!active || !palette || !root || !canvas || !context || forced) return;

    const accent = palette.spots[0] ?? palette.ink;
    if (fine) {
      root.style.setProperty('--ink-cursor', inkCursor('default', { ...palette, accent }));
      root.style.setProperty('--ink-cursor-press', inkCursor('pointer', { ...palette, accent }));
      root.setAttribute('data-ink-cursor', '');
    }

    const omega = reducedMotion ? INSTANT : CURSOR.ringOmega;
    let pointer: Point | null = null;
    let hovered: Element | null = null;
    let focused: Element | null = null;
    let pressed = false;
    let ring: BoxSpring | null = null;
    let focusRing: BoxSpring | null = null;
    const splashes: Splash[] = [];
    let last = performance.now();
    let raf = 0;

    const fit = () => {
      const ratio = window.devicePixelRatio || 1;
      canvas.width = Math.round(window.innerWidth * ratio);
      canvas.height = Math.round(window.innerHeight * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    };
    fit();

    const snap = (state: BoxSpring | null, target: Box, dt: number): BoxSpring =>
      !state || omega === INSTANT ? boxSpringAt(target) : stepBox(state, target, omega, dt);

    const drawMarks = (box: Box, alpha: number, colour: string) => {
      const arm = Math.min(CURSOR.markArmPx, box.width / 2, box.height / 2);
      const right = box.x + box.width;
      const bottom = box.y + box.height;
      context.globalAlpha = alpha;
      context.strokeStyle = colour;
      context.beginPath();
      for (const [x, y, dx, dy] of [
        [box.x, box.y, 1, 1],
        [right, box.y, -1, 1],
        [box.x, bottom, 1, -1],
        [right, bottom, -1, -1],
      ] as const) {
        context.moveTo(x + dx * arm, y);
        context.lineTo(x, y);
        context.lineTo(x, y + dy * arm);
      }
      context.stroke();
    };

    const drawRing = (box: Box, alpha: number) => {
      const radius = Math.min(box.width, box.height) / 2;
      context.globalAlpha = alpha;
      context.strokeStyle = palette.ink;
      context.beginPath();
      context.roundRect(box.x, box.y, box.width, box.height, radius);
      context.stroke();
    };

    const frame = (now: number) => {
      raf = 0;
      const dt = (now - last) / 1000;
      last = now;
      context.clearRect(0, 0, window.innerWidth, window.innerHeight);
      context.lineWidth = CURSOR.strokePx;
      let moving = false;

      if (pointer && fine) {
        const target = hovered?.isConnected
          ? markBox(rectOf(hovered), pressed)
          : ringAround(pointer);
        ring = snap(ring, target, dt);
        const box = boxOf(ring);
        const marks = markness(box);
        if (marks < 1) drawRing(box, 1 - marks);
        if (marks > 0) drawMarks(box, marks, accent);
        moving ||= !boxAtRest(ring, target);
      }

      if (focused?.isConnected && focused !== hovered) {
        const target = markBox(rectOf(focused), false);
        focusRing = snap(focusRing, target, dt);
        drawMarks(boxOf(focusRing), 1, accent);
        moving ||= !boxAtRest(focusRing, target);
      }

      for (let i = splashes.length - 1; i >= 0; i -= 1) {
        const ink = splashAt(splashes[i], now);
        if (!ink) {
          splashes.splice(i, 1);
          continue;
        }
        context.globalAlpha = ink.alpha;
        context.strokeStyle = accent;
        context.beginPath();
        context.arc(splashes[i].at.x, splashes[i].at.y, ink.radius, 0, Math.PI * 2);
        context.stroke();
        moving = true;
      }

      context.globalAlpha = 1;
      if (moving) raf = requestAnimationFrame(frame);
    };

    const kick = () => {
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    const within = (target: EventTarget | null): Element | null =>
      target instanceof Element && root.contains(target) ? target : null;

    const onMove = (event: PointerEvent) => {
      const element = within(event.target);
      pointer = element ? { x: event.clientX, y: event.clientY } : null;
      hovered = element?.closest(INTERACTIVE_SELECTOR) ?? null;
      kick();
    };
    const onLeave = () => {
      pointer = null;
      hovered = null;
      ring = null;
      kick();
    };
    const onDown = (event: PointerEvent) => {
      if (!within(event.target)) return;
      pressed = true;
      if (!reducedMotion) {
        splashes.push({ at: { x: event.clientX, y: event.clientY }, startedMs: performance.now() });
      }
      kick();
    };
    const onUp = () => {
      pressed = false;
      kick();
    };
    // Keyboard focus - including focus moved by the page - gets marks of its own.
    const onFocus = (event: FocusEvent) => {
      const element = within(event.target);
      focused = element?.matches(':focus-visible') ? element : null;
      focusRing = null;
      kick();
    };
    const onBlur = () => {
      focused = null;
      kick();
    };
    const onScroll = () => kick();
    const onResize = () => {
      fit();
      kick();
    };

    document.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    document.addEventListener('pointerdown', onDown, { passive: true });
    document.addEventListener('pointerup', onUp, { passive: true });
    document.addEventListener('pointercancel', onUp, { passive: true });
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', onBlur);
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      if (raf) cancelAnimationFrame(raf);
      document.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('focusout', onBlur);
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onResize);
      root.removeAttribute('data-ink-cursor');
      root.style.removeProperty('--ink-cursor');
      root.style.removeProperty('--ink-cursor-press');
      context.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [rootRef, palette, active, reducedMotion]);

  return <canvas ref={canvasRef} className={styles.cursor} aria-hidden />;
}
