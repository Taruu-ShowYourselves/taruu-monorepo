/**
 * R12's three numbers (docs/SITE_DIFFUSION.md §3a), never one: display fps
 * (the print loop's own rate), fresh-capture fps (new capture frames printed
 * per second) and input-to-print latency (an input, to the first printed
 * frame captured after it). Beside them, the model's round trip (a texture's
 * frame captured, to the texture landing) - what R12 says an input must never
 * wait for. Pure: the print clock feeds it timestamps.
 */

export interface PrintMetrics {
  readonly displayFps: number;
  readonly captureFps: number;
  /** Median over the recent window; null until an input has been printed. */
  readonly inputLatencyMs: number | null;
  /** Where frame capture times came from: the capture's own clock, or arrival. */
  readonly latencySource: 'capture' | 'arrival' | null;
  /** Model textures landed per second (phase B); null when none are requested. */
  readonly textureFps: number | null;
  /** The model's round trip, median over the recent window; null until a texture lands. */
  readonly textureLagMs: number | null;
}

/** Events per second over the trailing window. */
export function rateWindow(windowMs: number) {
  let stamps: number[] = [];
  return {
    tick(at: number) {
      stamps.push(at);
    },
    rate(at: number): number {
      stamps = stamps.filter((stamp) => stamp > at - windowMs);
      return (stamps.length * 1000) / windowMs;
    },
  };
}

const median = (values: readonly number[]): number | null => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

/** The recent median of a span, ms. */
export function spanWindow(samples: number) {
  let recent: number[] = [];
  return {
    add(span: number) {
      recent = [...recent.slice(1 - samples), span];
    },
    median: () => median(recent),
  };
}

/**
 * Input → print. The oldest input not yet in print waits for the first frame
 * whose pixels were captured at or after it; that frame's print time closes
 * the sample. Later inputs before then share the same frame, so only the
 * first is measured - the worst case of the burst.
 */
export function inputLatency(samples: number) {
  let waiting: number | null = null;
  let recent: number[] = [];
  return {
    input(at: number) {
      if (waiting === null) waiting = at;
    },
    printed(capturedAt: number, printedAt: number) {
      if (waiting === null || capturedAt < waiting) return;
      recent = [...recent.slice(1 - samples), printedAt - waiting];
      waiting = null;
    },
    median: () => median(recent),
  };
}

/**
 * When a frame's pixels were captured, on the page's clock: the frame's own
 * capture stamp when it is on that clock (it lies between the previous frame
 * and now), else its arrival less one capture period.
 */
export function captureTimeOf(
  stampMs: number | null,
  arrivedAt: number,
  periodMs: number,
  plausibleMs: number
): { at: number; source: 'capture' | 'arrival' } {
  if (stampMs !== null && stampMs <= arrivedAt && arrivedAt - stampMs <= plausibleMs) {
    return { at: stampMs, source: 'capture' };
  }
  return { at: arrivedAt - periodMs, source: 'arrival' };
}
