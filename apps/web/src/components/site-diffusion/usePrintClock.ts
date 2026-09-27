'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { frameSize, type StylePrint } from '@/lib/site-diffusion/frame';
import { inkMapOf, visibleArea } from '@/lib/site-diffusion/ink-map';
import type { PrintPalette } from '@/lib/site-diffusion/palette';
import type { PrintInks, Rgb } from '@/lib/site-diffusion/print-cpu';
import { GlPrinter, type PrintSetup } from '@/lib/site-diffusion/print-gl';
import { lightnessOf } from '@/lib/site-diffusion/print-lab';
import {
  captureTimeOf,
  inputLatency,
  rateWindow,
  type PrintMetrics,
} from '@/lib/site-diffusion/print-metrics';
import { tileOf } from '@/lib/site-diffusion/print-tile';
import { SITE_DIFFUSION } from '@/lib/site-diffusion/params';
import { frameSourceOf } from './capture-frames';
import { marksOf, rectOf, scanDom, type DomInkCandidate } from './ink-scan';

/**
 * off: nothing to print. unavailable: this device cannot print locally (the
 * service path prints instead). printing / failed: the print is up, or broke -
 * a broken print hides at once and the plain site shows (R8).
 */
export type PrintStatus = 'off' | 'printing' | 'unavailable' | 'failed';

interface PrintClockOptions {
  readonly stream: MediaStream | null;
  /** The chosen style's print row; null when the chosen style is not printed locally. */
  readonly print: StylePrint | null;
  readonly palette: PrintPalette | null;
  readonly rootRef: RefObject<HTMLElement | null>;
  readonly canvasRef: RefObject<HTMLCanvasElement | null>;
  readonly onMetrics?: (metrics: PrintMetrics) => void;
}

const rgbOf = (hex: string): Rgb => [
  Number.parseInt(hex.slice(1, 3), 16),
  Number.parseInt(hex.slice(3, 5), 16),
  Number.parseInt(hex.slice(5, 7), 16),
];

/** The inks, the screen and phase A's model-free lightness share. */
function setupOf(print: StylePrint, palette: PrintPalette): PrintSetup | null {
  const tile = print.cell >= 1 ? tileOf(print.ranks, print.cell) : null;
  if (print.cell >= 1 && !tile) return null;
  const inks: PrintInks = {
    paper: rgbOf(palette.paper),
    ink: rgbOf(palette.ink),
    spots: palette.spots.slice(0, SITE_DIFFUSION.printMaxSpots).map(rgbOf),
  };
  return {
    inks,
    tile,
    cell: print.cell,
    // Phase A prints without the model: the page's own lightness alone.
    keepLuma: 1,
    paperLight: lightnessOf(...inks.paper),
    inkLight: [inks.ink, ...inks.spots].map((colour) => lightnessOf(...colour)),
  };
}

/** What re-reads the page's semantic colours: anything that may have changed one. */
const RESCAN_EVENTS = [
  'pointerover',
  'focusin',
  'focusout',
  'transitionend',
  'animationend',
] as const;
/** What counts as an input for the latency number. */
const INPUT_EVENTS = ['pointermove', 'pointerdown', 'keydown', 'wheel'] as const;

/**
 * The print clock (docs/SITE_DIFFUSION.md §3a, phase A): every new capture
 * frame printed on this device, at display rate, through the style's own
 * screen and the page's own ink map - the capture never leaves the device.
 * Each display frame takes the newest captured frame (if there is one),
 * refreshes the ink map's geometry, and prints; the print canvas covers the
 * captured area.
 */
export function usePrintClock({
  stream,
  print,
  palette,
  rootRef,
  canvasRef,
  onMetrics,
}: PrintClockOptions): PrintStatus {
  const [status, setStatus] = useState<PrintStatus>('off');
  const metricsRef = useRef(onMetrics);
  metricsRef.current = onMetrics;

  useEffect(() => {
    const canvas = canvasRef.current;
    const root = rootRef.current;
    if (!stream || !print || !palette || !canvas || !root) {
      setStatus('off');
      return;
    }
    const setup = setupOf(print, palette);
    const printer = setup ? GlPrinter.create(canvas) : null;
    const source = printer ? frameSourceOf(stream) : null;
    if (!setup || !printer || !source) {
      printer?.destroy();
      setStatus('unavailable');
      return;
    }
    printer.configure(setup);

    let candidates: DomInkCandidate[] = [];
    let dirty = true;
    const markDirty = () => {
      dirty = true;
    };
    const observer = new MutationObserver(markDirty);
    observer.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden', 'open', 'data-state'],
    });
    RESCAN_EVENTS.forEach((type) => root.addEventListener(type, markDirty, { passive: true }));
    window.addEventListener('resize', markDirty, { passive: true });

    const display = rateWindow(SITE_DIFFUSION.printMetricsMs);
    const fresh = rateWindow(SITE_DIFFUSION.printMetricsMs);
    const latency = inputLatency(SITE_DIFFUSION.printLatencySamples);
    let latencySource: PrintMetrics['latencySource'] = null;
    const onInput = (event: Event) => latency.input(event.timeStamp);
    INPUT_EVENTS.forEach((type) =>
      window.addEventListener(type, onInput, { passive: true, capture: true })
    );

    const periodMs = 1000 / SITE_DIFFUSION.captureFps;
    let placed = '';
    let printed = false;
    let lastReport = performance.now();
    let frame = 0;
    let stopped = false;

    const fail = () => {
      stopped = true;
      canvas.removeAttribute('data-fresh');
      setStatus('failed');
    };

    const place = (visible: { x: number; y: number; width: number; height: number }) => {
      const key = `${visible.x},${visible.y},${visible.width},${visible.height}`;
      if (key === placed) return;
      placed = key;
      Object.assign(canvas.style, {
        left: `${visible.x}px`,
        top: `${visible.y}px`,
        width: `${visible.width}px`,
        height: `${visible.height}px`,
      });
    };

    const report = (now: number) => {
      const metrics: PrintMetrics = {
        displayFps: display.rate(now),
        captureFps: fresh.rate(now),
        inputLatencyMs: latency.median(),
        latencySource,
      };
      canvas.dataset.displayFps = metrics.displayFps.toFixed(0);
      canvas.dataset.captureFps = metrics.captureFps.toFixed(0);
      canvas.dataset.inputLatencyMs =
        metrics.inputLatencyMs === null ? '' : metrics.inputLatencyMs.toFixed(0);
      canvas.dataset.latencySource = metrics.latencySource ?? '';
      metricsRef.current?.(metrics);
    };

    const tick = (now: number) => {
      if (stopped) return;
      frame = requestAnimationFrame(tick);
      display.tick(now);
      if (printer.failed) {
        fail();
        return;
      }
      const captured = source.take();
      if (captured) {
        const size = frameSize(captured);
        try {
          printer.upload(captured.source, captured, size);
        } finally {
          captured.done();
        }
        if (dirty) {
          candidates = scanDom(root, palette).ink;
          dirty = false;
        }
        const visible = visibleArea(rectOf(root), {
          width: document.documentElement.clientWidth,
          height: window.innerHeight,
        });
        const map = inkMapOf(
          marksOf(candidates),
          { visible, frame: size, scroll: { x: window.scrollX, y: window.scrollY } },
          SITE_DIFFUSION.inkMapMaxBoxes
        );
        printer.inkMap(map);
        if (!printer.print(map.origin)) {
          fail();
          return;
        }
        place(visible);
        fresh.tick(now);
        const capturedAt = captureTimeOf(
          captured.stampMs,
          captured.arrivedAt,
          periodMs,
          SITE_DIFFUSION.captureStampPlausibleMs
        );
        latencySource = capturedAt.source;
        latency.printed(capturedAt.at, performance.now());
        // Shown again after a route change hid it (`hidePrint`): this frame is of the new page.
        if (!canvas.hasAttribute('data-fresh')) canvas.setAttribute('data-fresh', '');
        if (!printed) {
          printed = true;
          setStatus('printing');
        }
      }
      if (now - lastReport >= SITE_DIFFUSION.printMetricsMs) {
        lastReport = now;
        report(now);
      }
    };
    frame = requestAnimationFrame(tick);

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      RESCAN_EVENTS.forEach((type) => root.removeEventListener(type, markDirty));
      window.removeEventListener('resize', markDirty);
      INPUT_EVENTS.forEach((type) => window.removeEventListener(type, onInput, { capture: true }));
      source.close();
      printer.destroy();
      canvas.removeAttribute('data-fresh');
      setStatus('off');
    };
  }, [stream, print, palette, rootRef, canvasRef]);

  return status;
}
