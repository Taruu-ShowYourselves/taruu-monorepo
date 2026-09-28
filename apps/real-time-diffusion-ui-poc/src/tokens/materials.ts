/**
 * Materials (docs/REAL_TIME_DIFFUSION_UI.md §4): what a surface token means
 * on the canvas. A component asks for a surface and an ink by name; the paint
 * layer resolves the surface to a renderer style row and the ink to a colour
 * from the press palette. Style ids are the `SurfaceStyle` rows of
 * services/diffusion-renderer surfaces.py.
 */

import { press, type PressColor } from '@sync/design-tokens';

export const RENDERER_STYLES = ['letterpress', 'poster', 'newsprint', 'receipt', 'wall'] as const;
export type RendererStyle = (typeof RENDERER_STYLES)[number];

/**
 * The site's surfaces, each painted as one of the renderer's materials. The
 * site's second paper and its desk are the same sheet a shade warmer, so they
 * print on the letterpress paper too: one material keeps the glyphs crisp
 * and the joins in one noise field.
 */
export const SURFACES = {
  paper: 'letterpress',
  'paper-2': 'letterpress',
  desk: 'letterpress',
  poster: 'poster',
  receipt: 'receipt',
} as const satisfies Record<string, RendererStyle>;
export type Surface = keyof typeof SURFACES;

/** The inks a glyph run can print in: press colours by role. */
export const INKS = {
  ink: 'ink',
  soft: 'ink-soft',
  faint: 'ink-faint',
  red: 'red-dark',
  blue: 'blue-ink',
  green: 'green-ink',
} as const satisfies Record<string, PressColor>;
export type Ink = keyof typeof INKS;

export const inkColor = (ink: Ink): string => press.colors[INKS[ink]];
export const rendererStyle = (surface: Surface): RendererStyle => SURFACES[surface];

/**
 * The paper token each surface prints on: the service settles a frame's bare
 * pixels to it and encodes the glyphs on it (docs/REAL_TIME_DIFFUSION_UI.md
 * §13.1), so the site's three papers keep their shades on one material. The
 * diffusion-only materials print on the site's second paper and its box.
 */
export const PAPERS = {
  paper: 'paper',
  'paper-2': 'paper-2',
  desk: 'desk',
  poster: 'paper-2',
  receipt: 'paper-box',
} as const satisfies Record<Surface, PressColor>;

/** What a surface prints with, as the wire carries it (protocol `palette`). */
export interface PrintPalette {
  readonly paper: string;
  readonly ink: string;
  /** The spot drums; the first is the red (§13.3). */
  readonly spots: readonly string[];
}

export const printPalette = (surface: Surface): PrintPalette => ({
  paper: press.colors[PAPERS[surface]],
  ink: press.colors[INKS.ink],
  spots: [press.colors[INKS.red]],
});
