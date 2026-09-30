import { LIVE_PERIOD_S } from '@sync/print/screen';
/**
 * Site Diffusion tuning (docs/SITE_DIFFUSION.md). One table; nothing in the
 * capture or display code carries a literal of its own.
 */
export const SITE_DIFFUSION = {
  /**
   * Frames are sent at the page's display width up to this: the service
   * downsizes a copy for the model and prints line work at this resolution,
   * so type stays as sharp as the page.
   */
  frameMaxWidth: 1600,
  /** The service's limit on either side of a frame, px. */
  frameMaxSide: 2048,
  /** JPEG quality of a sent frame, 0-1. */
  jpegQuality: 0.82,
  /** Frames requested in flight at once; the service keeps only the newest waiting. */
  maxInFlight: 2,
  /**
   * Capture frame rate asked of the browser: the display rate (R12). The track
   * delivers at most what the page changes, so a still page costs nothing.
   */
  captureFps: 60,
  /** One full turn of the service's noise loop, seconds. */
  driftPeriodS: LIVE_PERIOD_S,
  /**
   * A frame not answered within this long is given up: the live page shows
   * until a fresh one lands. Several steady-state renders, so only a stalled
   * service trips it.
   */
  frameTimeoutMs: 2000,
  /** Boxes one ink map may carry - the service's own limit. */
  inkMapMaxBoxes: 1024,
  /** A changed DOM is re-read for its ink map at most this often. */
  inkMapScanMs: 500,
  /** A new frame fades in over this long. */
  crossfadeMs: 160,
  /** Spot inks a print may carry - the service's own limit (`MAX_SPOT_INKS`). */
  printMaxSpots: 8,
  /**
   * The print contract this client prints under (the service's
   * `PRINT_CONTRACT`): a catalogue naming another one gets no texture request.
   */
  printContract: 6,
  /**
   * Anchored surfaces (fixed, sticky) a model texture may be warped around; a
   * frame with more contributes no model lightness rather than a wrong one.
   */
  printMaxAnchors: 8,
  /**
   * Scroll containers scrolled since a texture's frame that its warp follows
   * (phase D: two pieces each); a frame with more contributes no material.
   */
  printMaxScrolled: 4,
  /** A model texture older than this contributes nothing: the page's own lightness prints. */
  textureMaxAgeMs: 1000,
  /** Model textures requested in flight at once; the service keeps only the newest waiting. */
  textureMaxInFlight: 2,
  /** R12's floor: display and fresh-capture rate of the local print, per second. */
  printRateFloorFps: 25,
  /** Query parameter that shows the local print's metrics over the page. */
  printDebugParam: 'print-debug',
  /** The local print's metrics (R12): window of the rates, and of the latency median. */
  printMetricsMs: 1000,
  printLatencySamples: 16,
  /** A capture stamp this close behind a frame's arrival is on the page clock. */
  captureStampPlausibleMs: 1000,
  /** Reconnect backoff to the service. */
  reconnectBaseMs: 1000,
  reconnectMaxMs: 30_000,
} as const;
