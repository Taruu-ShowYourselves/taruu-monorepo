/**
 * The guide contract with the renderer (docs/ZERO_DOM.md §2-§5): one white
 * sheet, two layers by channel. Multiplied onto white, magenta clears the
 * green channel only - the glyph layer the service injects as a latent
 * difference; blue clears red and green - the layout the ControlNet follows
 * and the latent keeps. These are wire values, not design colours.
 */

/* eslint-disable no-restricted-syntax -- the channel encoding, not a design colour */
export const PAPER = '#fff';
export const GLYPH_INK = '#f0f';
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
