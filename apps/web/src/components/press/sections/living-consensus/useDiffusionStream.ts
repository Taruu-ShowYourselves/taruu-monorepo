'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { packMessage, unpackMessage } from '@/lib/living-consensus/frame-protocol';
import {
  guideSize,
  isChromeKind,
  type GuideChrome,
  type GuideState,
} from '@/lib/living-consensus/guide';
import { reconnectDelayMs } from '@/lib/living-consensus/live';
import { DIFFUSION } from '@/lib/living-consensus/params';
import type { Viewport } from '@/lib/living-consensus/domain';
import { DiffusionLayer } from './diffusion-layer';
import { useSiteRestyling } from '@/components/site-diffusion/SiteDiffusionContext';

export type DiffusionStatus = 'off' | 'connecting' | 'streaming' | 'unavailable';

/**
 * Draws the guide sketch for this instant; false when there is nothing to
 * draw yet. The surround - the surface, where the field sits on it, and its
 * interface - is measured by the stream and handed in.
 */
export type GuideSketch = (
  context: OffscreenCanvasRenderingContext2D,
  size: Viewport,
  surround: Pick<GuideState, 'surface' | 'origin' | 'chrome'>
) => boolean;

interface DiffusionStreamOptions {
  /** The frame service's WebSocket URL; no URL, no layer. */
  readonly url: string | null;
  /** Off while the field is not watched. */
  readonly enabled: boolean;
  readonly reducedMotion: boolean;
  /** The whole desk: the frame covers it, field and interface alike. */
  readonly deskRef: RefObject<HTMLElement | null>;
  /** Where the field sits on the desk; the desk itself when there is none. */
  readonly fieldRef?: RefObject<HTMLElement | null>;
  readonly displayRef: RefObject<HTMLCanvasElement | null>;
  readonly sketch: GuideSketch;
}

interface Clip {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

const UNCLIPPED: Clip = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };

const intersect = (a: Clip, b: Clip): Clip => ({
  left: Math.max(a.left, b.left),
  top: Math.max(a.top, b.top),
  right: Math.min(a.right, b.right),
  bottom: Math.min(a.bottom, b.bottom),
});

/**
 * What an element clips its content to, per axis - nothing on an axis whose
 * overflow is visible. A scrolled panel's rows outside its box are not on screen.
 */
function ownClip(element: Element): Clip {
  const { overflowX, overflowY } = getComputedStyle(element);
  if (overflowX === 'visible' && overflowY === 'visible') return UNCLIPPED;
  const rect = element.getBoundingClientRect();
  return {
    left: overflowX === 'visible' ? -Infinity : rect.left,
    right: overflowX === 'visible' ? Infinity : rect.right,
    top: overflowY === 'visible' ? -Infinity : rect.top,
    bottom: overflowY === 'visible' ? Infinity : rect.bottom,
  };
}

/**
 * The desk's interface as the sketch sees it: every `data-guide-chrome` box,
 * cut to the part the reader can see - inside every clipping ancestor up to
 * the desk and inside the desk itself; a box with nothing left is dropped.
 */
function readChrome(desk: HTMLElement, origin: DOMRect): GuideChrome[] {
  // Ancestors are shared by many rows; each one's clip is read once per sketch.
  const clips = new Map<Element, Clip>();
  const clipOf = (element: Element): Clip => {
    const known = clips.get(element);
    if (known) return known;
    const parent = element === desk ? null : element.parentElement;
    const clip = intersect(ownClip(element), parent ? clipOf(parent) : UNCLIPPED);
    clips.set(element, clip);
    return clip;
  };
  const chrome: GuideChrome[] = [];
  desk.querySelectorAll<HTMLElement>('[data-guide-chrome]').forEach((element) => {
    const kind = element.dataset.guideChrome;
    if (!isChromeKind(kind) || !element.parentElement) return;
    const visible = intersect(
      intersect(element.getBoundingClientRect(), clipOf(element.parentElement)),
      origin
    );
    if (visible.right <= visible.left || visible.bottom <= visible.top) return;
    const pressure = Number(element.dataset.guidePressure);
    chrome.push({
      kind,
      pressure: Number.isFinite(pressure) ? pressure : undefined,
      box: {
        left: visible.left - origin.left,
        top: visible.top - origin.top,
        right: visible.right - origin.left,
        bottom: visible.bottom - origin.top,
      },
    });
  });
  return chrome;
}

/**
 * The diffusion stream (spec §15-16). Self-paced: the next guide sketch leaves
 * the moment the last frame lands, so the stream runs as fast as the service
 * renders and never queues. The guide is the whole desk at this instant - the
 * caller's sketch of its data, and the interface around it read off the DOM -
 * so the frame paints what the reader sees; the phase advances the service's noise loop so
 * the illustration keeps drifting while the sketch holds it in place. Under
 * reduced motion the phase stands still and the stream only refines, at most
 * once a second. Any failure leaves the procedural field as it was.
 */
export function useDiffusionStream({
  url,
  enabled,
  reducedMotion,
  deskRef,
  fieldRef,
  displayRef,
  sketch,
}: DiffusionStreamOptions) {
  const [status, setStatus] = useState<DiffusionStatus>('off');
  const counters = useRef({ frames: 0, since: 0, lastLatencyMs: 0 });
  // The whole-site restyle already paints this field; one device serves one stream.
  const siteRestyling = useSiteRestyling();
  const streaming = enabled && !siteRestyling;
  // The sketch is read at send time, so a new closure never restarts the stream.
  const sketchRef = useRef(sketch);
  useEffect(() => {
    sketchRef.current = sketch;
  }, [sketch]);

  const layerRef = useRef<DiffusionLayer | null>(null);
  useEffect(() => {
    const canvas = displayRef.current;
    if (!canvas) return;
    const layer = new DiffusionLayer();
    layer.mount(canvas);
    layerRef.current = layer;
    return () => {
      layer.destroy();
      layerRef.current = null;
    };
  }, [displayRef]);

  useEffect(() => {
    if (!url || !streaming || typeof OffscreenCanvas === 'undefined') {
      setStatus('off');
      return;
    }
    let disposed = false;
    let socket: WebSocket | null = null;
    // Each connection is a generation: work begun under an earlier one (an
    // encode, a decode) finds a newer number when it resumes and is dropped,
    // so it never spends a slot, sends, or paints on behalf of a dead socket.
    let generation = 0;
    let inFlight = 0;
    let revision = 0;
    let shownRevision = -1;
    let attempt = 0;
    let retry: ReturnType<typeof setTimeout> | null = null;
    const idle = new Set<ReturnType<typeof setTimeout>>();
    let first = true;
    let shownSurface: Viewport = { width: 0, height: 0 };
    counters.current = {
      frames: 0,
      since: performance.now(),
      lastLatencyMs: 0,
    };

    const live = (ws: WebSocket, of: number) =>
      !disposed && of === generation && socket === ws && ws.readyState === WebSocket.OPEN;

    /**
     * The next pump, paced like the stream: the next animation frame, or the
     * refine interval under reduced motion. Also the retry for a pump that had
     * nothing to send yet, so the stream never stalls waiting on itself.
     */
    const next = () => {
      if (disposed) return;
      if (reducedMotion) {
        const timer = setTimeout(() => {
          idle.delete(timer);
          void pump();
        }, DIFFUSION.idleRefineMs);
        idle.add(timer);
      } else {
        requestAnimationFrame(() => void pump());
      }
    };

    const pump = async () => {
      const ws = socket;
      const of = generation;
      if (!ws || !live(ws, of) || inFlight >= DIFFUSION.maxInFlight) return;
      const desk = deskRef.current;
      const field = fieldRef?.current ?? desk;
      // Not laid out yet, or nothing to draw yet: try again on the next beat.
      if (!desk || !field) return next();
      const deskRect = desk.getBoundingClientRect();
      const fieldRect = field.getBoundingClientRect();
      const surface = {
        width: Math.round(deskRect.width),
        height: Math.round(deskRect.height),
      };
      if (surface.width === 0 || surface.height === 0) return next();
      if (surface.width !== shownSurface.width || surface.height !== shownSurface.height) {
        layerRef.current?.resize(surface);
        shownSurface = surface;
      }
      const size = guideSize(surface);
      const canvas = new OffscreenCanvas(size.width, size.height);
      const context = canvas.getContext('2d');
      if (!context) return;
      const drawn = sketchRef.current(context, size, {
        surface,
        origin: {
          x: fieldRect.left - deskRect.left,
          y: fieldRect.top - deskRect.top,
        },
        chrome: readChrome(desk, deskRect),
      });
      if (!drawn) return next();
      inFlight += 1;
      let sent = false;
      try {
        const blob = await canvas.convertToBlob({ type: 'image/png' });
        const png = new Uint8Array(await blob.arrayBuffer());
        if (!live(ws, of)) return;
        revision += 1;
        const phase = reducedMotion ? 0 : performance.now() / 1000 / DIFFUSION.driftPeriodS;
        ws.send(
          packMessage({ type: 'render', revision, control: DIFFUSION.controlScale, phase }, png)
        );
        sent = true;
      } catch {
        /* An encode that fails gives its slot back below; the next beat tries again. */
      } finally {
        // An unsent guide frees its slot - but only in its own generation; a
        // reconnect already started the count over.
        if (!sent && of === generation) {
          inFlight = Math.max(0, inFlight - 1);
          next();
        }
      }
    };

    const connect = () => {
      if (disposed) return;
      setStatus('connecting');
      const ws = new WebSocket(url);
      const of = ++generation;
      ws.binaryType = 'arraybuffer';
      socket = ws;
      ws.onopen = () => {
        if (!live(ws, of)) return;
        attempt = 0;
        inFlight = 0;
        void pump();
        if (!reducedMotion) void pump();
      };
      ws.onmessage = async (event) => {
        if (!live(ws, of)) return;
        const message = unpackMessage(event.data as ArrayBuffer);
        inFlight = Math.max(0, inFlight - 1);
        if (!message || message.header.type !== 'frame') {
          next();
          return;
        }
        const { revision: frameRevision, latencyMs } = message.header;
        try {
          const bitmap = await createImageBitmap(
            new Blob([message.payload as BlobPart], { type: 'image/jpeg' })
          );
          // Decodes overlap: a frame older than the one on screen, or one
          // from a connection since closed, is never shown.
          if (!live(ws, of) || frameRevision <= shownRevision) {
            bitmap.close();
            return;
          }
          shownRevision = frameRevision;
          layerRef.current?.show(bitmap, first || reducedMotion);
          first = false;
          counters.current.frames += 1;
          counters.current.lastLatencyMs = latencyMs;
          setStatus('streaming');
        } catch {
          /* A frame that will not decode is skipped; the next one follows. */
        } finally {
          if (live(ws, of)) next();
        }
      };
      ws.onclose = () => {
        if (disposed || socket !== ws) return;
        socket = null;
        generation += 1;
        inFlight = 0;
        setStatus('unavailable');
        retry = setTimeout(() => {
          retry = null;
          attempt += 1;
          connect();
        }, reconnectDelayMs(attempt));
      };
    };

    connect();

    return () => {
      disposed = true;
      if (retry) clearTimeout(retry);
      idle.forEach(clearTimeout);
      idle.clear();
      socket?.close();
      socket = null;
      layerRef.current?.clear();
      setStatus('off');
    };
  }, [url, streaming, reducedMotion, deskRef, fieldRef]);

  const metrics = () => {
    const { frames, since, lastLatencyMs } = counters.current;
    const seconds = Math.max(0.001, (performance.now() - since) / 1000);
    return { frames, fps: frames / seconds, lastLatencyMs };
  };

  return { status, metrics };
}
