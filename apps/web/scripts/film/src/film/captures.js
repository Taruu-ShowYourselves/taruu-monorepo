// @ts-check
/**
 * What capture.mjs wrote: textures, plates and element boxes in each texture's
 * CSS-px space. Every position the scenes use is read from here, so a
 * re-capture moves the film with the product.
 */
import { staticFile } from 'remotion';
import layout from '../../public/captures/layout.json';

/** @typedef {{ x: number, y: number, w: number, h: number }} Box */

export const captured = (/** @type {string} */ file) => staticFile(`captures/${file}`);

export const center = (/** @type {Box} */ b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

/** The smallest box around several. */
export const union = (/** @type {Box[]} */ boxes) => {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  const r = Math.max(...boxes.map((b) => b.x + b.w));
  const btm = Math.max(...boxes.map((b) => b.y + b.h));
  return { x, y, w: r - x, h: btm - y };
};

/** Grow a box by `px` on every side. */
export const pad = (/** @type {Box} */ b, /** @type {number} */ px) => ({ x: b.x - px, y: b.y - px, w: b.w + 2 * px, h: b.h + 2 * px });

/** Right-to-left reading order: rows top to bottom, each row from the right. */
export const readingOrder = (/** @type {Box[]} */ boxes) =>
  boxes
    .map((b, i) => ({ b, i }))
    .sort((p, q) => (Math.abs(p.b.y - q.b.y) > 4 ? p.b.y - q.b.y : q.b.x - p.b.x))
    .map(({ i }) => i);

export const SEARCH = layout.search;
export const DESK = layout.desk;
export const BALLOT = layout.ballot;
export const ROSTER = layout.roster;
