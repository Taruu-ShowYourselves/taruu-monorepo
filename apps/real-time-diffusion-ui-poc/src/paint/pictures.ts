/**
 * Picture plates (docs/REAL_TIME_DIFFUSION_UI.md §12 bench30, §13.7): the
 * site's illustrations go into the guide as lightness in the glyph channel -
 * a continuous field the model holds and redraws in the look's ink - laid
 * over the plate's box as the site's `object-fit: cover` lays the image.
 */

import type { Rect } from '../layout';
import type { DrawContext } from './contract';

/** What a plate is drawn from: a bitmap already in the guide's ink (see `runtime/pictures.ts`). */
export type Plate = CanvasImageSource & { readonly width: number; readonly height: number };

export interface Crop {
  readonly sx: number;
  readonly sy: number;
  readonly sw: number;
  readonly sh: number;
}

/** The source rect that covers `box` at the source's aspect, centred (`object-fit: cover`). */
export function coverCrop(
  source: { readonly width: number; readonly height: number },
  box: { readonly width: number; readonly height: number }
): Crop {
  const scale = Math.max(box.width / source.width, box.height / source.height);
  const sw = box.width / scale;
  const sh = box.height / scale;
  return { sx: (source.width - sw) / 2, sy: (source.height - sh) / 2, sw, sh };
}

/** The plate over its box: the covering crop of the source, scaled to the box. */
export function drawPicture(context: DrawContext, plate: Plate, box: Rect): void {
  const { sx, sy, sw, sh } = coverCrop(plate, box);
  context.drawImage(plate, sx, sy, sw, sh, box.x, box.y, box.width, box.height);
}
