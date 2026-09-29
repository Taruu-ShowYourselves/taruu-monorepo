/**
 * The browser's measurer: `measureText` on an offscreen 2D context - the
 * browser's own shaper, so widths are what `fillText` will draw into the
 * glyph layer.
 */

import { fontKey, type FontSpec, type Measurer } from '../text';

/** The size the ink sample is measured at. */
const PROBE_PX = 100;

export function browserMeasurer(): Measurer & {
  inkRatio(family: string, weight: number, sample: string): number;
  advance(family: string, weight: number, sample: string): number;
} {
  const context = new OffscreenCanvas(1, 1).getContext('2d');
  if (!context) throw new Error('2D canvas is unavailable');
  const use = (font: FontSpec) => {
    context.font = fontKey(font);
  };
  return {
    width(text, font) {
      use(font);
      return context.measureText(text).width;
    },
    metrics(font) {
      use(font);
      const { fontBoundingBoxAscent, fontBoundingBoxDescent } = context.measureText('x');
      return {
        ascent: fontBoundingBoxAscent / font.sizePx,
        descent: fontBoundingBoxDescent / font.sizePx,
      };
    },
    /** The sample's advance over the font size: the face's `ch` for "0". */
    advance(family, weight, sample) {
      use({ family, weight, sizePx: PROBE_PX });
      return context.measureText(sample).width / PROBE_PX;
    },
    /** The sample's ink height over the font size. */
    inkRatio(family, weight, sample) {
      use({ family, weight, sizePx: PROBE_PX });
      const ink = context.measureText(sample);
      return (ink.actualBoundingBoxAscent + ink.actualBoundingBoxDescent) / PROBE_PX;
    },
  };
}
