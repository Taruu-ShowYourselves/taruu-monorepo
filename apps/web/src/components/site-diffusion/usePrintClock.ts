'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { frameSize, textureSize, type Size, type StylePrint } from '@/lib/site-diffusion/frame';
import {
  footprintPlaneOf,
  frameTonesOf,
  keyedOf,
  measureTones,
  type KeyedTones,
  type RgbFrame,
} from '@/lib/site-diffusion/ground-tones';
import type { PlacedGrounds, Rect } from '@/lib/site-diffusion/ink-map';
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
import type { Placer } from '@/lib/site-diffusion/motion';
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
import { PageMotion, type TrackedPose } from './page-motion';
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

/** The frame a texture request sends: the capture at the texture width. */
function textureFrameOf(captured: CapturedFrame, width: number): OffscreenCanvas | null {
  const size = textureSize(captured, width);
  if (size.width === 0 || captured.source instanceof ImageData) return null;
  const canvas = new OffscreenCanvas(size.width, size.height);
  // Kept in memory: its pixels are read back for the grounds' tones (phase G) and the JPEG.
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(captured.source, 0, 0, size.width, size.height);
  return canvas;
}

/** A canvas's pixels as RGB bytes. */
function rgbFrameOf(canvas: OffscreenCanvas): RgbFrame | null {
  const context = canvas.getContext('2d');
  if (!context) return null;
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const rgb = new Uint8Array(canvas.width * canvas.height * 3);
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    rgb[j] = data[i];
    rgb[j + 1] = data[i + 1];
    rgb[j + 2] = data[i + 2];
  }
  return { rgb, width: canvas.width, height: canvas.height };
}

/** A decoded texture's RGB bytes, as the printer uploads them: read on a canvas kept in memory. */
function textureRgbOf(bitmap: ImageBitmap): RgbFrame | null {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext('2d', { willReadFrequently: true })?.drawImage(bitmap, 0, 0);
  return rgbFrameOf(canvas);
}

/**
 * What a texture request keeps to measure its grounds' tones by when the
 * texture lands (phase G): the frame's ground keys, the frame it sent, and
 * its grounds' footprints on that frame.
 */
interface SentGrounds {
  readonly keys: readonly string[];
  readonly page: RgbFrame;
  readonly plane: Uint8Array;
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

/** What counts as an input for the latency number. */
const INPUT_EVENTS = ['pointermove', 'pointerdown', 'keydown', 'wheel'] as const;

/**
 * The print clock (docs/SITE_DIFFUSION.md §3a): every new capture frame
 * printed on this device, at display rate - a separated style through its own
 * screen and the page's own ink map, a blended one as the page with the
 * model's material over everything but the page's marks (phase C) and the
 * DOM's (phase D). Each display frame takes the newest captured frame (if
 * there is one), measures the ink map and the DOM's marks where they stood
 * when it was captured, and prints; the print canvas covers the captured area.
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
    // A separation reads the drums and photographs; a blend, the DOM's own marks.
    const wants = {
      regions: setup.kind === 'separate',
      marks: setup.kind === 'blend',
    };

    let stopped = false;
    const motion = new PageMotion(root, palette);

    /* Phase B: the texture clock. */
    let layers = noLayers<TrackedPose>();
    const requests = new Map<number, TrackedPose>();
    let revision = 0;
    const textures = rateWindow(SITE_DIFFUSION.printMetricsMs);
    const textureLag = spanWindow(SITE_DIFFUSION.printLatencySamples);
    /** A decoded texture held while a fade finishes, with its grounds' tones (phase G). */
    type Waiting = Omit<TextureLayer<TrackedPose>, 'slot' | 'landedAt'> & {
      readonly bitmap: ImageBitmap;
      readonly tones: KeyedTones | null;
    };
    /* Phase G: each ground key's page tone, measured latest, and each slot's layer's tones. */
    const grounded = setup.kind === 'blend' && setup.paper !== null;
    const pageTones = new Map<string, { readonly revision: number; readonly tone: Rgb }>();
    const slotTones: [KeyedTones | null, KeyedTones | null] = [null, null];
    const sent = new Map<number, SentGrounds>();
    let waiting: Waiting | null = null;
    const letGo = () => {
      waiting?.bitmap.close();
      waiting = null;
    };
    // The layout changed: no texture of the old one prints, nor one still on its way.
    const markStale = () => {
      layers = staled(performance.now());
      requests.clear();
      sent.clear();
      letGo();
    };
    invalidateRef.current = markStale;
    window.addEventListener('resize', markStale, { passive: true });

    /** A landed texture's grounds' tones: measured on the frame it answers and on itself. */
    const tonesOf = (grounds: SentGrounds | undefined, revision: number, bitmap: ImageBitmap) => {
      const material = grounds ? textureRgbOf(bitmap) : null;
      if (!grounds || !material) return null;
      const keyed = keyedOf(measureTones(grounds.page, grounds.plane, material), grounds.keys);
      keyed.page.forEach((tone, key) => {
        if ((pageTones.get(key)?.revision ?? -1) < revision) pageTones.set(key, { revision, tone });
      });
      return keyed;
    };
    const onTexture = (landedRevision: number, png: Uint8Array) => {
      const request = requests.get(landedRevision);
      const grounds = sent.get(landedRevision);
      for (const key of requests.keys()) if (key <= landedRevision) requests.delete(key);
      for (const key of sent.keys()) if (key <= landedRevision) sent.delete(key);
      if (!request || !isWanted(layers, landedRevision, request.at)) return;
      void createImageBitmap(new Blob([png as BlobPart], { type: 'image/png' }), {
        colorSpaceConversion: 'none',
        premultiplyAlpha: 'none',
      })
        .then((bitmap) => {
          if (stopped || !isWanted(layers, landedRevision, request.at)) {
            bitmap.close();
            return;
          }
          const at = performance.now();
          textures.tick(at);
          textureLag.add(at - request.at);
          if (waiting && waiting.revision > landedRevision) {
            bitmap.close();
            return;
          }
          letGo();
          waiting = {
            bitmap,
            revision: landedRevision,
            pose: request,
            size: { width: bitmap.width, height: bitmap.height },
            pixelsAt: request.at,
            tones: tonesOf(grounds, landedRevision, bitmap),
          };
        })
        .catch(() => undefined);
    };
    /** The waiting texture becomes the newest layer once no fade runs. */
    const promote = (now: number) => {
      if (!waiting || fading(layers, now)) return;
      const { bitmap, tones, ...texture } = waiting;
      waiting = null;
      if (
        isWanted(layers, texture.revision, texture.pixelsAt) &&
        now - texture.pixelsAt < SITE_DIFFUSION.textureMaxAgeMs
      ) {
        const slot = nextSlot(layers);
        printer.uploadModel(slot, bitmap, texture.size);
        slotTones[slot] = tones;
        layers = landed(layers, { ...texture, landedAt: now }, !reducedMotion);
      }
      bitmap.close();
    };
    const channel =
      print.texture && url && style ? openTextureChannel({ url, style, onTexture }) : null;
    const textureWidth = print.texture?.width ?? 0;

    const requestTexture = (
      frame: OffscreenCanvas,
      placer: Placer<Element>,
      visible: Rect,
      pixelsAt: number,
      grounds: { readonly placed: PlacedGrounds; readonly size: Size } | null
    ) => {
      if (!channel) return;
      const mine = ++revision;
      requests.set(mine, motion.poseAt(placer, pixelsAt, visible));
      // The frame sent, and its grounds' footprints on it, for the tones when it lands.
      const page = grounds ? rgbFrameOf(frame) : null;
      if (grounds && page) {
        const plane = footprintPlaneOf(grounds.size, page, grounds.placed.boxes);
        sent.set(mine, { keys: grounds.placed.keys, page, plane });
      }
      const phase = reducedMotion ? 0 : performance.now() / 1000 / SITE_DIFFUSION.driftPeriodS;
      channel.request(mine, phase, async () => {
        const blob = await frame.convertToBlob({
          type: 'image/jpeg',
          quality: SITE_DIFFUSION.jpegQuality,
        });
        return new Uint8Array(await blob.arrayBuffer());
      });
    };

    /**
     * The model's share of a print of a frame captured at `pixelsAt`; null:
     * none. With the frame's ground `keys` (phase G), each ground's page tone
     * and each layer's material over it.
     */
    const modelPrintOf = (
      visible: Rect,
      pixelsAt: number,
      now: number,
      keys: readonly string[] | null
    ): ModelPrint | null => {
      const shown = channel ? shownLayers(layers, now) : null;
      if (!shown) return null;
      const page = new Map(Array.from(pageTones, ([key, { tone }]) => [key, tone] as const));
      const tonesOfLayer = (layer: TextureLayer<TrackedPose> | null) =>
        layer ? slotTones[layer.slot] : null;
      const tones = keys
        ? frameTonesOf(keys, page, [tonesOfLayer(shown.current), tonesOfLayer(shown.previous)])
        : null;
      // Each texture's frame placed as the page stood when the printed frame was captured.
      const layerOf = (
        layer: TextureLayer<TrackedPose> | null,
        materials: ReadonlyMap<number, Rgb> | null
      ): ModelLayer | null => {
        if (!layer) return null;
        const warp = warpOf(layer.pose.frame, motion.nowFor(layer.pose, pixelsAt), layer.size);
        return warp ? { slot: layer.slot, warp, materials } : null;
      };
      const current = layerOf(shown.current, tones?.materials[0] ?? null);
      const previous = layerOf(shown.previous, tones?.materials[1] ?? null);
      if (!current && !previous) return null;
      const grounds = tones?.page ?? null;
      return {
        visible,
        current,
        previous,
        mix: shown.mix,
        keepLuma: print.keepLuma,
        grounds,
      };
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
      keys: readonly string[] | null;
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
        motion.sample(performance.now());
        // Every box where it stood when this frame's pixels were captured.
        const placer = motion.placerAt(capturedAt.at);
        const visible = motion.visibleAt(placer);
        // The frame's grounds (phase G): each mark read over the ground it sits on.
        const placed = grounded
          ? motion.grounds(placer, capturedAt.at, visible, size, SITE_DIFFUSION.inkMapMaxBoxes)
          : null;
        if (textureFrame) {
          const grounds = placed ? { placed, size } : null;
          requestTexture(textureFrame, placer, visible, capturedAt.at, grounds);
        }
        const map = motion.inkMap(
          placer,
          capturedAt.at,
          visible,
          size,
          wants,
          SITE_DIFFUSION.inkMapMaxBoxes
        );
        printer.inkMap(map);
        if (placed) printer.grounds(placed.boxes);
        const keys = placed?.keys ?? null;
        if (!printer.print(map.origin, modelPrintOf(visible, capturedAt.at, now, keys))) {
          fail();
          return;
        }
        last = {
          origin: map.origin,
          visible,
          pixelsAt: capturedAt.at,
          shown: shownKeyOf(channel ? shownLayers(layers, now) : null),
          keys,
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
          const model = modelPrintOf(last.visible, last.pixelsAt, now, last.keys);
          if (!printer.print(last.origin, model)) {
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
      motion.stop();
      window.removeEventListener('resize', markStale);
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
