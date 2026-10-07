import { getImageProps } from 'next/image';

/**
 * The width a riso field's source is fetched at. A field samples one pixel
 * per screen cell, and its widest tile is under 200 cells, so a plate past
 * this width only costs bytes; it is one of next/image's device sizes.
 */
export const FIELD_WIDTH = 1200;

/**
 * A plate's optimised URL at `FIELD_WIDTH`. `getImageProps` puts the 2×
 * candidate in `src`, which for a fixed width is the largest device size,
 * so the 1× entry is read off the srcset instead.
 */
export function fieldSrcOf(src: string, alt: string, width: number = FIELD_WIDTH): string {
  const { props } = getImageProps({ src, alt, width, height: width });
  return props.srcSet?.split(', ')[0]?.split(' ')[0] ?? props.src;
}
