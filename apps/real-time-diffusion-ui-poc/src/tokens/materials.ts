/**
 * Materials (docs/REAL_TIME_DIFFUSION_UI.md §4): what a surface token means
 * on the canvas. A component asks for a surface and an ink by name; the paint
 * layer resolves the surface to a renderer style row and the ink to a colour
 * from the press palette. Style ids are the `SurfaceStyle` rows of
 * services/diffusion-renderer surfaces.py.
 */

import { press, type PressColor } from '@sync/design-tokens';

export const RENDERER_STYLES = [
  'letterpress',
  'letterpress-dark',
  'poster',
  'newsprint',
  'receipt',
  'wall',
  'riso-look',
  'press-look',
  'clay-look',
  'woodcut-look',
] as const;
export type RendererStyle = (typeof RENDERER_STYLES)[number];

/**
 * The looks (docs/REAL_TIME_DIFFUSION_UI.md §13.2): the site's live styles as
 * materials of the whole page. `plain` is the site's "off" - each surface its
 * own material; every other look is one row for every surface, the site's
 * style prompt restated as a blank paper, its id the site's style id (the
 * catalogue the service publishes labels it).
 */
export const LOOKS = ['plain', 'riso', 'press', 'clay', 'woodcut'] as const;
export type Look = (typeof LOOKS)[number];
export const isLook = (name: string | null): name is Look =>
  name !== null && (LOOKS as readonly string[]).includes(name);

export const LOOK_ROWS = {
  riso: 'riso-look',
  press: 'press-look',
  clay: 'clay-look',
  woodcut: 'woodcut-look',
} as const satisfies Record<Exclude<Look, 'plain'>, RendererStyle>;

/** How a look's keyframes are shown (docs/REAL_TIME_DIFFUSION_UI.md §13.2a). */
export interface LookPrint {
  /** Printed line-only through the separation: the model's letters in the drums, the paper flat. */
  readonly line: boolean;
  /** The catalogue row whose screen the live texture's tone prints through; none, no dots. */
  readonly tone: string | null;
}

/**
 * The print each look takes: the plain look and riso print their keyframes
 * line-only, riso screens the live texture's tone over them as the site's
 * riso does, and the blend looks show their material as painted.
 */
export const LOOK_PRINTS = {
  plain: { line: true, tone: null },
  riso: { line: true, tone: 'riso' },
  press: { line: false, tone: null },
  clay: { line: false, tone: null },
  woodcut: { line: false, tone: null },
} as const satisfies Record<Look, LookPrint>;

export const lookPrint = (look: Look): LookPrint => LOOK_PRINTS[look];

/**
 * The site's surfaces, each painted as one of the renderer's materials. The
 * site's second paper and its desk are the same sheet a shade warmer, so they
 * print on the letterpress paper too: one material keeps the glyphs crisp
 * and the joins in one noise field. The ink paper (the colophon, §13.3) is
 * the paper row's dark twin: black card, its glyphs in the paper, its red
 * laid deep (bench32).
 */
export const SURFACES = {
  paper: 'letterpress',
  'paper-2': 'letterpress',
  desk: 'letterpress',
  poster: 'poster',
  receipt: 'receipt',
  ink: 'letterpress-dark',
} as const satisfies Record<string, RendererStyle>;
export type Surface = keyof typeof SURFACES;

/** The inks a glyph run can print in: press colours by role. */
export const INKS = {
  ink: 'ink',
  soft: 'ink-soft',
  faint: 'ink-faint',
  /** The one red plane prints the site's marks' red: its period, pins, rules and bars. */
  red: 'red',
  blue: 'blue-ink',
  green: 'green-ink',
} as const satisfies Record<string, PressColor>;
export type Ink = keyof typeof INKS;

export const inkColor = (ink: Ink): string => press.colors[INKS[ink]];
/**
 * The row that paints a surface under a look. The looks are papers, so the
 * ink paper keeps its own row under every look: a look row settled to the
 * ink loses its grain and its red (bench32).
 */
export const rendererStyle = (surface: Surface, look: Look = 'plain'): RendererStyle =>
  look === 'plain' || inkPaper(surface) ? SURFACES[surface] : LOOK_ROWS[look];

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
  ink: 'ink',
} as const satisfies Record<Surface, PressColor>;

/** A surface printed on the site's ink (the colophon): its glyphs print in the paper. */
export const inkPaper = (surface: Surface): boolean => PAPERS[surface] === 'ink';

/** The glyph ink a surface prints: the site's ink, or its paper on the ink paper. */
export const glyphInk = (surface: Surface): PressColor =>
  inkPaper(surface) ? PAPERS.paper : INKS.ink;

/**
 * What the site's paper prints as inside a knockout on a surface: bare paper,
 * or the glyph ink where the surface's glyph ink is the paper - the ink
 * paper's red band and doors keep their paper labels (§13.3).
 */
export type PaperInk = 'bare' | 'glyph';
export const paperInk = (surface: Surface): PaperInk => (inkPaper(surface) ? 'glyph' : 'bare');

/** What a surface prints with, as the wire carries it (protocol `palette`). */
export interface PrintPalette {
  readonly paper: string;
  readonly ink: string;
  /** The spot drums; the first is the red (§13.3). */
  readonly spots: readonly string[];
}

export const printPalette = (surface: Surface): PrintPalette => ({
  paper: press.colors[PAPERS[surface]],
  ink: press.colors[glyphInk(surface)],
  spots: [press.colors[INKS.red]],
});

const channel = (hex: string, index: number): number =>
  parseInt(
    hex.length === 4 ? hex.charAt(index + 1).repeat(2) : hex.slice(1 + index * 2, 3 + index * 2),
    16
  );

/** A hex colour's bytes. */
export const rgbOf = (hex: string): readonly [number, number, number] => [
  channel(hex, 0),
  channel(hex, 1),
  channel(hex, 2),
];

/** sRGB to linear light (WCAG's relative luminance). */
const LINEAR = { knee: 0.03928, slope: 12.92, lift: 0.055, gamma: 2.4 } as const;
const LUMA = { r: 0.2126, g: 0.7152, b: 0.0722 } as const;
const linear = (byte: number): number => {
  const share = byte / 255;
  return share <= LINEAR.knee
    ? share / LINEAR.slope
    : ((share + LINEAR.lift) / (1 + LINEAR.lift)) ** LINEAR.gamma;
};

/** A colour's relative luminance. */
const luminance = (hex: string): number =>
  LUMA.r * linear(channel(hex, 0)) +
  LUMA.g * linear(channel(hex, 1)) +
  LUMA.b * linear(channel(hex, 2));

/**
 * How strongly an ink prints against the paper, as a share of the full ink's
 * contrast: the soft and faint inks are the full ink let up, so on a guide
 * that carries one glyph ink they print as that ink at this coverage.
 */
export const inkStrength = (ink: Ink): number => {
  const paper = luminance(press.colors.paper);
  const full = luminance(press.colors[INKS.ink]);
  return Math.min(1, Math.max(0, (paper - luminance(press.colors[INKS[ink]])) / (paper - full)));
};
