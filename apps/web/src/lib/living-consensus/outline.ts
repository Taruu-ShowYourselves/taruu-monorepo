/**
 * A region's outline: radial offsets seeded per scope and group, smoothed.
 * Shared by every surface that draws a region - the procedural renderer and
 * the diffusion guide sketch - so the generated frame follows the same shape
 * the reader sees.
 */

import { RENDER } from './params';
import { hash32, seededRandom } from './seed';

export const TAU = Math.PI * 2;

export function outlineOf(seed: number): number[] {
  const random = seededRandom(seed);
  const raw = Array.from(
    { length: RENDER.outlineVertices },
    () => (random() * 2 - 1) * RENDER.outlineJitter
  );
  return raw.map(
    (value, i) =>
      (raw[(i - 1 + raw.length) % raw.length] + value * 2 + raw[(i + 1) % raw.length]) / 4
  );
}

export const outlineSeed = (scopeId: string, key: string) => hash32(`${scopeId}:${key}`);

/** Trace a region's outline as a closed path on `context` (no stroke or fill). */
export function traceOutline(
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  outline: readonly number[],
  x: number,
  y: number,
  radius: number,
  extra = 0
): void {
  context.beginPath();
  outline.forEach((offset, i) => {
    const angle = (i / outline.length) * TAU;
    const r = radius * (1 + offset) + extra;
    const px = x + Math.cos(angle) * r;
    const py = y + Math.sin(angle) * r;
    if (i === 0) context.moveTo(px, py);
    else context.lineTo(px, py);
  });
  context.closePath();
}
