/**
 * The print palette (docs/SITE_DIFFUSION.md, Separation): the design tokens a
 * separated frame and the ink cursor are drawn with. The service holds no
 * colours of its own; the client reads them here and sends them per request.
 */

/**
 * Token names, not colours: paper, black ink, and the inks that carry meaning.
 * Each spot ink is a family - the first token is the colour it prints in, the
 * rest are its shades on the page (a darker red is still the accent).
 */
export const PALETTE_TOKENS = {
  paper: '--np-paper-2',
  ink: '--np-ink',
  spots: [
    /** Accent. */
    ['--np-red', '--np-red-dark', '--np-red-ink'],
    /** Assent - בעד. */
    ['--np-green', '--np-green-ink'],
    /** The editor's note. */
    ['--np-blue', '--np-blue-ink'],
  ],
} as const;

export interface PrintPalette {
  readonly paper: string;
  readonly ink: string;
  /** The colour each spot drum prints in. */
  readonly spots: readonly string[];
  /** Every page colour that belongs to each spot drum, same order as `spots`. */
  readonly families: readonly (readonly string[])[];
}

const HEX6 = /^#([0-9a-f]{6})$/i;
const HEX3 = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i;
const RGB = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*(?:[,/]\s*([\d.]+)(%?))?\s*\)$/i;

const byte = (value: number): string =>
  Math.max(0, Math.min(255, value)).toString(16).padStart(2, '0');

/** A CSS colour value as `#rrggbb`, or null when it is not a plain opaque colour. */
export function toHex(value: string): string | null {
  const colour = value.trim();
  const six = HEX6.exec(colour);
  if (six) return `#${six[1].toLowerCase()}`;
  const three = HEX3.exec(colour);
  if (three)
    return `#${three
      .slice(1, 4)
      .map((d) => d + d)
      .join('')
      .toLowerCase()}`;
  const rgb = RGB.exec(colour);
  const alpha = rgb?.[4] === undefined ? 1 : Number(rgb[4]) / (rgb[5] ? 100 : 1);
  if (rgb && alpha >= 1) return `#${[rgb[1], rgb[2], rgb[3]].map((c) => byte(Number(c))).join('')}`;
  return null;
}

/**
 * The palette as the page defines it now. `read` is a custom-property getter
 * (`getComputedStyle(document.documentElement).getPropertyValue`); a token
 * that does not resolve drops out - a missing spot ink prints as black.
 */
export function readPalette(read: (token: string) => string): PrintPalette | null {
  const paper = toHex(read(PALETTE_TOKENS.paper));
  const ink = toHex(read(PALETTE_TOKENS.ink));
  if (!paper || !ink) return null;
  const families = PALETTE_TOKENS.spots
    .map((family) =>
      family.map((token) => toHex(read(token))).filter((hex): hex is string => hex !== null)
    )
    .filter((family) => family.length > 0);
  return { paper, ink, spots: families.map(([first]) => first), families };
}

/**
 * The drum a page colour prints on: 1 + the spot family it belongs to, or null
 * when it is no spot ink. Exact token match - the DOM says what it means.
 */
export function drumOf(colour: string, palette: PrintPalette): number | null {
  const hex = toHex(colour);
  if (!hex) return null;
  const family = palette.families.findIndex((members) => members.includes(hex));
  return family === -1 ? null : family + 1;
}
