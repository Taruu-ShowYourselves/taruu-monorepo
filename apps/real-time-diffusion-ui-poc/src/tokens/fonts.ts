/**
 * The site's faces (press.fonts) as the font files the canvas loads
 * (packages/design-tokens/fonts; server/bundle.mjs publishes the same files
 * under these keys): the display and body faces as variable files, the meta
 * face as its regular and bold cuts.
 */

import { press } from '@sync/design-tokens';

export const FONT_FACES = {
  heebo: { family: press.fonts.display, file: 'Heebo[wght].ttf', weight: '100 900' },
  assistant: { family: press.fonts.body, file: 'Assistant[wght].ttf', weight: '200 800' },
  plex: { family: press.fonts.meta, file: 'IBMPlexSansHebrew-Regular.ttf', weight: '400' },
  plexBold: { family: press.fonts.meta, file: 'IBMPlexSansHebrew-Bold.ttf', weight: '700' },
} as const;
export type FontFile = keyof typeof FONT_FACES;

/** The faces as `FontFace`s from their URLs; the caller adds them to its font set. */
export const fontFaces = (urls: Readonly<Record<FontFile, string>>): FontFace[] =>
  (Object.keys(FONT_FACES) as FontFile[]).map(
    (key) =>
      new FontFace(FONT_FACES[key].family, `url(${urls[key]})`, { weight: FONT_FACES[key].weight })
  );
