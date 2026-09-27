'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { packMessage, unpackMessage } from '@/lib/living-consensus/frame-protocol';
import { reconnectDelayMs } from '@/lib/living-consensus/live';
import { frameSize } from '@/lib/site-diffusion/frame';
import { inkMapOf, visibleArea, type Rect } from '@/lib/site-diffusion/ink-map';
import {
  placementOf,
  pruneSamples,
  scrollAt,
  type FramePose,
  type ScrollSample,
} from '@/lib/site-diffusion/motion';
import { readPalette } from '@/lib/site-diffusion/palette';
import { SITE_DIFFUSION } from '@/lib/site-diffusion/params';
import { DiffusionLayer, type FrameDraw } from '../press/sections/living-consensus/diffusion-layer';
import { marksOf, rectOf, scanDom, type DomInkCandidate } from './ink-scan';

export type RestyleStatus =
  | 'off'
  | 'requesting'
  | 'connecting'
  | 'streaming'
  | 'reconnecting'
  | 'unsupported'
  | 'denied';

/* Element Capture (Chrome): restrict a tab-capture track to one element's pixels. */
interface RestrictionTargetStatic {
  fromElement(element: Element): Promise<unknown>;
}
interface RestrictableTrack extends MediaStreamTrack {
  restrictTo(target: unknown): Promise<void>;
}

const restrictionTarget = (): RestrictionTargetStatic | null =>
  (globalThis as { RestrictionTarget?: RestrictionTargetStatic }).RestrictionTarget ?? null;

/** Tab-capture tracks are `BrowserCaptureMediaStreamTrack`s; `restrictTo` lives there. */
const canRestrictTracks = (): boolean => {
  const Track = (globalThis as { BrowserCaptureMediaStreamTrack?: { prototype: object } })
    .BrowserCaptureMediaStreamTrack;
  return Track !== undefined && 'restrictTo' in Track.prototype;
};

/**
 * Element Capture is required, not preferred: a crop or a whole-tab capture
 * would include the overlay itself and feed every frame back into the next
 * (docs/SITE_DIFFUSION.md R7).
 */
export const isRestyleSupported = (): boolean =>
  typeof window !== 'undefined' &&
  typeof navigator.mediaDevices?.getDisplayMedia === 'function' &&
  restrictionTarget() !== null &&
  typeof OffscreenCanvas !== 'undefined' &&
  canRestrictTracks();

interface SiteRestyleOptions {
  readonly url: string;
  readonly rootRef: RefObject<HTMLElement | null>;
  readonly displayRef: RefObject<HTMLCanvasElement | null>;
  readonly style: string | null;
  readonly reducedMotion: boolean;
  /**
   * The chosen style prints on this device (docs/SITE_DIFFUSION.md §3a): the
   * capture is kept for the print clock and nothing is sent to the service.
   */
  readonly local: boolean;
}

/**
 * Site Diffusion's stream: the site root's own pixels, captured as the tab
 * renders them, restyled by the service and shown over the page. Self-paced,
 * latest-wins, generation-guarded - the living-consensus stream contract -
 * with the page frame as the request instead of a sketch.
 *
 * The overlay only ever shows a frame of the page as it is now. While the
 * window scrolls it stays on, motion-compensated: each frame is drawn with the
 * page's flow shifted by the scroll since its pixels were captured, and its
 * anchored surfaces (fixed, sticky) cut out and drawn where they are now.
 * Resizing or navigating (`invalidate`) changes the layout itself, so it hides
 * the overlay at once, and only a frame whose pixels were presented after the
 * change shows it again - freshness is the captured video frame's own
 * presentation time, not the request number. A frame the
 * service does not answer in time is given up for good, so a stalled service
 * shows the live page. Each request carries the print palette (from the
 * tokens) and the ink map (from the DOM), for styles that separate.
 */
export function useSiteRestyle({
  url,
  rootRef,
  displayRef,
  style,
  reducedMotion,
  local,
}: SiteRestyleOptions) {
  const [status, setStatus] = useState<RestyleStatus>('off');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const counters = useRef({ frames: 0, since: 0, lastLatencyMs: 0 });
  /** Bumped by every stop and by unmount: an acquisition that outlives its ticket is released. */
  const ticketRef = useRef(0);
  const acquiringRef = useRef(false);
  /** Set by the stream effect: marks every frame captured so far as stale. */
  const invalidateRef = useRef<() => void>(() => undefined);

  const layerRef = useRef<DiffusionLayer | null>(null);
  useEffect(() => {
    const canvas = displayRef.current;
    if (!canvas) return;
    const layer = new DiffusionLayer(SITE_DIFFUSION.crossfadeMs);
    layer.mount(canvas);
    layerRef.current = layer;
    const fit = () => layer.resize({ width: window.innerWidth, height: window.innerHeight });
    fit();
    window.addEventListener('resize', fit);
    return () => {
      window.removeEventListener('resize', fit);
      layer.destroy();
      layerRef.current = null;
    };
  }, [displayRef]);

  /** Shows or hides the overlay synchronously - before the next paint, never a stale one. */
  const setFresh = useCallback(
    (fresh: boolean) => displayRef.current?.toggleAttribute('data-fresh', fresh),
    [displayRef]
  );

  /** Must run inside the reader's click: capture needs a user gesture. */
  const start = useCallback(async () => {
    const root = rootRef.current;
    const Target = restrictionTarget();
    if (!root || !Target || !isRestyleSupported()) {
      setStatus('unsupported');
      return;
    }
    if (acquiringRef.current) return;
    acquiringRef.current = true;
    const ticket = ++ticketRef.current;
    setStatus('requesting');
    let media: MediaStream | null = null;
    const release = () => media?.getTracks().forEach((track) => track.stop());
    try {
      media = await navigator.mediaDevices.getDisplayMedia({
        // The pointer is never captured: the ink cursor answers it outside the frame.
        video: { frameRate: SITE_DIFFUSION.captureFps, cursor: 'never' } as MediaTrackConstraints,
        audio: false,
        preferCurrentTab: true,
        selfBrowserSurface: 'include',
        surfaceSwitching: 'exclude',
        monitorTypeSurfaces: 'exclude',
      } as DisplayMediaStreamOptions);
      const [track] = media.getVideoTracks() as RestrictableTrack[];
      if (!track) throw new DOMException('No video track', 'NotSupportedError');
      await track.restrictTo(await Target.fromElement(root));
      if (ticket !== ticketRef.current) {
        release();
        return;
      }
      track.addEventListener('ended', () => setStream(null));
      setStream(media);
    } catch (error) {
      // A capture that is not restricted to the site root is never used (R7).
      release();
      if (ticket === ticketRef.current) {
        setStatus(
          error instanceof DOMException && error.name === 'NotAllowedError'
            ? 'denied'
            : 'unsupported'
        );
      }
    } finally {
      acquiringRef.current = false;
    }
  }, [rootRef]);

  const stop = useCallback(() => {
    ticketRef.current += 1;
    setFresh(false);
    setStream((current) => {
      current?.getTracks().forEach((track) => track.stop());
      return null;
    });
  }, [setFresh]);

  const invalidate = useCallback(() => invalidateRef.current(), []);

  useEffect(() => {
    if (!stream || !style || local) {
      layerRef.current?.clear();
      setFresh(false);
      setStatus((current) => (current === 'denied' || current === 'unsupported' ? current : 'off'));
      return;
    }

    const root = rootRef.current;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    void video.play().catch(() => undefined);

    const palette = readPalette((token) =>
      getComputedStyle(document.documentElement).getPropertyValue(token)
    );
    const header = palette
      ? { paper: palette.paper, ink: palette.ink, spots: palette.spots }
      : undefined;

    /* The ink map's candidates: re-read when the DOM changes, at most once per scan period. */
    let candidates: DomInkCandidate[] = [];
    let anchors: Element[] = [];
    let scanDirty = true;
    let lastScan = -Infinity;
    const observer = new MutationObserver(() => {
      scanDirty = true;
    });
    if (root) {
      observer.observe(root, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['class', 'style', 'hidden', 'open', 'data-state'],
      });
    }
    /* The window's scroll over time: a frame is placed by the scroll its pixels were captured at. */
    let samples: ScrollSample[] = [{ at: performance.now(), x: window.scrollX, y: window.scrollY }];

    /** What a snapshot sends (the ink map) and keeps (how the page stood: its pose). */
    const survey = (size: { width: number; height: number }, pixelsAt: number) => {
      if (!root) return null;
      const now = performance.now();
      if (palette && scanDirty && now - lastScan >= SITE_DIFFUSION.inkMapScanMs) {
        ({ ink: candidates, anchors } = scanDom(root, palette));
        scanDirty = false;
        lastScan = now;
      }
      const visible = visibleArea(rectOf(root), {
        width: document.documentElement.clientWidth,
        height: window.innerHeight,
      });
      const scroll = scrollAt(samples, pixelsAt);
      const pinned = anchors.filter((element) => element.isConnected);
      const pose: FramePose = { visible, scroll, anchors: pinned.map(rectOf) };
      const map = palette
        ? inkMapOf(
            marksOf(candidates),
            { visible, frame: size, scroll },
            SITE_DIFFUSION.inkMapMaxBoxes
          )
        : undefined;
      return { map, pose, pinned };
    };

    /** Draws a frame against the page as it stands at paint time. */
    const placed =
      (pose: FramePose, pinned: readonly Element[]): FrameDraw =>
      (context, image, width, height) => {
        const now = {
          scroll: { x: window.scrollX, y: window.scrollY },
          anchors: pinned.map((element): Rect | null =>
            element.isConnected ? rectOf(element) : null
          ),
        };
        const { base, holes, patches } = placementOf(pose, now, {
          width: image.width,
          height: image.height,
        });
        // The flow, minus where anchored surfaces were: they are drawn where they are.
        context.save();
        context.beginPath();
        context.rect(0, 0, width, height);
        for (const hole of holes) context.rect(hole.x, hole.y, hole.width, hole.height);
        context.clip('evenodd');
        context.drawImage(image, base.x, base.y, base.width, base.height);
        context.restore();
        for (const { source, target } of patches) {
          if (source.width <= 0 || source.height <= 0) continue;
          context.drawImage(
            image,
            source.x,
            source.y,
            source.width,
            source.height,
            target.x,
            target.y,
            target.width,
            target.height
          );
        }
      };

    /* The newest frame the capture has presented: a snapshot is only worth taking of a new one. */
    const presented = { count: 0, at: 0 };
    let snapshotOf = -1;
    // Frame callbacks fire only for a composited video - not this detached one in
    // every engine - so they are trusted only once one has actually arrived.
    const tracksFrames = () => presented.count > 0;
    /** Without them, a snapshot's pixels may be one capture period older than the snapshot. */
    const capturePeriodMs = 1000 / SITE_DIFFUSION.captureFps;
    const onFrame = (now: number, metadata: VideoFrameCallbackMetadata) => {
      presented.count = metadata.presentedFrames;
      presented.at = metadata.presentationTime ?? now;
      if (!disposed) video.requestVideoFrameCallback(onFrame);
    };

    let disposed = false;
    if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(onFrame);
    let socket: WebSocket | null = null;
    let generation = 0;
    /** Snapshots being encoded, and sent requests awaiting an answer (with their give-up timers). */
    let encoding = 0;
    const pending = new Map<number, ReturnType<typeof setTimeout>>();
    /** Numbered when the snapshot is taken, so capture order - not encode order - wins. */
    let revision = 0;
    let sentRevision = 0;
    let shownRevision = 0;
    /** When each sent revision's pixels were presented by the capture. */
    const capturedAt = new Map<number, number>();
    const poses = new Map<number, { pose: FramePose; pinned: Element[] }>();
    /** Pixels presented before this moment show a page that has since moved. */
    let staleAt = -Infinity;
    let fresh = false;
    let attempt = 0;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let first = true;
    counters.current = { frames: 0, since: performance.now(), lastLatencyMs: 0 };

    const inFlight = () => encoding + pending.size;
    const live = (ws: WebSocket, of: number) =>
      !disposed && socket === ws && generation === of && ws.readyState === WebSocket.OPEN;

    const markStale = () => {
      staleAt = performance.now();
      fresh = false;
      setFresh(false);
    };
    // A new route: nothing already on the display belongs to it, crossfade buffers included.
    invalidateRef.current = () => {
      markStale();
      layerRef.current?.clear();
    };

    const settle = (answered: number) => {
      const timer = pending.get(answered);
      if (timer === undefined) return;
      clearTimeout(timer);
      pending.delete(answered);
    };
    const forget = (answered: number) => {
      capturedAt.delete(answered);
      poses.delete(answered);
    };
    const settleAll = () => {
      pending.forEach((timer) => clearTimeout(timer));
      pending.clear();
      capturedAt.clear();
      poses.clear();
      encoding = 0;
    };

    const next = () => {
      if (!disposed) requestAnimationFrame(() => void pump());
    };

    const pump = async () => {
      const ws = socket;
      const of = generation;
      if (!ws || !live(ws, of) || inFlight() >= SITE_DIFFUSION.maxInFlight) return;
      const waiting = tracksFrames() && presented.count === snapshotOf;
      if (
        waiting ||
        video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
        video.videoWidth === 0
      ) {
        next();
        return;
      }
      snapshotOf = presented.count;
      const pixelsAt = tracksFrames() ? presented.at : performance.now() - capturePeriodMs;
      const size = frameSize({ width: video.videoWidth, height: video.videoHeight });
      const canvas = new OffscreenCanvas(size.width, size.height);
      const context = canvas.getContext('2d');
      if (!context) return;
      context.drawImage(video, 0, 0, size.width, size.height);
      const mine = ++revision;
      const surveyed = survey(size, pixelsAt);
      const map = surveyed?.map;
      encoding += 1;
      try {
        const blob = await canvas.convertToBlob({
          type: 'image/jpeg',
          quality: SITE_DIFFUSION.jpegQuality,
        });
        const jpeg = new Uint8Array(await blob.arrayBuffer());
        if (!live(ws, of) || mine < sentRevision) return;
        sentRevision = mine;
        const phase = reducedMotion ? 0 : performance.now() / 1000 / SITE_DIFFUSION.driftPeriodS;
        ws.send(
          packMessage(
            { type: 'restyle', revision: mine, style, phase, palette: header, inkMap: map },
            jpeg
          )
        );
        capturedAt.set(mine, pixelsAt);
        if (surveyed) poses.set(mine, { pose: surveyed.pose, pinned: surveyed.pinned });
        pending.set(
          mine,
          setTimeout(() => {
            if (!pending.has(mine) || generation !== of) return;
            // Given up for good: if it lands later it is not shown.
            pending.delete(mine);
            forget(mine);
            if (shownRevision < mine) {
              fresh = false;
              setFresh(false);
            }
            next();
          }, SITE_DIFFUSION.frameTimeoutMs)
        );
      } catch {
        /* An encode or send that fails is skipped; the next snapshot follows. */
      } finally {
        if (generation === of) encoding = Math.max(0, encoding - 1);
        if (!pending.has(mine)) next();
      }
    };

    const connect = () => {
      if (disposed) return;
      generation += 1;
      const of = generation;
      setStatus(attempt === 0 ? 'connecting' : 'reconnecting');
      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch {
        setStatus('unsupported');
        return;
      }
      ws.binaryType = 'arraybuffer';
      socket = ws;
      ws.onopen = () => {
        if (!live(ws, of)) return;
        attempt = 0;
        settleAll();
        for (let i = 0; i < SITE_DIFFUSION.maxInFlight; i += 1) void pump();
      };
      ws.onmessage = async (event) => {
        if (!live(ws, of)) return;
        const message = unpackMessage(event.data as ArrayBuffer);
        if (message?.header.type === 'error') {
          // An error names no request: the oldest waiting one is the one answered.
          const oldest = Math.min(...pending.keys());
          if (Number.isFinite(oldest)) {
            settle(oldest);
            forget(oldest);
          }
        }
        const answered = message && message.header.type !== 'error' ? message.header.revision : -1;
        const expected = pending.has(answered);
        settle(answered);
        const pixelsAt = capturedAt.get(answered);
        const posed = poses.get(answered);
        if (message?.header.type !== 'frame') forget(answered);
        if (
          !message ||
          message.header.type !== 'frame' ||
          !expected ||
          pixelsAt === undefined ||
          message.header.revision <= shownRevision
        ) {
          next();
          return;
        }
        const { revision: landed, latencyMs } = message.header;
        try {
          const bitmap = await createImageBitmap(
            new Blob([message.payload as BlobPart], { type: 'image/jpeg' })
          );
          forget(landed);
          if (!live(ws, of) || landed <= shownRevision || pixelsAt <= staleAt) {
            bitmap.close();
            return;
          }
          shownRevision = landed;
          // Back from stale: cut to the new frame - never fade from a page that moved.
          layerRef.current?.show(
            bitmap,
            first || reducedMotion || !fresh,
            posed ? placed(posed.pose, posed.pinned) : undefined
          );
          first = false;
          fresh = true;
          setFresh(true);
          counters.current.frames += 1;
          counters.current.lastLatencyMs = latencyMs;
          setStatus('streaming');
        } catch {
          /* A frame that will not decode is skipped; the next one follows. */
        } finally {
          next();
        }
      };
      ws.onclose = () => {
        if (disposed || socket !== ws) return;
        socket = null;
        generation += 1;
        settleAll();
        setFresh(false);
        setStatus('reconnecting');
        retry = setTimeout(
          () => {
            retry = null;
            attempt += 1;
            connect();
          },
          reconnectDelayMs(attempt, {
            baseMs: SITE_DIFFUSION.reconnectBaseMs,
            maxMs: SITE_DIFFUSION.reconnectMaxMs,
          })
        );
      };
    };

    // The page moved: what is on the overlay no longer matches what is under it.
    // Scrolling moves the frame with the page, once per display frame.
    let repaint = 0;
    const onScroll = () => {
      const at = performance.now();
      samples = pruneSamples(
        [...samples, { at, x: window.scrollX, y: window.scrollY }],
        at,
        SITE_DIFFUSION.frameTimeoutMs
      );
      if (!repaint) {
        repaint = requestAnimationFrame(() => {
          repaint = 0;
          layerRef.current?.repaint();
        });
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', markStale, { passive: true });

    connect();

    return () => {
      disposed = true;
      observer.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', markStale);
      if (repaint) cancelAnimationFrame(repaint);
      invalidateRef.current = () => undefined;
      if (retry) clearTimeout(retry);
      settleAll();
      socket?.close();
      socket = null;
      video.srcObject = null;
      setFresh(false);
      layerRef.current?.clear();
    };
  }, [stream, style, url, reducedMotion, local, setFresh, rootRef]);

  // The capture ends with the component, and so does any acquisition still in the picker.
  useEffect(() => () => stream?.getTracks().forEach((track) => track.stop()), [stream]);
  useEffect(
    () => () => {
      ticketRef.current += 1;
    },
    []
  );

  const metrics = () => {
    const { frames, since, lastLatencyMs } = counters.current;
    const seconds = Math.max(0.001, (performance.now() - since) / 1000);
    return { frames, fps: frames / seconds, lastLatencyMs };
  };

  return { status, stream, active: stream !== null, start, stop, invalidate, metrics };
}
