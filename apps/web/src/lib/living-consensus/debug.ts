/**
 * The dev-only overlay's live readouts (spec §39): what drawing costs, how
 * busy the realtime feed is, and how old the scene is. Pure formatting over
 * counters the renderer and live hooks keep.
 */

import type { RenderMetrics } from './renderer';

export interface LiveReadout {
  readonly status: string;
  readonly events: number;
  readonly since: number;
  readonly lastEventAt: number;
}

export interface RefreshReadout {
  readonly reads: number;
  readonly failures: number;
  readonly lastSuccessAt: number;
}

const ms = (value: number) => `${value.toFixed(1)}ms`;
const age = (now: number, at: number) =>
  at > 0 ? `${Math.round((now - at) / 1000)}s ago` : 'never';

export function debugMetricsLine(
  now: number,
  render: RenderMetrics | undefined,
  live: LiveReadout | null,
  refresh: RefreshReadout | null
): string {
  const parts: string[] = [];
  parts.push(
    render
      ? `draw ${ms(render.drawMsAvg)} avg · ${ms(render.drawMsMax)} max · ${render.frames} frames`
      : 'draw n/a'
  );
  if (live) {
    const minutes = Math.max((now - live.since) / 60_000, 1 / 60);
    parts.push(
      `live ${live.status} · ${(live.events / minutes).toFixed(1)} events/min · last ${age(now, live.lastEventAt)}`
    );
  } else {
    parts.push('live off');
  }
  if (refresh) {
    parts.push(
      `scene read ${age(now, refresh.lastSuccessAt)} · ${refresh.reads} reads · ${refresh.failures} failed`
    );
  }
  return parts.join('\n');
}
