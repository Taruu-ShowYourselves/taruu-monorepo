/**
 * Taruu Design System - the press language (the readable site's newspaper
 * surface). The CSS face of this table is the `--np-*` block of
 * apps/web/src/styles/tokens.css; the canvas face is
 * apps/real-time-diffusion-ui-poc/src/tokens. Both read this one source.
 */

export const press = {
  colors: {
    paper: '#FDFDFC',
    'paper-2': '#F7F6F2',
    'paper-box': '#FFFFFF',
    desk: '#EDEBE5',
    ink: '#191816',
    'ink-soft': '#3B3833',
    'ink-faint': '#65615A',
    red: '#E0301E',
    /** Spot red set as text: 6.7:1 on paper, where `red` is 4.47:1. */
    'red-dark': '#B0220F',
    'red-ink': '#7A1607',
    blue: '#1D4ED8',
    'blue-ink': '#14328F',
    green: '#059669',
    'green-ink': '#046C4E',
    /** The handoff's box shadow (`HomepageExperience`: rgba(20, 17, 14, a)), a warm black under the ink. */
    shade: '#14110E',
  },
  fonts: {
    display: 'Heebo',
    body: 'Assistant',
    meta: 'IBM Plex Sans Hebrew',
  },
  /** Rules, in px. */
  rules: {
    hair: 1,
    rule: 2,
    heavy: 4,
    masthead: 6,
  },
  /** Radii, in px. */
  radii: {
    card: 10,
    pill: 9999,
  },
  /** The focus ring (`tokens.css` `--focus-ring-width` outside `--focus-ring-offset`), in px. */
  focus: {
    ring: 2,
    offset: 2,
  },
  /** The page's measure, in px. */
  container: 1600,
  motion: {
    ease: [0.2, 0, 0, 1],
    durationSnapMs: 120,
    durationMs: 200,
    /** The nav dock's slide in and out (`Masthead` `.navDock`), on the CSS `ease` curve. */
    durationRevealMs: 320,
    easeReveal: [0.25, 0.1, 0.25, 1],
  },
} as const;

export type Press = typeof press;
export type PressColor = keyof Press['colors'];
export type PressFont = keyof Press['fonts'];
