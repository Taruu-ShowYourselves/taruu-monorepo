/** A font as the canvas names it: family, weight and size in the layout's px. */
export interface FontSpec {
  readonly family: string;
  readonly weight: number;
  readonly sizePx: number;
}

/** A family list as the font shorthand takes it: each name quoted. */
const families = (family: string): string =>
  family
    .split(',')
    .map((name) => `"${name.trim().replace(/^["']|["']$/g, '')}"`)
    .join(', ');

/** The CSS font shorthand; also the cache key a measurer uses. */
export const fontKey = ({ weight, sizePx, family }: FontSpec): string =>
  `${weight} ${sizePx}px ${families(family)}`;

export const withSize = (font: FontSpec, sizePx: number): FontSpec => ({ ...font, sizePx });
