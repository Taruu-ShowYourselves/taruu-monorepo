'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { frameSize, textureSize, type StylePrint } from '@/lib/site-diffusion/frame';
import { inkMapOf, visibleArea, type Rect } from '@/lib/site-diffusion/ink-map';
import {
  fading,
  isWanted,
  landed,
  nextSlot,
  noLayers,
  shownLayers,
  staled,
  type ShownLayers,
  type TextureLayer,
} from '@/lib/site-diffusion/model-layers';
import { warpOf } from '@/lib/site-diffusion/model-warp';
import {
  pruneSamples,
  scrollAt,
  type FramePose,
  type ScrollSample,
} from '@/lib/site-diffusion/motion';
import type { PrintPalette } from '@/lib/site-diffusion/palette';
import type { PrintInks, Rgb } from '@/lib/site-diffusion/print-cpu';
import {
  GlPrinter,
  type ModelLayer,
  type ModelPrint,
  type PrintSetup,
} from '@/lib/site-diffusion/print-gl';
import { lightnessOf } from '@/lib/site-diffusion/print-lab';
import {
  captureTimeOf,
  inputLatency,
  rateWindow,
  spanWindow,
  type PrintMetrics,
} from '@/lib/site-diffusion/print-metrics';
import { tileOf } from '@/lib/site-diffusion/print-tile';
import { SITE_DIFFUSION } from '@/lib/site-diffusion/params';
import { frameSourceOf, type CapturedFrame } from './capture-frames';
import { marksOf, rectOf, scanDom, type DomInkCandidate } from './ink-scan';
import { openTextureChannel } from './texture-channel';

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
  /** The service, and the chosen style's id: where model textures come from (phase B). */
  readonly url: string | null;
  readonly style: string | null;
  readonly reducedMotion: boolean;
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

/** The print clock's state, and what a new route calls: no texture of the old layout prints. */
export interface PrintClock {
  readonly status: PrintStatus;
  readonly invalidate: () => void;
}

/** A texture's frame: how the page stood, and the anchored surfaces to find again now. */
interface TexturePose {
  readonly frame: FramePose;
  readonly pinned: readonly Element[];
}

/** The frame a texture request sends: the capture at the texture width. */
function textureFrameOf(captured: CapturedFrame, width: number): OffscreenCanvas | null {
  const size = textureSize(captured, width);
  if (size.width === 0 || captured.source instanceof ImageData) return null;
  const canvas = new OffscreenCanvas(size.width, size.height);
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.drawImage(captured.source, 0, 0, size.width, size.height);
  return canvas;
}

/** The print's terms: a separation's inks and screen, or a blend's shares and paper. */
function setupOf(print: StylePrint, palette: PrintPalette): PrintSetup | null {
  if (print.kind === 'blend') {
    const { keepLuma, keepChroma, chromaHeadroom } = print;
    return {
      kind: 'blend',
      terms: { keepLuma, keepChroma, chromaHeadroom },
      paper: rgbOf(palette.paper),
    };
  }
  const tile = print.cell >= 1 ? tileOf(print.ranks, print.cell) : null;
  if (print.cell >= 1 && !tile) return null;
  const inks: PrintInks = {
    paper: rgbOf(palette.paper),
    ink: rgbOf(palette.ink),
    spots: palette.spots.slice(0, SITE_DIFFUSION.printMaxSpots).map(rgbOf),
  };
  return {
    kind: 'separate',
    inks,
    tile,
    cell: print.cell,
    paperLight: lightnessOf(...inks.paper),
    inkLight: [inks.ink, ...inks.spots].map((colour) => lightnessOf(...colour)),
  };
}

/** Which layers a print showed, and how far between them: a change is worth a reprint. */
const shownKeyOf = <Pose>(shown: ShownLayers<Pose> | null): string =>
  shown ? `${shown.current?.revision}:${shown.previous?.revision}:${shown.mix}` : '';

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
 * The print clock (docs/SITE_DIFFUSION.md §3a): every new capture frame
 * printed on this device, at display rate - a separated style through its own
 * screen and the page's own ink map, a blended one as the page with the
 * model's material over everything but the page's marks (phase C). Each
 * display frame takes the newest captured frame (if there is one), refreshes
 * the ink map's geometry, and prints; the print canvas covers the captured
 * area.
 *
 * Beside it runs the texture clock (phase B) when the service serves this
 * client's print contract: a model-width copy of a captured frame goes out
 * whenever the texture channel has room, and the model's RGB comes back as a
 * texture, warped from where its frame stood to where the printed frame
 * stands. A texture that lands while a fade runs waits for it (the newest
 * waiting only). When the model's share changes - a fade, a texture landing or
 * growing too old - with no new capture, the last frame prints again; with no
 * fresh texture the page prints alone.
 */
export function usePrintClock({
  stream,
  print,
  url,
  style,
  reducedMotion,
  palette,
  rootRef,
  canvasRef,
  onMetrics,
}: PrintClockOptions): PrintClock {
  const [status, setStatus] = useState<PrintStatus>('off');
  const metricsRef = useRef(onMetrics);
  metricsRef.current = onMetrics;
  const invalidateRef = useRef<() => void>(() => undefined);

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

    let stopped = false;
    let candidates: DomInkCandidate[] = [];
    let anchors: Element[] = [];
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

    /* Phase B: the texture clock. */
    let layers = noLayers<TexturePose>();
    const requests = new Map<number, TexturePose & { readonly pixelsAt: number }>();
    let revision = 0;
    const textures = rateWindow(SITE_DIFFUSION.printMetricsMs);
    const textureLag = spanWindow(SITE_DIFFUSION.printLatencySamples);
    /** A decoded texture held while a fade finishes. */
    type Waiting = Omit<TextureLayer<TexturePose>, 'slot' | 'landedAt'> & {
      readonly bitmap: ImageBitmap;
    };
    let waiting: Waiting | null = null;
    const letGo = () => {
      waiting?.bitmap.close();
      waiting = null;
    };
    /* The window's scroll over time: a frame stood at the scroll its pixels were captured at. */
    let samples: ScrollSample[] = [{ at: performance.now(), x: window.scrollX, y: window.scrollY }];
    const onScroll = () => {
      const at = performance.now();
      samples = pruneSamples(
        [...samples, { at, x: window.scrollX, y: window.scrollY }],
        at,
        SITE_DIFFUSION.frameTimeoutMs
      );
    };
    // The layout changed: no texture of the old one prints, nor one still on its way.
    const markStale = () => {
      layers = staled(performance.now());
      requests.clear();
      letGo();
    };
    const onResize = () => {
      markDirty();
      markStale();
    };
    invalidateRef.current = markStale;
    window.addEventListener('resize', onResize, { passive: true });

    const onTexture = (landedRevision: number, png: Uint8Array) => {
      const request = requests.get(landedRevision);
      for (const key of requests.keys()) if (key <= landedRevision) requests.delete(key);
      if (!request || !isWanted(layers, landedRevision, request.pixelsAt)) return;
      void createImageBitmap(new Blob([png as BlobPart], { type: 'image/png' }), {
        colorSpaceConversion: 'none',
        premultiplyAlpha: 'none',
      })
        .then((bitmap) => {
          if (stopped || !isWanted(layers, landedRevision, request.pixelsAt)) {
            bitmap.close();
            return;
          }
          const at = performance.now();
          textures.tick(at);
          textureLag.add(at - request.pixelsAt);
          if (waiting && waiting.revision > landedRevision) {
            bitmap.close();
            return;
          }
          letGo();
          waiting = {
            bitmap,
            revision: landedRevision,
            pose: { frame: request.frame, pinned: request.pinned },
            size: { width: bitmap.width, height: bitmap.height },
            pixelsAt: request.pixelsAt,
          };
        })
        .catch(() => undefined);
    };
    /** The waiting texture becomes the newest layer once no fade runs. */
    const promote = (now: number) => {
      if (!waiting || fading(layers, now)) return;
      const { bitmap, ...texture } = waiting;
      waiting = null;
      if (
        isWanted(layers, texture.revision, texture.pixelsAt) &&
        now - texture.pixelsAt < SITE_DIFFUSION.textureMaxAgeMs
      ) {
        printer.uploadModel(nextSlot(layers), bitmap, texture.size);
        layers = landed(layers, { ...texture, landedAt: now }, !reducedMotion);
      }
      bitmap.close();
    };
    const channel =
      print.texture && url && style ? openTextureChannel({ url, style, onTexture }) : null;
    const textureWidth = print.texture?.width ?? 0;
    if (channel) window.addEventListener('scroll', onScroll, { passive: true });

    const requestTexture = (frame: OffscreenCanvas, visible: Rect, pixelsAt: number) => {
      if (!channel) return;
      const pinned = anchors.filter((element) => element.isConnected);
      const pose: FramePose = {
        visible,
        scroll: scrollAt(samples, pixelsAt),
        anchors: pinned.map(rectOf),
      };
      const mine = ++revision;
      requests.set(mine, { frame: pose, pinned, pixelsAt });
      const phase = reducedMotion ? 0 : performance.now() / 1000 / SITE_DIFFUSION.driftPeriodS;
      channel.request(mine, phase, async () => {
        const blob = await frame.convertToBlob({
          type: 'image/jpeg',
          quality: SITE_DIFFUSION.jpegQuality,
        });
        return new Uint8Array(await blob.arrayBuffer());
      });
    };

    /** The model's share of a print of a frame captured at `pixelsAt`; null: none. */
    const modelPrintOf = (visible: Rect, pixelsAt: number, now: number): ModelPrint | null => {
      const shown = channel ? shownLayers(layers, now) : null;
      if (!shown) return null;
      const scroll = scrollAt(samples, pixelsAt);
      const layerOf = (layer: TextureLayer<TexturePose> | null): ModelLayer | null => {
        if (!layer) return null;
        const warp = warpOf(
          layer.pose.frame,
          {
            scroll,
            anchors: layer.pose.pinned.map((element) =>
              element.isConnected ? rectOf(element) : null
            ),
          },
          layer.size
        );
        return warp ? { slot: layer.slot, warp } : null;
      };
      const current = layerOf(shown.current);
      const previous = layerOf(shown.previous);
      if (!current && !previous) return null;
      return { visible, current, previous, mix: shown.mix, keepLuma: print.keepLuma };
    };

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
    /** The frame on the printer, for a reprint when only the model's share changed. */
    let last: {
      origin: readonly [number, number];
      visible: Rect;
      pixelsAt: number;
      shown: string;
    } | null = null;
    let lastReport = performance.now();
    let frame = 0;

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
        textureFps: channel ? textures.rate(now) : null,
        textureLagMs: channel ? textureLag.median() : null,
      };
      canvas.dataset.displayFps = metrics.displayFps.toFixed(0);
      canvas.dataset.captureFps = metrics.captureFps.toFixed(0);
      canvas.dataset.inputLatencyMs =
        metrics.inputLatencyMs === null ? '' : metrics.inputLatencyMs.toFixed(0);
      canvas.dataset.latencySource = metrics.latencySource ?? '';
      canvas.dataset.textureFps =
        metrics.textureFps === null ? '' : metrics.textureFps.toFixed(0);
      canvas.dataset.textureLagMs =
        metrics.textureLagMs === null ? '' : metrics.textureLagMs.toFixed(0);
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
      if (channel) promote(now);
      const captured = source.take();
      if (captured) {
        const size = frameSize(captured);
        const capturedAt = captureTimeOf(
          captured.stampMs,
          captured.arrivedAt,
          periodMs,
          SITE_DIFFUSION.captureStampPlausibleMs
        );
        let textureFrame: OffscreenCanvas | null = null;
        try {
          printer.upload(captured.source, captured, size);
          // A model-width copy, drawn before the frame is released, when the channel has room.
          if (channel?.canSend()) textureFrame = textureFrameOf(captured, textureWidth);
        } finally {
          captured.done();
        }
        if (dirty) {
          ({ ink: candidates, anchors } = scanDom(root, palette));
          dirty = false;
        }
        const visible = visibleArea(rectOf(root), {
          width: document.documentElement.clientWidth,
          height: window.innerHeight,
        });
        if (textureFrame) requestTexture(textureFrame, visible, capturedAt.at);
        const map = inkMapOf(
          marksOf(candidates),
          { visible, frame: size, scroll: { x: window.scrollX, y: window.scrollY } },
          SITE_DIFFUSION.inkMapMaxBoxes
        );
        printer.inkMap(map);
        if (!printer.print(map.origin, modelPrintOf(visible, capturedAt.at, now))) {
          fail();
          return;
        }
        last = {
          origin: map.origin,
          visible,
          pixelsAt: capturedAt.at,
          shown: shownKeyOf(channel ? shownLayers(layers, now) : null),
        };
        place(visible);
        fresh.tick(now);
        latencySource = capturedAt.source;
        latency.printed(capturedAt.at, performance.now());
        // Shown again after a route change hid it (`hidePrint`): this frame is of the new page.
        if (!canvas.hasAttribute('data-fresh')) canvas.setAttribute('data-fresh', '');
        if (!printed) {
          printed = true;
          setStatus('printing');
        }
      } else if (last && channel) {
        const shown = shownKeyOf(shownLayers(layers, now));
        if (shown !== last.shown) {
          last = { ...last, shown };
          if (!printer.print(last.origin, modelPrintOf(last.visible, last.pixelsAt, now))) {
            fail();
            return;
          }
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
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll);
      invalidateRef.current = () => undefined;
      channel?.close();
      letGo();
      INPUT_EVENTS.forEach((type) => window.removeEventListener(type, onInput, { capture: true }));
      source.close();
      printer.destroy();
      canvas.removeAttribute('data-fresh');
      setStatus('off');
    };
  }, [stream, print, url, style, reducedMotion, palette, rootRef, canvasRef]);

  const invalidate = useCallback(() => invalidateRef.current(), []);
  return { status, invalidate };
}
