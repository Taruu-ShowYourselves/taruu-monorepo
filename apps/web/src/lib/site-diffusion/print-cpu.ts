/**
 * The local print on the CPU (docs/SITE_DIFFUSION.md §3a): the page's ink map
 * - the DOM's boxes and line marks - rasterised and printed through the one
 * separation (`@sync/print/separate`, the service's `restyle.separate_planes`
 * stage for stage). It is the reference the GPU print (`print-gl.ts`)
 * mirrors pass for pass, and it is checked against the service's own planes
 * (`__fixtures__/print-goldens.json`).
 */

import { separate, type PrintInks, type PrintPlanes } from '@sync/print/separate';
import type { InkMapHeader } from './ink-map';
import { rasteriseInk, rasteriseMarks } from './ink-raster';

export {
  clearOf,
  grown,
  offInkTone,
  screenDot,
  screenReach,
  type PrintInks,
  type PrintPlanes,
  type Rgb,
} from '@sync/print/separate';

export interface PrintInput {
  /** The page frame, RGB bytes, row-major. */
  readonly page: Uint8Array;
  readonly width: number;
  readonly height: number;
  readonly inks: PrintInks;
  readonly inkMap: InkMapHeader;
  /** The screen tile (`tileOf`), T × T; null for an unscreened print (cell 0). */
  readonly tile: Float32Array | null;
  readonly cell: number;
  /**
   * Share of the page's own lightness in the shown frame (1: the page alone):
   * the style's, which also bounds the tone off ink (`offInkTone`).
   */
  readonly keepLuma: number;
  /** The model's frame, RGB bytes at the page's size; the page itself when absent. */
  readonly generated?: Uint8Array;
}

export function separateCpu(input: PrintInput): PrintPlanes {
  const { inkMap, width, height } = input;
  const { drum, photo } = rasteriseInk(inkMap, width, height);
  const marks = inkMap.marks ?? [];
  return separate({
    ...input,
    drum,
    photo,
    marks: rasteriseMarks(marks, width, height),
    // A dot keeps a pixel off ink where the DOM's line boxes vouch for the text, a cell where not.
    marksWhole: marks.length > 0 && inkMap.marksClipped !== true,
    origin: inkMap.origin,
  });
}
