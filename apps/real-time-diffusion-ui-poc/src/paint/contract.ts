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
