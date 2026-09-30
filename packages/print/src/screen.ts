/**
 * A separated style's screen, as the service's catalogue row names it
 * (docs/SITE_DIFFUSION.md §3a, docs/REAL_TIME_DIFFUSION_UI.md §13.2a): the
 * dot cell, the page's share of the lightness, and the ranks the service
 * owns. The site and the canvas both read the row here.
 */

import { tileOf } from './tile';

/** A separated style's terms (a row without a kind is one: a contract 2 service). */
export interface SeparateTerms {
  readonly kind: 'separate';
  /** Distance between halftone dots, frame px; 0 = unscreened. */
  readonly cell: number;
  /** Share of the page's own lightness in the shown frame. */
  readonly keepLuma: number;
  /** The screen's order (`screen_ranks`), row-major (2·cell)²; empty when unscreened. */
  readonly ranks: readonly number[];
}

/** A screen ready to print with: the terms and their tile. */
export interface Screen {
  readonly cell: number;
  readonly keepLuma: number;
  /** `tileOf` the ranks; null when unscreened. */
  readonly tile: Float32Array | null;
  /** The print contract a texture request names, and the texture's width: none, no live texture. */
  readonly texture: { readonly contract: number; readonly width: number } | null;
}

/** The noise phase's loop the live print turns on, s: the phase is the time over it. */
export const LIVE_PERIOD_S = 24;

const count = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;

export const isShare = (value: unknown): value is number =>
  typeof value === 'number' && value >= 0 && value <= 1;

/** A print row's separated terms, or none when the row is not a valid separation. */
export function separateTermsOf(row: Readonly<Record<string, unknown>>): SeparateTerms | undefined {
  const { kind = 'separate', keepLuma, cell, ranks } = row;
  if (kind !== 'separate' || !isShare(keepLuma)) return undefined;
  if (typeof cell !== 'number' || !Number.isInteger(cell) || cell < 0) return undefined;
  if (!Array.isArray(ranks) || !ranks.every((rank) => Number.isInteger(rank))) return undefined;
  return { kind, cell, keepLuma, ranks: ranks as number[] };
}

/** The screen of the catalogue's style `id` (the service's `/styles` body), when it is a separation. */
export function screenOf(catalogue: unknown, id: string): Screen | null {
  const styles = (catalogue as { styles?: unknown } | null)?.styles;
  if (!Array.isArray(styles)) return null;
  const row = styles.find(
    (entry: unknown) => (entry as { id?: unknown } | null)?.id === id
  ) as { print?: unknown } | undefined;
  const print = row?.print;
  if (!print || typeof print !== 'object') return null;
  const terms = separateTermsOf(print as Record<string, unknown>);
  if (!terms) return null;
  const tile = terms.cell >= 1 ? tileOf(terms.ranks, terms.cell) : null;
  if (terms.cell >= 1 && tile === null) return null;
  const { contract, textureWidth } = print as Record<string, unknown>;
  const texture =
    count(contract) && count(textureWidth) ? { contract, width: textureWidth } : null;
  return { cell: terms.cell, keepLuma: terms.keepLuma, tile, texture };
}
