/**
 * The guide contract with the renderer (docs/ZERO_DOM.md §2-§5,
 * docs/REAL_TIME_DIFFUSION_UI.md §13.3): one white sheet, three layers by
 * channel. Multiplied onto white, magenta clears the green channel only - the
 * glyph ink the service injects as a latent difference; yellow clears the
 * blue channel only - the red drum, injected the same way at its own gain;
 * blue clears red and green - the layout the ControlNet follows and the
 * latent keeps. Paper glyphs on a red fill (a knockout) are the fill in
 * yellow with the glyphs punched back to white. These are wire values, not
 * design colours.
 */

/* eslint-disable no-restricted-syntax -- the channel encoding, not a design colour */
export const PAPER = '#fff';
export const GLYPH_INK = '#f0f';
export const RED_INK = '#ff0';
export const MARK_INK = '#00f';
/* eslint-enable no-restricted-syntax */

/** What the guide draws with: a 2D canvas context, on or off screen. */
export type DrawContext = Pick<
  CanvasRenderingContext2D,
  | 'arc'
  | 'beginPath'
  | 'clip'
  | 'closePath'
  | 'fill'
  | 'fillRect'
  | 'fillText'
  | 'lineTo'
  | 'moveTo'
  | 'stroke'
  | 'drawImage'
  | 'save'
  | 'restore'
  | 'translate'
  | 'fillStyle'
  | 'globalCompositeOperation'
  | 'strokeStyle'
  | 'lineWidth'
  | 'lineJoin'
  | 'font'
  | 'direction'
  | 'textAlign'
  | 'textBaseline'
>;

/** A scratch sheet a knockout is composed on: transparent, its own context, drawable onto the guide. */
export interface Sheet {
  readonly context: DrawContext;
  readonly image: CanvasImageSource;
}

/** Makes scratch sheets: the paint layer is handed this so it stays pure. */
export type SheetFactory = (width: number, height: number) => Sheet;

/**
 * The model's ink is binary (bench29, docs/REAL_TIME_DIFFUSION_UI.md §12): a
 * mark at a partial coverage prints as full ink, mottled with colour, down
 * to 7% - so nothing is drawn at a coverage, and a veil is a threshold. A
 * veil at or above this share prints its subtree in full ink; below it,
 * nothing. Half: at 0.5 the mark is still ink (luminance 7 on paper 254),
 * at 0.25 it has begun to mottle (26).
 */
export const VEIL_FLOOR = 0.5;

/** Whether a veil's share prints at all. */
export const prints = (alpha: number): boolean => alpha >= VEIL_FLOOR;

/** The guide read back as the separation's ink map (§13.2a): per pixel, row-major. */
export interface GuideInks {
  /** 0 the ink drum (the glyph ink, the marks, bare paper's screen), 1 the red. */
  readonly drum: Uint8Array;
  /** 1 where the guide lays any ink: the marks that vouch for what the model letters there. */
  readonly marks: Uint8Array;
}

/** A channel the ink cleared: below half of its full value. */
const CLEARED = 128;

/**
 * The guide's planes as the separation reads them: a pixel is inked where
 * any channel is cleared; it prints in the red where blue is cleared and red
 * is not - the red alone, or the glyph ink laid on it, where the separation's
 * midpoint rule picks the drum by what the model painted - and in the ink
 * everywhere else.
 */
export function guideInks(rgba: Uint8ClampedArray, width: number, height: number): GuideInks {
  const count = width * height;
  const drum = new Uint8Array(count);
  const marks = new Uint8Array(count);
  for (let i = 0; i < count; i += 1) {
    const red = (rgba[i * 4] ?? 0) >= CLEARED;
    const green = (rgba[i * 4 + 1] ?? 0) >= CLEARED;
    const blue = (rgba[i * 4 + 2] ?? 0) >= CLEARED;
    if (red && green && blue) continue;
    marks[i] = 1;
    if (red && !blue) drum[i] = 1;
  }
  return { drum, marks };
}
