/**
 * Text measurement, injected (docs/REAL_TIME_DIFFUSION_UI.md §5): the browser
 * supplies `measureText`, tests a deterministic table. Runs are measured whole,
 * since a browser kerns across a run.
 */

import { fontKey, type FontSpec } from './font';

/** Ascent and descent as shares of the font size. */
export interface FontMetrics {
  readonly ascent: number;
  readonly descent: number;
}

export interface Measurer {
  width(text: string, font: FontSpec): number;
  metrics(font: FontSpec): FontMetrics;
}

/** A measurer that remembers every width it has given, by font and text. */
export function cached(inner: Measurer): Measurer {
  const widths = new Map<string, number>();
  const metrics = new Map<string, FontMetrics>();
  return {
    width(text, font) {
      const key = `${fontKey(font)}\u0000${text}`;
      const hit = widths.get(key);
      if (hit !== undefined) return hit;
      const width = inner.width(text, font);
      widths.set(key, width);
      return width;
    },
    metrics(font) {
      const key = fontKey(font);
      const hit = metrics.get(key);
      if (hit !== undefined) return hit;
      const value = inner.metrics(font);
      metrics.set(key, value);
      return value;
    },
  };
}

export interface TableFont {
  /** A code point's advance as a share of the em. */
  readonly advance: (codePoint: number) => number;
  readonly metrics: FontMetrics;
}

/** A deterministic measurer over a table of advances: what tests wrap with. */
export const tableMeasurer = (table: TableFont): Measurer => ({
  width: (text, font) => {
    let ems = 0;
    for (const char of text) ems += table.advance(char.codePointAt(0) ?? 0);
    return ems * font.sizePx;
  },
  metrics: () => table.metrics,
});
