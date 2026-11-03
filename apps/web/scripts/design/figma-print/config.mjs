/**
 * The one table the Figma print's stages read (docs/FIGMA_PRINT.md §3): the
 * measure script, the planner, the receiver and the plugin bundle all take
 * their settings from here, so no stage carries its own copy.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** apps/web */
export const APP = path.resolve(HERE, '../../..');
/** The directory an environment variable names, resolved, or null where it names none. */
const dirFromEnv = (name) => (process.env[name]?.trim() ? path.resolve(process.env[name]) : null);
/**
 * Build output of every stage (gitignored). `FIGMA_PRINT_OUT` moves the whole
 * tree, so a test or a second pipeline runs every stage against its own.
 * `FIGMA_PRINT_RAW` moves the measured trees alone, which the measure writes
 * and the plan reads, so one set of trees plans into more than one output.
 */
export const OUT = dirFromEnv('FIGMA_PRINT_OUT') ?? path.join(APP, '.figma-print');
const PLANS = path.join(OUT, 'plans');

export const CONFIG = {
  /** The isolated production build the site acceptance serves, which the print's own ports stay clear of; the measure reads the fixture build at `backend.base`. */
  base: 'http://localhost:3602',
  /** Both sides of the one breakpoint (60rem). */
  viewports: [
    { name: 'wide', width: 1440, height: 900 },
    { name: 'narrow', width: 390, height: 844 },
  ],
  prints: ['design', 'wire'],
  /** The stage every bento page prints inside. */
  root: '[data-print]',
  /** How long a page's layout must hold still before it is read, and the most the script waits for that. */
  settle: { quietMs: 1500, maxMs: 20_000, pollMs: 250 },
  /** CDP requests in flight at once. */
  cdpBatch: 64,
  /** The receiver, on loopback only; it reads a request body up to `bodyLimit` bytes, which a PNG of the tallest route frame fits. */
  receiver: { host: 'localhost', port: 4719, holdMs: 25_000, bodyLimit: 64 * 1024 * 1024 },
  /**
   * The print backend (docs/FIGMA_PRINT.md §3.5), a disposable local Supabase
   * stack the fixture build reads (`backend.mjs`). `projectId` names its
   * containers, volumes and network, so it is never another stack on the
   * machine. Every port the CLI opens is drawn, in order, from the block
   * `ports` (both ends included), which no other stack here uses. `base` is
   * the loopback origin the fixture build serves at, apart from the build
   * of `base` above. `exclude` names the services the print never
   * reads, which the stack does not start. `epoch` is the instant the
   * fixture's dates are written against: its open ballots are open and its
   * closed ones closed at that instant. Every reader's browser reads with its
   * clock fixed there (`session.mjs`); the build, its server and the mint
   * read a clock that stood at the epoch when the run began and runs on from
   * it (`clock.mjs`), so a session's life and a rate window still pass; the
   * database's own scheduled jobs are held (fixture/10-clock.sql). `timeZone`
   * is the zone the site's processes and every reader's browser read in, so
   * a date prints the same wherever the run is. `member` is the one member
   * the fixture holds, whom the seed hands the fixture as a setting beside
   * the epoch. `startMs` bounds one `supabase start`.
   */
  backend: {
    projectId: 'taruu-figma-print',
    ports: { first: 55460, last: 55479 },
    base: 'http://localhost:3610',
    exclude: ['studio', 'postgres-meta', 'mailpit', 'imgproxy', 'logflare', 'vector', 'supavisor', 'edge-runtime'],
    epoch: '2026-10-26T07:00:00.000Z',
    timeZone: 'Asia/Jerusalem',
    member: { id: 'f19a0000-0000-4000-8000-000000000001', email: 'reader@figma-print.test' },
    startMs: 15 * 60_000,
  },
  /** The Figma file the plugin may print into, and its pages by role (docs/FIGMA_PRINT.md §8). */
  figma: {
    fileKey: 'OAjf2lk86lCosGpu1QYrBs',
    namespace: 'taruu',
    pages: [
      { role: 'design-system', name: 'Design system', adopt: '0:1' },
      { role: 'site', name: 'Site', adopt: '5:3' },
    ],
    /** Box tolerance in px (docs/FIGMA_PRINT.md §9). */
    tolerance: 1,
    /**
     * How far a text's glyphs may ink past its line box, as a share of its line
     * height: side bearings and overhanging marks. Stacking order is printed
     * wherever two layers' ink could meet (docs/FIGMA_PRINT.md §5).
     */
    textOverhang: 0.2,
    /**
     * Bounds on the variants the component census derives from shape
     * (docs/FIGMA_PRINT.md §7): the shapes one group of variant values may
     * split into, and the variants a component may gain so. A measured size in
     * a shape could otherwise make a variant of every occurrence.
     */
    census: { shapesPerGroup: 4, derivedPerComponent: 16 },
    /** Main-thread work per slice before the plugin yields to the editor. */
    sliceMs: 40,
  },
  paths: {
    raw: dirFromEnv('FIGMA_PRINT_RAW') ?? path.join(OUT, 'raw'),
    /** One directory per fixture run (`serve-build.mjs`), of mode 0700, holding what the run must not leave behind; the run removes its own. */
    runs: path.join(OUT, 'runs'),
    plans: PLANS,
    /** The plan bundle: the planner writes it, the plugin carries it, the receiver and the check read it. */
    bundle: path.join(PLANS, 'bundle.json'),
    reports: path.join(OUT, 'reports'),
    kit: path.join(OUT, 'kit.json'),
    plugin: path.join(HERE, 'plugin'),
  },
};

/** The computed properties the walker reads for every element. */
export const STYLE_PROPS = [
  'display', 'position', 'top', 'right', 'bottom', 'left', 'z-index', 'float', 'box-sizing',
  'flex-direction', 'flex-wrap', 'justify-content', 'align-items', 'align-content', 'align-self', 'justify-items', 'justify-self',
  'flex-grow', 'flex-shrink', 'flex-basis', 'order', 'row-gap', 'column-gap',
  'grid-template-columns', 'grid-template-rows', 'grid-column-start', 'grid-column-end', 'grid-row-start', 'grid-row-end', 'grid-auto-flow',
  'width', 'height', 'min-width', 'max-width', 'min-height',
  'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
  'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
  'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
  'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
  'overflow-x', 'overflow-y', 'clip-path',
  'background-color', 'background-image', 'background-size', 'background-position', 'background-repeat',
  'box-shadow', 'opacity', 'visibility', 'mix-blend-mode', 'filter', 'backdrop-filter', 'transform', 'object-fit',
  'color', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing',
  'text-align', 'text-transform', 'text-decoration-line', 'white-space', 'direction', 'unicode-bidi',
  'font-variant-numeric', '-webkit-line-clamp', 'text-overflow', 'text-wrap-style', 'vertical-align',
];

/** The computed properties read for an input's placeholder. */
export const PLACEHOLDER_PROPS = ['color', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'opacity'];

/**
 * The properties whose authored token the measure stage resolves, each with
 * the declarations that can set it, most specific first. A box side or corner
 * is written once, by its logical name: cascade.mjs maps it onto the physical
 * side each element's own direction gives it, so a left-to-right island (a
 * phone number, an e-mail field) resolves its own sides. `color` comes first,
 * since a `currentcolor` in any later property reads its chains.
 */
export const BOUND_PROPS = {
  color: ['color'],
  'background-color': ['background-color', 'background'],
  'background-image': ['background-image', 'background'],
  'box-shadow': ['box-shadow'],
  'font-size': ['font-size', 'font'],
  'font-family': ['font-family', 'font'],
  'line-height': ['line-height', 'font'],
  'letter-spacing': ['letter-spacing'],
  'row-gap': ['row-gap', 'gap', 'grid-row-gap', 'grid-gap'],
  'column-gap': ['column-gap', 'gap', 'grid-column-gap', 'grid-gap'],
  'padding-block-start': ['padding-block-start', 'padding-block', 'padding'],
  'padding-block-end': ['padding-block-end', 'padding-block', 'padding'],
  'padding-inline-start': ['padding-inline-start', 'padding-inline', 'padding'],
  'padding-inline-end': ['padding-inline-end', 'padding-inline', 'padding'],
  'border-block-start-color': ['border-block-start-color', 'border-block-color', 'border-block-start', 'border-block', 'border-color', 'border'],
  'border-block-end-color': ['border-block-end-color', 'border-block-color', 'border-block-end', 'border-block', 'border-color', 'border'],
  'border-inline-start-color': ['border-inline-start-color', 'border-inline-color', 'border-inline-start', 'border-inline', 'border-color', 'border'],
  'border-inline-end-color': ['border-inline-end-color', 'border-inline-color', 'border-inline-end', 'border-inline', 'border-color', 'border'],
  'border-block-start-width': ['border-block-start-width', 'border-block-width', 'border-block-start', 'border-block', 'border-width', 'border'],
  'border-start-start-radius': ['border-start-start-radius', 'border-radius'],
  'border-start-end-radius': ['border-start-end-radius', 'border-radius'],
  'border-end-start-radius': ['border-end-start-radius', 'border-radius'],
  'border-end-end-radius': ['border-end-end-radius', 'border-radius'],
};

/**
 * The properties whose declared keyword the plan needs where the computed
 * value resolves it away, with the declarations that can set each, as in
 * BOUND_PROPS: an `auto` margin takes a flex line's free space, and an
 * `auto` inset leaves its side of a positioned box unanchored, though Chrome
 * reports every inset of a positioned box in px.
 */
export const KEYWORD_PROPS = {
  'margin-block-start': ['margin-block-start', 'margin-block', 'margin'],
  'margin-block-end': ['margin-block-end', 'margin-block', 'margin'],
  'margin-inline-start': ['margin-inline-start', 'margin-inline', 'margin'],
  'margin-inline-end': ['margin-inline-end', 'margin-inline', 'margin'],
  'inset-block-start': ['inset-block-start', 'inset-block', 'inset'],
  'inset-block-end': ['inset-block-end', 'inset-block', 'inset'],
  'inset-inline-start': ['inset-inline-start', 'inset-inline', 'inset'],
  'inset-inline-end': ['inset-inline-end', 'inset-inline', 'inset'],
};

/** The keywords KEYWORD_PROPS records; any other declared value is the computed one. */
export const KEYWORDS = ['auto'];

/** The physical insets, which apply to positioned boxes only (CSS Position 3 §3.1). */
export const INSETS = ['top', 'right', 'bottom', 'left'];

/**
 * The initial values the cascade reads need, by physical property: what one
 * declared `initial`, or reset to it, or not declared at all, is. Every inset
 * starts `auto` (CSS Position 3 §3.1) and every border colour `currentcolor`
 * (CSS Backgrounds 3 §3.1), which reads the element's own colour.
 */
export const INITIAL_VALUES = Object.fromEntries(INSETS.flatMap((side) => [[side, 'auto'], [`border-${side}-color`, 'currentcolor']]));

/** Properties that inherit (CSS Cascade 5 §7.2), besides every custom property: one left undeclared, or declared `unset`, takes its parent's declaration. */
export const INHERITED = new Set(['color', 'font-size', 'font-family', 'line-height', 'letter-spacing']);
