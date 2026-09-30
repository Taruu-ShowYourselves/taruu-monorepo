/**
 * The runtime (docs/REAL_TIME_DIFFUSION_UI.md §7): boot leaves the document as
 * html, an empty head and a body holding the one canvas; after that every
 * pixel is the model's.
 *
 * copy + data -> element tree (pages) -> box tree (layout) -> frames per
 * section (plan) -> guide sketch per frame (paint) -> service -> keyframe ->
 * presenter (a convex combination of keyframes); input -> scroll, lift, act.
 */

import { localePath } from '@sync/civic/i18n/config';
import { lightnessOf } from '@sync/print/lab';
import { screenOf, type Screen } from '@sync/print/screen';
import { offInkTone, screenReach } from '@sync/print/separate';
import { reconnectDelayMs } from '@sync/civic/living-consensus/live';
import {
  styleLabelsOf,
  stylesUrlOf,
  type StyleLabel,
} from '@sync/civic/living-consensus/service-url';
import {
  getStoredMunicipality,
  isTown,
  LOCATE_OPTIONS,
  setStoredMunicipality,
} from '@sync/civic/locality';
import { municipalityFromCoords, KNESSET_SCOPE } from '@sync/shared';
import { loadYoga } from 'yoga-layout/load';
import {
  BREAKPOINTS,
  metaOf,
  theme,
  type Locale,
  type Theme,
  type Painted,
  type WashValue,
} from '../components';
import { find, layout, walk, type Laid, type Rect } from '../layout';
import { subtreeInk } from '../paint/inked';
import { DOCK } from '../pages/dock';
import { dockRevealed, NAV_REVEAL, NAV_REVEAL_SLACK_PX } from '@sync/civic/press/nav-reveal';
import type { MandateDecision } from '@sync/civic/living-consensus/mandate';
import { NO_DESKS, type Desks, type LocateFailure } from '../pages/desks';
import { NO_FIELD } from '../pages/intro';
import { readPictures } from './pictures';
import { homePage, plateWidthPx, routePlates } from '../pages/home';
import { cached, type Measurer } from '../text';
import {
  fontFaces,
  INKS,
  MODEL,
  press,
  printPalette,
  lookPrint,
  rendererStyle,
  rgbOf,
  type FontFile,
  type Look,
  type Surface,
} from '../tokens';
import {
  beforeOf,
  derivedOf,
  framesUnder,
  gridOf,
  planFrames,
  planOverlay,
  underViewport,
  variantNamed,
  variantOf,
  wanted,
  type Derived,
  type Grid,
  type GridLimits,
  type PlannedFrame,
  type SectionSpan,
} from './frames';
import { readDesk, readField } from './data';
import { damageOf, digestOf, extentOf, repaintOf, type Patch, type PatchLimits } from './damage';
import { driftNext, drifting, successorFadeMs } from './drift';
import {
  placeOf,
  readLook,
  readVersion,
  readPlace,
  readTown,
  scrollOf,
  writeLook,
  writePlace,
  writeTown,
} from './history';
import { choicesOf, type Choice } from './hit';
import {
  AT_START,
  interact,
  isKey,
  liveChoice,
  type Effect,
  type Intent,
  type Interaction,
  type World,
} from '../engine/input/interact';
import {
  DOCUMENT_STACK,
  OVERLAYS,
  overlayOf,
  stackOf,
  type OverlayContext,
} from '../engine/overlay';
import {
  initialData,
  nextWake,
  reduce as reduceData,
  type DataEffect,
  type DataIntent,
  type DataState,
  type ReadSource,
} from '../engine/data';
import {
  at as trackAt,
  bandsAt,
  cubicBezier,
  documentAt as handoffDocumentAt,
  handoffPose,
  handoffProgress,
  retarget,
  SCRUB_EASE,
  valueOf,
  type Band,
  type HandoffPose,
  type HandoffScene,
  type Track,
  drive,
  entrances,
  exitEnd,
  faceChange,
  leaving,
  loopAt,
  motionSheet,
  NO_MOTION,
  NONE_LEAVING,
  NOT_ENTERED,
  paletteMap,
  paletteOf,
  posesAt,
  presences,
  progress,
  restPose,
  rgbOfHex,
  settled,
  SHOWN,
  TRANSITIONS,
  type Affine,
  type Aim,
  type Entering,
  type EntranceRow,
  type FaceBox,
  type Host,
  type Leaving,
  type Leavings,
  type Motion,
  type MotionSheet,
  type Pose,
  type Rgb,
  type Seen,
  type Timed,
  type Transition,
} from '../engine/motion';
import { entrancesOf, NO_ENTRANCES, unprintedOf, type Entrances } from './entrances';
import { faceIdsOf, facesOf, NO_FACES, shiftBody, type Faces } from './faces';
import { heldBy, stageOf, type Stage } from './stage';
import { RUNTIME } from './limits';
import { browserMeasurer } from './measure';
import { startPainter, type PainterOverlay } from './painter';
import type { ShownPrint } from './riso';
import { startTextureStream } from './texture-stream';
import {
  createPresenter,
  type Held,
  type Shown,
  type ShownFades,
  type ShownLoop,
  type ShownPose,
} from './present';
import { sheersOf } from '../paint/sheer';
import { fadesOf, shownFades } from './fades';
import { labelPhases } from './labels';
import { atRest, columnReach, stretchesOf, stretchScale, type StretchColumn } from './stretches';
import { loopsOf, type LoopBox, type Pulse } from './loops';
import { scrollMax } from './scroll';

/** The alphabet whose glyph bounds define the ink height, per script. */
/** The advance that is a CSS `ch`. */
const CH_SAMPLE = '0';

/** A press colour in code values; the tokens are hex, so none reads as nothing. */
const PRESS_RGB = new Map(
  Object.entries(press.colors).map(([name, hex]) => [name, rgbOfHex(hex) ?? ([0, 0, 0] as Rgb)])
);
const pressRgb = (name: keyof typeof press.colors): Rgb => PRESS_RGB.get(name) ?? [0, 0, 0];

/**
 * The order the presenter's pose budget reads (docs/RTD_ANIMATION.md §4):
 * what the reader presses, then points at, then focuses, then the faces
 * leaving, then the rows of entrances, then what is returning; nearer the
 * viewport's centre first within each.
 */
const POSE_PRIORITY = {
  pressed: 0,
  hovered: 1,
  focused: 2,
  leaving: 3,
  entering: 4,
  returning: 5,
} as const;
const INK_SAMPLE: Record<Locale, string> = {
  he: 'אבגדהוזחטיכלמנסעפצקרשת',
  en: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
};

interface Config {
  readonly service: string;
  readonly worker: string;
  readonly locale: Locale;
  readonly fonts: Readonly<Record<FontFile, string>>;
}

function boot(): { canvas: HTMLCanvasElement; config: Config } {
  const params = new URL(import.meta.url).searchParams;
  document.querySelector('script')?.remove();
  for (const element of [document.documentElement, document.body]) {
    Object.assign(element.style, { margin: '0', height: '100%', overflow: 'hidden' });
  }
  const canvas = document.createElement('canvas');
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: '100%',
    height: '100%',
    display: 'block',
    touchAction: 'pinch-zoom',
    webkitTapHighlightColor: 'transparent',
  });
  document.body.append(canvas);
  return {
    canvas,
    config: {
      service: params.get('service') ?? '',
      worker: params.get('worker') ?? '',
      locale: params.get('locale') === 'en' ? 'en' : 'he',
      fonts: {
        heebo: params.get('heebo') ?? '',
        assistant: params.get('assistant') ?? '',
        plex: params.get('plex') ?? '',
        plexBold: params.get('plexBold') ?? '',
      },
    },
  };
}

async function loadFonts(fonts: Config['fonts']): Promise<void> {
  for (const face of fontFaces(fonts)) document.fonts.add(await face.load());
}

const GRID_LIMITS: GridLimits = {
  grid: MODEL.grid,
  minSide: MODEL.minSide,
  maxSide: MODEL.maxSide,
  acrossMax: MODEL.acrossMax,
  inkFloor: MODEL.inkFloor,
};

/** A patch's grid and shapes are the renderer's; its feather the damage row's (docs/RTD_ENGINES.md §8a). */
const PATCH_LIMITS: PatchLimits = {
  grid: MODEL.grid,
  minSide: MODEL.minSide,
  maxSide: MODEL.maxSide,
  feather: RUNTIME.damage.featherPx,
  minFeather: RUNTIME.damage.minFeatherPx,
};

/** A section's span, digest, crossings and smallest glyph, from the laid page. */
function sectionsOf(
  laid: Laid,
  surfaces: ReadonlyMap<string, Surface>,
  inkRatio: number
): SectionSpan[] {
  return laid.children.flatMap((child) => {
    const id = child.element.id;
    if (id === undefined) return [];
    const crossings: (readonly [number, number])[] = [];
    let smallestInk = Infinity;
    for (const box of walk(child)) {
      const meta = metaOf(box.element);
      const { rect } = box;
      // A join may not cut a glyph, a mark or a bar; a rule or a box may straddle one.
      const inked = box.lines
        ? box.lines.some((line) => line.runs.length > 0)
        : meta?.role === 'mark' || meta?.role === 'bar';
      if (!inked) continue;
      crossings.push([rect.x, rect.x + rect.width]);
      for (const line of box.lines ?? []) {
        for (const run of line.runs)
          smallestInk = Math.min(smallestInk, run.font.sizePx * inkRatio);
      }
    }
    return [
      {
        id,
        y: child.rect.y,
        height: child.rect.height,
        digest: digestOf(child),
        surface: surfaces.get(id) ?? 'paper',
        crossings,
        smallestInk,
      },
    ];
  });
}

export async function main(): Promise<void> {
  const { canvas, config } = boot();
  const { locale } = config;
  await loadFonts(config.fonts);
  const browser = browserMeasurer();
  const measurer: Measurer = cached(browser);
  const inkRatio = browser.inkRatio(press.fonts.display, MODEL.weight, INK_SAMPLE[locale]);
  // Each face's `ch`, so a `max-inline-size: 24ch` is the site's width in that face.
  const chEms = {
    display: browser.advance(press.fonts.display, MODEL.weights.display, CH_SAMPLE),
    body: browser.advance(press.fonts.body, MODEL.weights.body, CH_SAMPLE),
    meta: browser.advance(press.fonts.meta, MODEL.weights.meta, CH_SAMPLE),
  };
  const t: Theme = theme(locale, inkRatio, chEms);
  // The join section's plates, read with the layout engine: a plate a frame is ordered without prints as a hatch block.
  const plateSources = routePlates(locale);
  const [yoga, pictures] = await Promise.all([
    loadYoga(),
    Promise.race([
      readPictures(plateSources, plateWidthPx(t)),
      new Promise<Map<string, ImageBitmap>>((resolve) => {
        setTimeout(() => {
          resolve(new Map());
        }, RUNTIME.boot.platesWaitMs);
      }),
    ]),
  ]);
  let presenter = createPresenter(canvas);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // The live texture (§13.2a): the model's texture of the viewport, asked
  // again as each lands, strictly below every wanted keyframe.
  const stream = startTextureStream({
    url: config.service,
    sample: (width) => presenter.sample(width),
    upload: (slot, bitmap) => {
      presenter.texture(slot, bitmap);
    },
  });
  /** The live print's terms for a screen and the page's palette, kept while the screen is the same. */
  let printTerms: { readonly screen: Screen; readonly terms: Omit<ShownPrint, 'textures' | 'mix' | 'cssPerModel'> } | null =
    null;
  const livePrint = (now: number): ShownPrint | null => {
    const screen = toneScreen();
    if (!screen?.tile) return null;
    if (printTerms?.screen !== screen) {
      const palette = printPalette('paper');
      const paper = rgbOf(palette.paper);
      const ink = rgbOf(palette.ink);
      printTerms = {
        screen,
        terms: {
          paper,
          ink,
          cell: screen.cell,
          keepLuma: screen.keepLuma,
          tile: screen.tile,
          reach: screenReach(
            screen.cell,
            offInkTone(screen.keepLuma, lightnessOf(...paper), lightnessOf(...ink), screen.cell)
          ),
        },
      };
    }
    return { ...printTerms.terms, cssPerModel: 1 / grid.scale, ...stream.shown(now) };
  };

  // The page, laid out for the grid.
  let grid: Grid = gridOf({ width: 1, height: 1 }, t.zoom, GRID_LIMITS);
  let viewport = { width: 0, height: 0 };
  let laid: Laid | null = null;
  let sections: SectionSpan[] = [];
  let frames: PlannedFrame[] = [];
  let choices: Choice[] = [];
  let generation = 0;
  // The page's data - the desks, the field (§13.7), the clock - is the data
  // engine's store (docs/RTD_ENGINES.md §3), folded one intent at a time.
  let data: DataState = initialData(NO_DESKS, NO_FIELD, KNESSET_SCOPE);
  const mandate: readonly MandateDecision[] = [];
  let recomposeWanted = false;

  // The look (§13.2) and the style control, the first overlay root (§13.6):
  // the catalogue names the looks; until it lands the control is not shown.
  let look: Look = readLook(new URL(window.location.href));
  // The version of the votes section (§13.12): in the URL, read once; the homepage's own when absent.
  const version = readVersion(new URL(window.location.href));
  let catalogue: readonly StyleLabel[] = [];
  /** The catalogue's body as the service sent it: the separations' screens are read from it (§13.2a). */
  let styles: unknown = null;
  /** The screen the look's live texture prints through, once the catalogue has named it (§13.2a). */
  const toneScreen = (): Screen | null => {
    const row = lookPrint(look).tone;
    return row === null ? null : screenOf(styles, row);
  };
  let controlOpen: boolean | null = null;
  let overlays: PainterOverlay[] = [];
  let overlayFrames: PlannedFrame[] = [];
  /** Everything a frame key depends on beyond its section: the edition, the runtime, the look. */
  const salt = () => `${locale}:v${RUNTIME.version}:${look}`;

  // Keyframes. A stale one is a keyframe of a section that has since changed,
  // shown shifted to the section's new rows until the new keyframe crossfades in.
  interface HeldFrame {
    readonly held: Held;
    frame: PlannedFrame;
    readonly since: number;
    /** The noise phase it was painted at (§13.4). */
    readonly phase: number;
    /** How it crossfades in - and its predecessor out: a face arriving on its enter's span and ease. */
    readonly fade: Timed;
    stale: { until: number | null } | null;
    /** The section's tree it was sketched from: a damage is found against it (docs/RTD_ENGINES.md §8a). */
    readonly source: Laid | null;
    /** A patch laid over a base: shown until its key's whole painting lands. */
    readonly provisional: boolean;
    /** The area patched into it since it was last painted whole, model px². */
    readonly patched: number;
  }
  /**
   * What the last compose did with a new frame it could not keep: in flight
   * already, painted at a lowered scale, over no base, its section reflowed,
   * its base re-keyed untouched, a patch, whole, or patched to its own area.
   */
  type RepairOutcome =
    | 'ordered'
    | 'lowered'
    | 'no base'
    | 'none'
    | 'reflow'
    | 'untouched'
    | 'patch'
    | 'whole'
    | 'spent';
  /** A frame of a changed section repainted from the painting under it: where, over which, at its phase. */
  interface Repair {
    readonly base: string;
    readonly patch: Patch;
    readonly phase: number;
    readonly patched: number;
  }
  /** By frame key; a predecessor leaving under its successor by its key at its phase. */
  const held = new Map<string, HeldFrame>();
  const orders = new Map<
    string,
    { frame: PlannedFrame; generation: number; phase: number; repair?: Repair }
  >();
  /** The repairs the last compose planned, by the new frame's key. */
  const repairs = new Map<string, Repair>();
  let lost = false;
  /**
   * The page's place on the noise loop (§13.4): one phase for every frame,
   * so frames of one material share the field; not in any key. It steps on
   * while a look drifts, and a held frame behind it is painted again as its
   * own successor.
   */
  let phase = 0;
  /** A predecessor's place in `held` while it leaves. */
  const leavingKey = (key: string, at: number) => `${key}@${at}`;
  // The nav dock (§13.6): shown over the sections that reveal it, slid in
  // and out over the site's reveal transition from `dockSince`.
  let dockShown = false;
  let dockSince = 0;
  /** How far the dock has slid to where it is going, 0 to 1. */
  const dockSlid = (now: number) =>
    progress(dockSince, now, TRANSITIONS.reveal, reducedMotion.matches);
  /** An overlay root's choices are there only while it shows: the dock's, when it stands. */
  const overlayShown = (overlay: string | undefined) =>
    overlay === undefined || overlayOf(overlay)?.stands !== 'nav' || dockShown;

  // Where the reader is, what they point at, what is pressed and what hover
  // is painted (§13.5): the interaction engine's state (docs/RTD_ENGINES.md
  // §6), folded one intent at a time; the runtime performs its effects.
  let interaction: Interaction = AT_START;
  // The choices' poses (docs/RTD_ANIMATION.md §4): each choice's motion sheet,
  // derived when the page is composed, and the live poses the driver holds.
  let motion: Motion = NO_MOTION;
  let sheets = new Map<string, MotionSheet>();
  let choiceById = new Map<string, Choice>();
  // The entrances (docs/RTD_ANIMATION.md §4): the hosts composed, their rows'
  // paintings, and the hosts already seen - seen for good, across recomposes.
  let entranceHosts: Entrances = NO_ENTRANCES;
  let entered: Entering = NOT_ENTERED;
  // The handoff (docs/RTD_ANIMATION.md §4): the stage composed, the scrub
  // following its progress, and what it draws this tick - none at rest.
  let stage: Stage | null = null;
  // None until the next tick: after a jump the scrub stands where the scroll does.
  let scrub: Track | null = null;
  let handoffNow: { readonly pose: HandoffPose; readonly scene: HandoffScene } | null = null;
  const rowById = new Map<string, EntranceRow>();
  // Presence (docs/RTD_ANIMATION.md §4): the boxes keyed by a face; the old
  // faces leaving; the paintings pinned under each while it leaves - its
  // section's rests as they were and their before frames; the before frames
  // put in a face's place at its exit's end; and each section whose new
  // face arrives from when its old one has gone, on its enter's span.
  let faces: Faces = NO_FACES;
  let leavingFaces: Leavings = NONE_LEAVING;
  const pins = new Map<string, readonly string[]>();
  const pinned = (): ReadonlySet<string> => new Set([...pins.values()].flat());
  const promoted = new Set<string>();
  const arriving = new Map<string, { readonly start: number; readonly fade: Timed }>();
  // The ambient loops (docs/RTD_ANIMATION.md §4): the elements that declare
  // one, and when each began to show it - its clock, as CSS starts an
  // animation when its element mounts or its selector matches.
  let loopBoxes: readonly LoopBox[] = [];
  const bornAt = new Map<string, number>();
  /** The fades last drawn into the presenter's map, and as a key. */
  let fadesDrawn: ShownFades | null = null;
  /** Each drawn fade entry's animated fades, whose values its factor takes each frame. */
  let fadePulses: readonly (readonly Pulse[])[] = [];
  /** Each labelled glyph's id: whose clock its shimmer runs on. */
  let fadeLabels: readonly string[] = [];
  /** The stretch columns of the page as composed, each on its instrument's clock. */
  let stretchColumns: readonly StretchColumn[] = [];
  let drawnFades = '';
  /** Whether the fades and the washes are drawn at all: a test measuring keyframes alone turns them off, across recomposes. */
  let fadesOn = true;
  let loopsOn = true;
  /** A test's pinned loop time (A21), or null: each loop runs from when it was born. */
  let loopClock: number | null = null;
  /** The plan by key, as composed: a before frame's rest frame is found by it. */
  let planByKey = new Map<string, PlannedFrame>();
  /** An entrance row's rest: the palette of the surface it sits on. */
  const rowRest = (id: string): Pose => {
    const painting = entranceHosts.paintings.get(id);
    return restPose({
      back: pressRgb(painting?.back ?? 'paper'),
      fore: pressRgb(painting?.fore ?? 'ink'),
      accent: pressRgb(painting?.accent ?? 'red'),
    });
  };
  /** A host still to settle: armed, or playing with a row not yet at rest. */
  const unsettled = (host: Host, now: number) => !settled(host, entered.seen, now);
  /** Whether a section holds a host still to settle: its frames keep their phase. */
  const sectionEntering = (section: string, now: number) =>
    (entranceHosts.sections.get(section) ?? []).some((host) => unsettled(host, now));
  /**
   * What a section's before frames leave unprinted: every entrance row in it
   * while a host there is still to settle, and its faces while motion plays.
   */
  const unprintedFor = (section: string, now: number): readonly string[] => [
    ...(sectionEntering(section, now) ? unprintedOf(entranceHosts, section) : []),
    ...(reducedMotion.matches ? [] : faceIdsOf(faces, section)),
  ];
  /**
   * A frame's before frame (docs/RTD_ANIMATION.md §4): its section with what
   * moves over it unprinted - while a host there is still to settle and a
   * row of it lies over the frame, or a face does and motion plays; else none.
   */
  const beforeFor = (frame: PlannedFrame, now: number): PlannedFrame | null => {
    if (frame.space !== 'document') return null;
    const under = (body: Rect) => framesUnder([frame], body, 'document').length > 0;
    const entering = (entranceHosts.sections.get(frame.section) ?? []).some(
      (host) => unsettled(host, now) && host.rows.some((row) => under(row.body))
    );
    const faced =
      !reducedMotion.matches &&
      faces.boxes.some((box) => box.section === frame.section && under(box.body));
    return entering || faced ? beforeOf(frame, unprintedFor(frame.section, now)) : null;
  };
  /** Whether a held before frame is still the one its rest frame wants. */
  const beforeWanted = (key: string, now: number) => {
    const derived = derivedOf(key);
    const rest = derived ? planByKey.get(derived.rest) : undefined;
    return rest !== undefined && beforeFor(rest, now)?.key === key;
  };
  /**
   * Whether what lies under a face is the model's painting of its section
   * without its faces alone: its rests held whole, each with its before
   * frame, and no entrance there still to settle.
   */
  const faceUnderlaid = (box: FaceBox, now: number) =>
    !sectionEntering(box.section, now) &&
    framesUnder(frames, box.body, 'document').every((frame) => {
      const before = held.get(frame.key)?.provisional === false ? beforeFor(frame, now) : null;
      return before !== null && held.has(before.key);
    });
  /** The paintings a face's exit reads: the rests under it and their before frames. */
  const underFace = (box: FaceBox, now: number): readonly string[] =>
    framesUnder(frames, box.body, 'document').flatMap((frame) => {
      const before = beforeFor(frame, now);
      return before ? [frame.key, before.key] : [frame.key];
    });
  /** A face's rest: the paper of the surface it sits on. */
  const faceRest = (box: FaceBox): Pose =>
    restPose({
      back: pressRgb(faces.papers.get(box.id) ?? 'paper'),
      fore: pressRgb('ink'),
      accent: pressRgb('red'),
    });
  /** A choice inside a face whose frames have not yet shown: not reachable, not posed. */
  const hiddenByFace = (choice: Choice) => {
    if (choice.space !== 'document') return false;
    const x = choice.rect.x + choice.rect.width / 2;
    const y = choice.rect.y + choice.rect.height / 2;
    return faces.boxes.some(
      ({ section, body }) =>
        arriving.has(section) &&
        x >= body.x &&
        x <= body.x + body.width &&
        y >= body.y &&
        y <= body.y + body.height
    );
  };
  /**
   * Whether what lies under a row is the model's painting of its section
   * without it: every frame over its body has its before frame held.
   */
  const rowUnderlaid = (row: EntranceRow, now: number) =>
    framesUnder(frames, row.body, 'document').every((frame) => {
      const before = beforeFor(frame, now);
      return before !== null && held.has(before.key);
    });
  /** A derived frame again from its rest frame: a state's variant, or the before frame while wanted. */
  const rederive = (base: PlannedFrame, derived: Derived, now: number): PlannedFrame | null =>
    derived.kind === 'state' ? variantOf(base, derived) : beforeFor(base, now);
  const sheetOf = (choice: Choice): MotionSheet =>
    motionSheet(
      {
        states: choice.states,
        press: choice.press,
        palette: {
          back: pressRgb(choice.painting.back),
          fore: pressRgb(choice.painting.fore),
          accent: pressRgb(choice.painting.accent),
        },
        knockout: pressRgb(choice.painting.knockout),
      },
      { ink: (ink) => pressRgb(INKS[ink]), rule: (kind) => t.rule(kind) }
    );

  const toModel = (css: number) => css * grid.scale;
  const max = () => scrollMax(laid?.rect.height ?? 0, grid.height);
  /** What the reducer reads of the page, at this step. */
  const world = (): World => ({
    choices,
    reachable: (choice) => overlayShown(choice.overlay) && !hiddenByFace(choice),
    // The pointer finds what the handoff draws under it.
    documentAt: (x, y, scroll) =>
      handoffNow
        ? handoffDocumentAt(handoffNow.pose, handoffNow.scene, scroll, { x, y })
        : { x, y: y + scroll },
    scale: grid.scale,
    viewportHeight: grid.height,
    viewportCssHeight: viewport.height,
    max: max(),
    reducedMotion: reducedMotion.matches,
    tokens: {
      arrowCss: RUNTIME.input.arrowCss,
      pageShare: RUNTIME.input.pageShare,
      dragShare: RUNTIME.input.dragShare,
      scrollMs: RUNTIME.input.scrollMs,
      urlIdleMs: RUNTIME.input.urlIdleMs,
      hoverDwellMs: TRANSITIONS.dwell.ms,
    },
  });
  const perform = (effect: Effect) => {
    switch (effect.kind) {
      case 'activate': {
        const choice = choices.find(({ id }) => id === effect.id);
        if (choice) activate(choice);
        break;
      }
      case 'pump':
        pump();
        break;
      case 'writeUrl':
        writeUrl('replace');
        break;
    }
  };
  /** One intent folded into the interaction; its effects performed. */
  const dispatch = (intent: Intent, now = performance.now()) => {
    if (intent.kind === 'go' && intent.jump) scrub = null;
    const step = interact(interaction, intent, world(), now);
    interaction = step.state;
    step.effects.forEach(perform);
  };
  const deadlineMs = (size: { readonly width: number; readonly height: number }) =>
    MODEL.msPerPixel * size.width * size.height * RUNTIME.model.deadlineHeadroom +
    RUNTIME.model.transferMs;
  /** A section's tree in the page as laid now. */
  const sectionOf = (id: string): Laid | null =>
    laid?.children.find((child) => child.element.id === id) ?? null;

  /**
   * The painting a new frame is repaired from: a stale painting of its
   * section still shown at its column and row, at the same geometry, over
   * the section where it lay; the latest of them.
   */
  const baseOf = (planned: PlannedFrame, section: Laid): [string, HeldFrame] | null => {
    let base: [string, HeldFrame] | null = null;
    for (const [key, entry] of held) {
      const { frame, source } = entry;
      const shown = entry.stale !== null && entry.stale.until === null;
      if (
        !shown ||
        !source ||
        derivedOf(key) !== null ||
        frame.space !== 'document' ||
        frame.section !== planned.section ||
        frame.column !== planned.column ||
        frame.row !== planned.row ||
        frame.rect.x !== planned.rect.x ||
        frame.rect.y !== planned.rect.y ||
        frame.rect.width !== planned.rect.width ||
        frame.rect.height !== planned.rect.height ||
        frame.paint.width !== planned.paint.width ||
        frame.paint.height !== planned.paint.height ||
        source.rect.x !== section.rect.x ||
        source.rect.y !== section.rect.y
      )
        continue;
      if (!base || entry.since > base[1].since) base = [key, entry];
    }
    return base;
  };
  /**
   * Damage (docs/RTD_ENGINES.md §8a): each new frame of a changed section
   * painted at its own scale, over a base, is repainted from
   * it - the base itself under the new key where no change reaches the
   * frame, a patch where the change lies in bare paper, else whole. One
   * patch a frame costs less than the frame while it is smaller (a
   * request's time is its area's, T(A) = kA + s), so a frame takes patches
   * until they sum to its area.
   */
  const planRepairs = () => {
    repairs.clear();
    const page = laid;
    if (!page) return;
    let pageInk: Rect[] | null = null;
    const repair = (planned: PlannedFrame): RepairOutcome => {
      if (orders.has(planned.key)) return 'ordered';
      if (
        planned.paint.width !== planned.rect.width ||
        planned.paint.height !== planned.rect.height
      )
        return 'lowered';
      const section = sectionOf(planned.section);
      const base = section && baseOf(planned, section);
      const source = base?.[1].source;
      if (!section || !base || !source) return 'no base';
      const [baseKey, entry] = base;
      const damage = damageOf(source, section);
      if (damage.kind !== 'boxes') return damage.kind;
      const extents = damage.roots.flatMap((root) => {
        const extent = extentOf(root, measurer, t.direction);
        return extent ? [extent] : [];
      });
      pageInk ??= subtreeInk(page, measurer, t.direction);
      const ink = [...subtreeInk(source, measurer, t.direction), ...pageInk];
      const repaint = repaintOf(planned.rect, extents, ink, PATCH_LIMITS);
      if (repaint.kind === 'untouched') {
        held.delete(baseKey);
        held.set(planned.key, { ...entry, frame: planned, stale: null, source: section });
        painter.alias(baseKey, planned.key);
        stats.rekeyed += 1;
        return 'untouched';
      }
      if (repaint.kind === 'whole') return 'whole';
      const { rect } = repaint.patch;
      const patched = entry.patched + rect.width * rect.height;
      if (patched >= planned.rect.width * planned.rect.height) return 'spent';
      repairs.set(planned.key, {
        base: baseKey,
        patch: repaint.patch,
        phase: entry.phase,
        patched,
      });
      return 'patch';
    };
    stats.damage = frames
      .filter((planned) => !held.has(planned.key))
      .map((planned) => ({ key: planned.key, outcome: repair(planned) }));
    stats.repairs = repairs.size;
  };

  /**
   * A recompose's faces (docs/RTD_ANIMATION.md §4): each old face leaving
   * where its face changed and what lay under it was held - moved with its
   * section - its paintings pinned until its exit ends, and its section's new
   * face arriving from then; a face that came back returns, and its section
   * arrives as any other.
   */
  const presenceChange = (
    facesBefore: Faces,
    underlaidFaces: ReadonlyMap<string, readonly string[]>,
    sectionsBefore: readonly SectionSpan[],
    now: number
  ) => {
    const shiftOf = (section: string) => {
      const was = sectionsBefore.find(({ id }) => id === section);
      const is = sections.find(({ id }) => id === section);
      return was && is ? is.y - was.y : 0;
    };
    const moved = (box: FaceBox) => shiftBody(box, shiftOf(box.section));
    const kept: Leavings = new Map(
      [...leavingFaces].map(([id, going]) => [id, { ...going, box: moved(going.box) }])
    );
    leavingFaces = faceChange({
      leaving: kept,
      before: facesBefore.boxes.map(moved),
      after: faces.boxes,
      underlaid: ({ id }) => underlaidFaces.has(id),
      reducedMotion: reducedMotion.matches,
      now,
    });
    for (const [id, going] of kept) {
      if (leavingFaces.has(id)) continue;
      pins.delete(id);
      arriving.delete(going.box.section);
    }
    // A section's new face arrives once the last of its old faces has gone.
    const last = new Map<string, Leaving>();
    for (const [id, going] of leavingFaces) {
      if (!pins.has(id)) pins.set(id, underlaidFaces.get(id) ?? []);
      const latest = last.get(going.box.section);
      if (!latest || exitEnd(going) > exitEnd(latest)) last.set(going.box.section, going);
    }
    for (const [section, going] of last) {
      arriving.set(section, {
        start: exitEnd(going),
        fade: { ms: going.box.ms, ease: press.motion.ease },
      });
    }
  };
  /**
   * A face's exit ended: the rests pinned under it go, and its before frames
   * stand in its place as the section's stale painting, leaving as the new
   * face arrives over them.
   */
  const promote = (going: Leaving) => {
    const keys = pins.get(going.box.id) ?? [];
    pins.delete(going.box.id);
    const still = pinned();
    for (const key of keys) {
      const entry = held.get(key);
      if (!entry || still.has(key)) continue;
      if (derivedOf(key)?.kind !== 'before') {
        presenter.release(entry.held);
        held.delete(key);
        continue;
      }
      promoted.add(key);
      const arrived = [...held.entries()]
        .filter(
          ([other, over]) =>
            over.stale === null &&
            derivedOf(other) === null &&
            over.frame.section === entry.frame.section &&
            overlapping(over.frame, entry.frame)
        )
        .map(([, over]) => over.since + over.fade.ms);
      entry.stale = { until: arrived.length > 0 ? Math.max(...arrived) : null };
    }
  };

  /**
   * The page again, for the frame. Unchanged sections keep their keys and
   * keyframes, re-pointed to where the sections now sit; a changed section's
   * keyframes go stale - shown shifted and clipped to the rows the section
   * still spans - until its new keyframes land. The reader keeps their place.
   */
  const compose = () => {
    const composeStarted = performance.now();
    generation += 1;
    recomposeWanted = false;
    const before = sections;
    // The faces as they were, and for each one underlaid the paintings its exit would read.
    const facesBefore = faces;
    const underlaidFaces = new Map(
      facesBefore.boxes
        .filter((box) => faceUnderlaid(box, composeStarted))
        .map((box) => [box.id, underFace(box, composeStarted)])
    );
    const place = laid ? placeOf(sections, interaction.scroll.target, t.floor) : null;
    const page = homePage(
      t,
      { width: grid.width, height: grid.height },
      { locale, desks: data.desks, field: data.field, mandate, version }
    );
    laid = layout(page.root, { width: grid.width, direction: t.direction }, yoga, measurer);
    sections = sectionsOf(laid, page.surfaces, inkRatio);
    frames = planFrames(sections, grid, salt(), GRID_LIMITS);
    stats.hardJoins = frames.filter(({ hard }) => hard).length;
    choices = choicesOf(laid, toModel(RUNTIME.input.hitMinCss));
    // The overlay roots (docs/RTD_ENGINES.md §10), each laid out at the
    // viewport's size, in the registry's order.
    overlays = [];
    overlayFrames = [];
    if (catalogue.length > 0) controlOpen ??= viewport.width >= BREAKPOINTS.md;
    const overlayContext: OverlayContext = {
      t,
      frame: { width: grid.width, height: grid.height },
      locale,
      look,
      catalogue,
      controlOpen: controlOpen ?? false,
    };
    for (const overlay of OVERLAYS) {
      const composed = overlay.compose(overlayContext);
      if (!composed) continue;
      const root = layout(composed, { width: grid.width, direction: t.direction }, yoga, measurer);
      const box = find(root, overlay.id);
      if (!box) continue;
      overlays.push({ id: overlay.id, laid: root });
      overlayFrames.push(
        planOverlay({ id: overlay.id, rect: box.rect, digest: digestOf(box) }, salt(), GRID_LIMITS)
      );
      choices.push(...choicesOf(root, toModel(RUNTIME.input.hitMinCss), 'viewport', overlay.id));
    }
    choiceById = new Map(choices.map((choice) => [choice.id, choice]));
    loopBoxes = [
      ...loopsOf(laid),
      ...overlays.flatMap(({ id, laid: root }) => loopsOf(root, 'viewport', id)),
    ];
    // The fades (docs/RTD_ANIMATION.md §4), drawn into the presenter's map when they change.
    const fades = shownFades(
      fadesOf(laid, measurer, t.direction, GRID_LIMITS.grid),
      sheersOf(laid).list,
      pressRgb,
      laid.rect,
      GRID_LIMITS.grid,
      {
        entries: RUNTIME.present.fadeEntries,
        sheers: RUNTIME.present.sheers,
        labels: RUNTIME.present.labels,
        gate: RUNTIME.present.fadeGate,
      }
    );
    const fadesKey = JSON.stringify(fades.shown);
    if (fadesKey !== drawnFades) {
      if (fadesOn) presenter.fades(fades.shown);
      drawnFades = fadesKey;
      fadesDrawn = fades.shown;
    }
    fadePulses = fades.pulses;
    fadeLabels = fades.labels;
    stats.labelIds = fades.labels;
    stats.fades = fades.shown;
    stats.fadesDropped = fades.dropped;
    const stretched = stretchesOf(laid, measurer, t.direction, GRID_LIMITS.grid);
    stretchColumns = stretched.columns;
    const composedAt = performance.now();
    // Each loop's and each animated fade's clock starts when it is first composed.
    const declared = new Set([
      ...loopBoxes.map(({ id }) => id),
      ...fades.pulses.flat().map(({ id }) => id),
      ...fades.labels,
      ...stretched.ids,
    ]);
    for (const id of bornAt.keys()) if (!declared.has(id)) bornAt.delete(id);
    for (const id of declared) if (!bornAt.has(id)) bornAt.set(id, composedAt);
    sheets = new Map(choices.map((choice) => [choice.id, sheetOf(choice)]));
    entranceHosts = entrancesOf(laid, t.zoom);
    faces = facesOf(laid, t.zoom);
    planByKey = new Map(frames.map((planned) => [planned.key, planned]));
    presenceChange(facesBefore, underlaidFaces, before, composeStarted);
    const staged = stageOf(laid);
    stage = staged && heldBy(staged, frames);
    stats.stage = stage;
    rowById.clear();
    for (const host of entranceHosts.hosts) for (const row of host.rows) rowById.set(row.id, row);
    painter.page(laid, overlays, generation);
    const live = new Map([...overlayFrames, ...frames].map((planned) => [planned.key, planned]));
    const pinnedKeys = pinned();
    for (const [key, entry] of held) {
      const planned = live.get(key);
      if (planned) {
        entry.frame = planned;
        entry.stale = null;
        continue;
      }
      // A variant or a before frame follows its rest frame while it is still
      // the same painting; without one it is gone. One pinned under a face
      // leaving, or put in its place, stays as a stale painting does.
      const derived = derivedOf(entry.frame.key);
      if (derived && !pinnedKeys.has(key) && !promoted.has(key)) {
        const base = live.get(derived.rest);
        const again = base ? rederive(base, derived, performance.now()) : null;
        if (again?.key === key) {
          entry.frame = again;
          entry.stale = null;
        } else {
          presenter.release(entry.held);
          held.delete(key);
        }
        continue;
      }
      if (entry.frame.space === 'viewport') {
        // An overlay repainted: the old frame stays until the new one crossfades in.
        const still = overlayFrames.some(({ section }) => section === entry.frame.section);
        if (!still || entry.stale) {
          presenter.release(entry.held);
          held.delete(key);
        } else entry.stale = { until: null };
        continue;
      }
      const was = before.find(({ id }) => id === entry.frame.section);
      const now = sections.find(({ id }) => id === entry.frame.section);
      // A painting already stale stays while it is shown: it is still the base its successor is repaired from.
      // One that never showed - a new face's, waiting on an exit - is gone.
      if (
        !was ||
        !now ||
        (entry.stale && entry.stale.until !== null) ||
        entry.since > composeStarted
      ) {
        presenter.release(entry.held);
        held.delete(key);
        continue;
      }
      const shift = now.y - was.y;
      const clip = {
        top: Math.max(entry.frame.clip.top + shift, now.y),
        bottom: Math.min(entry.frame.clip.bottom + shift, now.y + now.height),
      };
      if (clip.bottom <= clip.top) {
        presenter.release(entry.held);
        held.delete(key);
        continue;
      }
      entry.frame = {
        ...entry.frame,
        rect: { ...entry.frame.rect, y: entry.frame.rect.y + shift },
        clip,
      };
      entry.stale = { until: null };
    }
    planRepairs();
    if (place) {
      const y = scrollOf(sections, place, t.floor);
      if (y !== null) dispatch({ kind: 'go', y, jump: true });
    }
    dispatch({ kind: 'go', y: interaction.scroll.target, jump: false });
    stats.layoutMs = Math.max(stats.layoutMs, performance.now() - composeStarted);
    pump();
  };
  /** The page again at the next frame: data arriving together recomposes once. */
  const recompose = () => {
    recomposeWanted = true;
  };

  // Keyframes: the painter draws and sends each frame's guide off the main
  // thread; the frames under the viewport first, then ahead, then behind.
  const painter = startPainter({
    url: config.worker,
    init: { service: config.service, fonts: config.fonts, direction: t.direction, zoom: t.zoom },
    pictures,
    onIdle: () => {
      pump();
    },
    onFailed: (key) => {
      // A patch whose base the worker no longer holds is painted whole next.
      if (orders.get(key)?.repair) repairs.delete(key);
      orders.delete(key);
    },
    onFrame: (key, _painted, bitmap) => {
      everPainted = true;
      const order = orders.get(key);
      orders.delete(key);
      // A keyframe is accepted while its key is in the plan: the key names the
      // sketch, so a frame painted a recompose ago is still the frame wanted;
      // a hover variant while its rest key is (§13.5), a before frame while
      // its host is still to settle. Under a held frame it is the successor
      // only at a newer phase (§13.4).
      const derived = derivedOf(key);
      const base = [...overlayFrames, ...frames].find(
        (candidate) => candidate.key === (derived?.rest ?? key)
      );
      const again = base && derived ? rederive(base, derived, performance.now()) : base;
      const planned = again?.key === key ? again : undefined;
      const current = held.get(key);
      const at = order?.phase ?? phase;
      // A patch lands over nothing of its key; its key's whole painting lands over it at any phase.
      const provisional = order?.repair !== undefined;
      const superseded =
        current !== undefined && (provisional || (!current.provisional && current.phase >= at));
      if (!planned || lost || superseded) {
        bitmap.close();
        return;
      }
      makeRoomFor(planned);
      const uploadStarted = performance.now();
      const slot = presenter.upload(bitmap);
      stats.uploadMs = Math.max(stats.uploadMs, performance.now() - uploadStarted);
      bitmap.close();
      if (!slot) stats.dropped += 1;
      if (slot) {
        const now = performance.now();
        // The rate is measured from the first keyframe on: boot's layout is not a frame gap.
        if (held.size === 0) stats.worstGapMs = 0;
        // A successor fades in over the frame's own repaint interval, its
        // predecessor leaving under it; a first keyframe over the crossfade;
        // a new face's from when its old face has gone, on its enter's span.
        const arrival =
          current || derived || planned.space !== 'document'
            ? undefined
            : arriving.get(planned.section);
        const start = arrival ? Math.max(now, arrival.start) : now;
        const fade: Timed = arrival
          ? arrival.fade
          : {
              ...TRANSITIONS.keyframe,
              ms: current
                ? successorFadeMs(current.since, now, TRANSITIONS.keyframe.ms)
                : TRANSITIONS.keyframe.ms,
            };
        if (current) {
          held.delete(key);
          held.set(leavingKey(key, current.phase), { ...current, stale: { until: now + fade.ms } });
          if (current.provisional) stats.converged += 1;
          else stats.drifted += 1;
        }
        if (provisional) {
          repairs.delete(key);
          stats.patched += 1;
        }
        held.set(key, {
          held: slot,
          frame: planned,
          since: start,
          phase: at,
          fade,
          stale: null,
          source: planned.space === 'document' ? sectionOf(planned.section) : null,
          provisional,
          patched: order?.repair?.patched ?? 0,
        });
        // Stale keyframes under a new rest frame leave once it has crossfaded in;
        // a derived frame succeeds nothing, and a painting pinned under a face leaving stays.
        if (!derived) {
          const pinnedKeys = pinned();
          for (const [heldKey, entry] of held) {
            if (
              entry.stale?.until === null &&
              !pinnedKeys.has(heldKey) &&
              overlapping(entry.frame, planned)
            ) {
              entry.stale.until = start + fade.ms;
            }
          }
        }
      }
      pump();
    },
  });

  const overlapping = (a: PlannedFrame, b: PlannedFrame) =>
    a.space === b.space && a.clip.top < b.clip.bottom && a.clip.bottom > b.clip.top;

  /** The painted state's frames: those the choice crosses, under the variant key (§13.5). */
  const paintedFrames = (): PlannedFrame[] => {
    const { painted } = interaction;
    if (painted === null) return [];
    const choice = choices.find(({ id }) => id === painted.id);
    if (!choice) return [];
    return framesUnder(
      choice.space === 'viewport' ? overlayFrames : frames,
      choice.rect,
      choice.space
    ).map((frame) => variantOf(frame, painted));
  };
  const samePainted = (a: Painted, b: Painted | null) =>
    b !== null && a.id === b.id && a.state === b.state;

  /**
   * The frames worth holding now, in the order they are asked for: the
   * overlays and the frames under the viewport, nearest the centre first;
   * the painted hover's variants; then ahead of the scroll and behind - as
   * many as the presenter holds, so a frame that would not be held is never
   * ordered.
   */
  const underBand = (band: Band) => underViewport(frames, band.top, band.bottom - band.top);
  /**
   * The document band on screen: the viewport's, or while the handoff runs
   * the span of both its layers' - the stage lowered by its lag, the site
   * layer reading past the viewport's bottom by its scale.
   */
  const onScreen = (): Band => {
    const top = interaction.scroll.y;
    if (!handoffNow) return { top, bottom: top + grid.height };
    const { stage: lowered, site } = bandsAt(handoffNow.pose, handoffNow.scene, top);
    return {
      top: Math.min(lowered.top, site.top),
      bottom: Math.max(lowered.bottom, site.bottom),
    };
  };

  const wantedNow = (): PlannedFrame[] => {
    const now = performance.now();
    const top = interaction.scroll.y;
    const ahead = wanted(frames, top, grid.height, interaction.direction);
    // The frames within a viewport of the view, and the before frames of
    // those held (docs/RTD_ANIMATION.md §4): what lies under an entrance's
    // rows, prefetched behind the rest frames it pairs with.
    const near = ahead.filter(
      ({ clip }) => clip.bottom > top - grid.height && clip.top < top + 2 * grid.height
    );
    const befores = near.flatMap((frame) => {
      const before = held.get(frame.key)?.provisional === false ? beforeFor(frame, now) : null;
      return before ? [before] : [];
    });
    const tiers = [
      ...overlayFrames.filter(({ section }) => overlayShown(section)),
      ...underBand(onScreen()),
      ...paintedFrames(),
      ...overlayFrames.filter(({ section }) => !overlayShown(section)),
      ...near,
      ...befores,
      ...ahead,
    ];
    const seen = new Set<string>();
    const list: PlannedFrame[] = [];
    // A layer stays free for a keyframe landing over a held one (a successor, a
    // variant), and the paintings pinned under a face leaving keep theirs.
    const room = Math.max(1, presenter.capacity() - RUNTIME.present.spareLayers - pinned().size);
    for (const frame of tiers) {
      if (seen.has(frame.key)) continue;
      seen.add(frame.key);
      list.push(frame);
      if (list.length === room) break;
    }
    return list;
  };

  /**
   * Frees a layer for `incoming` when none is free: the stale frame soonest
   * to leave first, else a held frame that is not wanted now. One always
   * exists: the wanted set leaves a layer spare and the incoming frame is in it.
   */
  function makeRoomFor(incoming: PlannedFrame) {
    if (held.size < presenter.capacity()) return;
    const pinnedKeys = pinned();
    const leaving = [...held.entries()]
      .filter(([key, entry]) => entry.stale !== null && !pinnedKeys.has(key))
      .sort(([, a], [, b]) => (a.stale?.until ?? Infinity) - (b.stale?.until ?? Infinity))[0];
    if (leaving) {
      presenter.release(leaving[1].held);
      held.delete(leaving[0]);
      return;
    }
    const keep = new Set(wantedNow().map(({ key }) => key));
    keep.add(incoming.key);
    const centre = interaction.scroll.y + grid.height / 2;
    const distance = (f: PlannedFrame) => Math.abs((f.clip.top + f.clip.bottom) / 2 - centre);
    const spare = [...held.entries()]
      .filter(([key]) => !keep.has(key) && !pinnedKeys.has(key))
      .sort((a, b) => distance(b[1].frame) - distance(a[1].frame))[0];
    if (!spare) return;
    presenter.release(spare[1].held);
    held.delete(spare[0]);
  }

  // The renderer not there: nothing ever painted within `lostAfter` deadlines
  // of the first order, and the surface has nothing to say - it leaves for
  // the readable site. Once a keyframe has landed the renderer is there; a
  // later empty hold (every frame re-keyed by a look, a relayout) is a wait,
  // not an absence.
  let firstOrderAt: number | null = null;
  let everPainted = false;
  const watchRenderer = (now: number) => {
    if (firstOrderAt === null || everPainted || held.size > 0) return;
    const first = frames[0];
    if (first && now - firstOrderAt > deadlineMs(first.paint) * RUNTIME.model.lostAfter) {
      lost = true;
      window.location.replace(localePath(locale));
    }
  };

  /** Drift runs only while a look is on, the page is visible and motion is not reduced (§13.4). */
  const driftGate = () =>
    drifting({
      look,
      visible: document.visibilityState === 'visible',
      reducedMotion: reducedMotion.matches,
    });
  /**
   * What drift paints next: the visible frames - the overlays and those
   * under the viewport, nearest the centre first - behind the page's phase,
   * else the phase steps on. Strictly below every wanted frame.
   */
  const driftNow = () => {
    if (!driftGate()) return null;
    const now = performance.now();
    // A frame under an entrance still to settle keeps its phase: its before
    // frame shares its noise (docs/RTD_ANIMATION.md §4).
    const visible = [...overlayFrames, ...underBand(onScreen())].filter(
      (frame) => !orders.has(frame.key) && !sectionEntering(frame.section, now)
    );
    return driftNext(visible, (key) => held.get(key)?.phase, phase, RUNTIME.drift.phaseStep);
  };

  /** Every wanted frame held whole and the painter idle: the live texture may ask (§13.2a). */
  let wantedHeld = false;
  function pump() {
    wantedHeld = false;
    if (lost || !laid || !painter.idle()) return;
    const wantedList = wantedNow();
    const missing = wantedList.find(
      (candidate) => !held.has(candidate.key) && !orders.has(candidate.key)
    );
    // A patched frame is painted whole next, before drift (docs/RTD_ENGINES.md §8a).
    const converge = missing
      ? undefined
      : wantedList.find(
          (candidate) => held.get(candidate.key)?.provisional === true && !orders.has(candidate.key)
        );
    wantedHeld = !missing && !converge && orders.size === 0;
    const drift = (missing ?? converge) ? null : driftNow();
    const next = missing ?? converge ?? drift?.frame;
    if (!next) return;
    if (drift) phase = drift.phase;
    firstOrderAt ??= performance.now();
    const derived = derivedOf(next.key);
    const repair = next === missing ? repairs.get(next.key) : undefined;
    // One phase for the whole page: frames of one material share the noise
    // field; a before frame takes its rest frame's, so the paper is the same,
    // and a patch its base's.
    const at = repair
      ? repair.phase
      : derived?.kind === 'before'
        ? (held.get(derived.rest)?.phase ?? phase)
        : phase;
    orders.set(next.key, { frame: next, generation, phase: at, ...(repair ? { repair } : {}) });
    painter.order({
      frame: next,
      style: rendererStyle(next.surface, look),
      palette: printPalette(next.surface),
      print: lookPrint(look).line,
      phase: at,
      state:
        derived?.kind === 'before'
          ? { painted: null, unprinted: unprintedFor(next.section, performance.now()) }
          : { painted: derived ? { id: derived.id, state: derived.state } : null },
      deadlineMs: deadlineMs(repair ? repair.patch.rect : next.paint),
      generation,
      ...(repair ? { patch: { base: repair.base, patch: repair.patch } } : {}),
    });
  }
  // Drift resumes as the page shows again or motion is allowed again.
  document.addEventListener('visibilitychange', () => {
    pump();
  });
  reducedMotion.addEventListener('change', () => {
    pump();
  });

  // The viewport, and the frame it is painted as.
  let measured = { width: canvas.clientWidth, height: canvas.clientHeight };
  let resizeTimer: ReturnType<typeof setTimeout> | null = null;
  new ResizeObserver(([entry]) => {
    if (!entry) return;
    const { inlineSize, blockSize } = entry.contentBoxSize[0] ?? {};
    measured = {
      width: inlineSize ?? entry.contentRect.width,
      height: blockSize ?? entry.contentRect.height,
    };
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(relayout, viewport.width === 0 ? 0 : RUNTIME.input.resizeDebounceMs);
  }).observe(canvas);

  function relayout() {
    const { width, height } = measured;
    if (width === 0 || height === 0 || (width === viewport.width && height === viewport.height))
      return;
    const place = laid
      ? placeOf(sections, interaction.scroll.y, t.floor)
      : readPlace(new URL(window.location.href));
    viewport = { width, height };
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    presenter.resize(Math.round(width * ratio), Math.round(height * ratio));
    grid = gridOf(viewport, t.zoom, GRID_LIMITS);
    presenter.allocate(
      Math.min(MODEL.maxSide, grid.width),
      grid.frameHeight,
      RUNTIME.present.budgetBytes
    );
    stats.layers = presenter.capacity();
    held.clear();
    orders.clear();
    compose();
    const y = scrollOf(sections, place, t.floor);
    dispatch({ kind: 'go', y: y ?? 0, jump: true });
  }

  // WebGL context loss: every keyframe is gone; ask for the frames again.
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    lost = true;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    presenter = createPresenter(canvas);
    stream.clear();
    presenter.resize(canvas.width, canvas.height);
    presenter.allocate(
      Math.min(MODEL.maxSide, grid.width),
      grid.frameHeight,
      RUNTIME.present.budgetBytes
    );
    held.clear();
    orders.clear();
    repairs.clear();
    // The fades' map went with the context: drawn again as they stand.
    presenter.fades(fadesOn ? fadesDrawn : null);
    lost = false;
    pump();
  });

  // Where the reader is, in the URL.
  const writeUrl = (record: 'push' | 'replace') => {
    const url = writePlace(
      new URL(window.location.href),
      placeOf(sections, interaction.scroll.target, t.floor)
    );
    if (url.href === window.location.href) return;
    if (record === 'push') window.history.pushState(null, '', url);
    else window.history.replaceState(window.history.state, '', url);
  };
  window.addEventListener('popstate', () => {
    const y = scrollOf(sections, readPlace(new URL(window.location.href)), t.floor);
    if (y !== null) dispatch({ kind: 'go', y, jump: false });
  });

  // What a choice does.
  const activate = (choice: Choice) => {
    const { target } = choice;
    if (target.kind === 'leaves') {
      window.location.assign(localePath(locale, `/${target.path}`));
      return;
    }
    if (target.kind === 'visits') {
      window.open(target.url, '_blank', 'noopener');
      return;
    }
    if (target.kind === 'opens') {
      const section = sections.find(({ id }) => id === target.section);
      if (section) {
        dispatch({ kind: 'go', y: section.y, jump: false });
        writeUrl('push');
      }
      return;
    }
    if (target.act === 'town') chooseTown(target.town);
    else if (target.act === 'question') {
      dispatchData({ kind: 'show', desk: target.desk, vote: target.vote });
    } else if (target.act === 'locale') window.location.assign(localePath(target.locale));
    else if (target.act === 'locate') locate();
    else if (target.act === 'change') settleLocality({ ...data.desks.locality, asking: true });
    else if (target.act === 'map') {
      dispatchData({ kind: 'map', town: target.town });
    } else if (target.act === 'look') chooseLook(target.look);
    else if (target.act === 'fold') {
      controlOpen = !(controlOpen ?? true);
      recompose();
    } else settleLocality({ ...data.desks.locality, detected: null, failed: null });
  };

  // The look: in the URL, never stored; every frame re-keys and the page
  // repaints viewport first, each frame crossfading from the old look (§13.2).
  const chooseLook = (next: Look) => {
    if (next === look) return;
    look = next;
    stream.clear();
    window.history.replaceState(
      window.history.state,
      '',
      writeLook(new URL(window.location.href), look)
    );
    recompose();
  };
  const readCatalogue = async () => {
    const endpoint = stylesUrlOf(config.service);
    if (!endpoint) return;
    for (let attempt = 0; catalogue.length === 0 && !lost; attempt += 1) {
      try {
        const response = await fetch(endpoint, { headers: { accept: 'application/json' } });
        if (response.ok) {
          styles = await response.json();
          catalogue = styleLabelsOf(styles);
        }
      } catch {
        // A service still starting: asked again after the backoff.
      }
      if (catalogue.length > 0) {
        recompose();
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, reconnectDelayMs(attempt)));
    }
  };
  void readCatalogue();

  // The data engine's effects: a read sent (one per source in flight, a
  // source's reads cancelled together), a recompose; and its one timer, set
  // to the store's next wake - the clock's tick or a read going stale.
  const inFlight = new Map<ReadSource, AbortController>();
  let dataWake: ReturnType<typeof setTimeout> | undefined;
  const readSource = (source: ReadSource, scope: string) => {
    const reads = new AbortController();
    inFlight.set(source, reads);
    const settle = (intent: DataIntent) => {
      if (reads.signal.aborted) return;
      inFlight.delete(source);
      dispatchData(intent);
    };
    if (source === 'field') {
      void readField(scope, reads.signal).then((read) => {
        settle({ kind: 'field', read, now: Date.now() });
      });
    } else {
      void readDesk(scope, reads.signal).then((read) => {
        settle({ kind: 'arrived', source, scope, read, now: Date.now() });
      });
    }
  };
  const performData = (effect: DataEffect) => {
    switch (effect.kind) {
      case 'read':
        readSource(effect.source, effect.scope);
        break;
      case 'cancel':
        inFlight.get(effect.source)?.abort();
        inFlight.delete(effect.source);
        break;
      case 'recompose':
        recompose();
        break;
    }
  };
  /** One data intent folded into the store; its effects performed; its next wake set. */
  function dispatchData(intent: DataIntent) {
    const step = reduceData(data, intent);
    data = step.state;
    step.effects.forEach(performData);
    clearTimeout(dataWake);
    const now = Date.now();
    dataWake = setTimeout(
      () => {
        dispatchData({ kind: 'clock', now: Date.now() });
      },
      nextWake(data, now) - now
    );
  }
  const awake = () => document.visibilityState === 'visible' && navigator.onLine;
  document.addEventListener('visibilitychange', () => {
    dispatchData({ kind: 'awake', awake: awake(), now: Date.now() });
  });
  window.addEventListener('online', () => {
    dispatchData({ kind: 'awake', awake: awake(), now: Date.now() });
  });
  window.addEventListener('offline', () => {
    dispatchData({ kind: 'awake', awake: awake(), now: Date.now() });
  });
  const settleLocality = (locality: Desks['locality']) => {
    dispatchData({ kind: 'locality', locality });
  };
  /** The reader's standing choice: kept on the device, in the URL, and read at once. */
  const chooseTown = (town: string) => {
    setStoredMunicipality(town);
    window.history.replaceState(
      window.history.state,
      '',
      writeTown(new URL(window.location.href), town)
    );
    dispatchData({ kind: 'town', town, now: Date.now() });
  };
  /** Asks the device where it is; a match waits for the reader to confirm it. The position never leaves the device. */
  const locate = () => {
    const unmatched = (failed: LocateFailure) => {
      settleLocality({ ...data.desks.locality, detected: null, failed, locating: false });
    };
    if (!('geolocation' in navigator)) {
      unmatched('unsupported');
      return;
    }
    settleLocality({ ...data.desks.locality, failed: null, locating: true });
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const match = municipalityFromCoords(coords.latitude, coords.longitude);
        if (match)
          settleLocality({
            ...data.desks.locality,
            detected: match.name,
            failed: null,
            locating: false,
          });
        else unmatched('nearby');
      },
      (error) => {
        unmatched(error.code === error.PERMISSION_DENIED ? 'permission' : 'nearby');
      },
      LOCATE_OPTIONS
    );
  };
  // Input: wheel, keys, pointer and touch - each an intent for the reducer.
  window.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const css = event.deltaMode === 0 ? event.deltaY : event.deltaY * RUNTIME.input.wheelLineCss;
      dispatch({ kind: 'wheel', css });
    },
    { passive: false }
  );
  window.addEventListener('keydown', (event) => {
    if (!isKey(event.key)) return;
    dispatch({ kind: 'key', key: event.key, shift: event.shiftKey });
    event.preventDefault();
  });
  const at = (event: PointerEvent) => ({ x: event.offsetX, y: event.offsetY });
  canvas.addEventListener('pointermove', (event) => {
    if (!event.isPrimary) return;
    dispatch({
      kind: 'drag',
      pointer: event.pointerId,
      at: at(event),
      touch: event.pointerType !== 'mouse',
    });
  });
  canvas.addEventListener('pointerleave', () => {
    dispatch({ kind: 'leave' });
  });
  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    dispatch({ kind: 'press', pointer: event.pointerId, at: at(event) });
  });
  canvas.addEventListener('pointercancel', (event) => {
    dispatch({ kind: 'cancel', pointer: event.pointerId });
  });
  canvas.addEventListener('pointerup', (event) => {
    dispatch({ kind: 'release', pointer: event.pointerId, at: at(event) });
  });

  // Whose day this is: the URL's town, else the stored choice, else the ask.
  {
    const stored = getStoredMunicipality();
    const town =
      readTown(new URL(window.location.href), isTown) ?? (isTown(stored) ? stored : null);
    dispatchData({ kind: 'boot', town, now: Date.now() });
    if (!awake()) dispatchData({ kind: 'awake', awake: false, now: Date.now() });
  }

  // The frame loop: settle the scroll and the lift, pick the frames on screen, draw.
  const stats = {
    frames: 0,
    worstGapMs: 0,
    last: 0,
    keyframes: 0,
    scrollY: 0,
    sections: 0,
    uploadMs: 0,
    layoutMs: 0,
    /** The longest draw call: a GPU stall shows here, not in the upload. */
    drawMs: 0,
    /** Live textures landed (§13.2a). */
    textures: 0,
    gapAt: '',
    /** Frames the plan holds, and how many of them the presenter holds. */
    planned: 0,
    /** Keyframes the presenter could not hold on arrival: always zero (§13.1). */
    dropped: 0,
    /** Frames cut through a crossing: a section that fit no other way (§13.1). */
    hardJoins: 0,
    /** Layers the presenter holds at the frame size. */
    layers: 0,
    /** CSS px per model px: what a test maps the box tree through. */
    scale: 1,
    /** The choices in document model px, for a test to aim at. */
    choices: [] as readonly Choice[],
    /** The document's height in model px, and the viewport's on the latent grid: the foot is their difference. */
    documentHeight: 0,
    gridHeight: 0,
    /** Desk reads still in flight; the page recomposes when each lands. */
    reading: 0,
    /** The data store's clock: the moment time left is printed against (docs/RTD_ENGINES.md §3). */
    clock: 0,
    /** The look the page is in, and the overlay roots planned (§13.2, §13.6). */
    look: 'plain' as Look,
    overlays: 0,
    /** The page's noise phase, turns, and the successors drift has landed (§13.4). */
    phase: 0,
    drifted: 0,
    /**
     * Damage (docs/RTD_ENGINES.md §8a): patches landed, paintings re-keyed
     * untouched, patched frames painted whole since, and the repairs the
     * last compose planned.
     */
    patched: 0,
    rekeyed: 0,
    converged: 0,
    repairs: 0,
    /** How the last compose repaired each new frame it could not keep: a test reads why a frame was painted whole. */
    damage: [] as readonly { readonly key: string; readonly outcome: RepairOutcome }[],
    /** The choice whose state is painted, which state, and the variants held (§13.5). */
    hover: null as string | null,
    painted: null as Painted | null,
    /** The focused choice, and whether the focus arrived by the keyboard, so its ring prints (docs/RTD_ENGINES.md §2). */
    focus: null as string | null,
    focusVisible: false,
    variants: 0,
    /** The poses showing, ranked (docs/RTD_ANIMATION.md §4): each choice's move and the palette it shows in. */
    poses: [] as readonly {
      id: string;
      x: number;
      y: number;
      scale: number;
      opacity: number;
      back: Rgb;
      fore: Rgb;
    }[],
    /** The entrances (docs/RTD_ANIMATION.md §4): each host, its rows, and the hosts seen - when each played. */
    entrances: {
      hosts: [] as readonly {
        id: string;
        top: number;
        bottom: number;
        threshold: number;
        ms: number;
        rise: number;
        rows: readonly {
          id: string;
          left: number;
          right: number;
          top: number;
          bottom: number;
          delayMs: number;
          fades: boolean;
        }[];
      }[],
      seen: {} as Readonly<Record<string, number>>,
      /** The before frames held, and the rows showing over theirs rather than the paper. */
      befores: 0,
      underlaid: [] as readonly string[],
    },
    /**
     * Presence (docs/RTD_ANIMATION.md §4): the boxes keyed by a face, the old
     * faces leaving and when each exit ends, the paintings pinned under them,
     * the before frames standing in a face's place, the sections whose new
     * face is arriving, and the exits ended so far.
     */
    presence: {
      faces: [] as readonly {
        id: string;
        section: string;
        face: string;
        left: number;
        right: number;
        top: number;
        bottom: number;
        exitY: number;
        underlaid: boolean;
      }[],
      leaving: [] as readonly {
        id: string;
        face: string;
        since: number;
        end: number;
        underlaid: boolean;
      }[],
      pinned: [] as readonly string[],
      promoted: [] as readonly string[],
      arriving: [] as readonly string[],
      ended: 0,
    },
    /** The fades drawn into the map, and the rects past its table, drawn as none. */
    fades: null as ShownFades | null,
    fadesDropped: 0,
    /** Each fade entry's factor this frame: its animated fades' values. */
    fadePulse: [] as readonly number[],
    /** Each labelled glyph's id, and its groups' phases this frame (below nought: each stroke's own opacity). */
    labelIds: [] as readonly string[],
    labelPhase: [] as readonly (readonly number[])[],
    /** Loops in view past the presenter's block, undrawn (none, within the budget). */
    loopsDropped: 0,
    /** The stretch columns in view at their scales this frame (none under reduced motion), and those past the block, held still. */
    stretches: [] as readonly {
      id: string;
      x0: number;
      x1: number;
      foot: number;
      top: number;
      clip: number;
      scale: number;
    }[],
    stretchesDropped: 0,
    /** The ambient loops drawn this frame (docs/RTD_ANIMATION.md §4): each one's centre, radii and weight. */
    loops: [] as readonly {
      id: string;
      x: number;
      y: number;
      inner: number;
      outer: number;
      weight: number;
      values: Readonly<Record<WashValue, number>>;
      map: Affine;
      sheer: number;
    }[],
    /** Whether the nav dock stands over the page (§13.6). */
    dock: 'hidden' as 'hidden' | 'shown',
    /** The handoff's stage (docs/RTD_ANIMATION.md §4): its section, its spec, where the site layer starts. */
    stage: null as Stage | null,
    /**
     * The handoff (docs/RTD_ANIMATION.md §4): the site layer's progress, the
     * scrub's, the stage's lag and the site layer's scale and shadow in model
     * px; none while it is not drawn.
     */
    handoff: null as {
      progress: number;
      shown: number;
      lag: number;
      scale: number;
      pivotY: number;
      shadow: { offset: number; sigma: number; alpha: number };
    } | null,
    /** The frame plan: each frame's key and the rows and columns it shows, for a test to aim at a join. */
    plan: [] as readonly {
      key: string;
      column: number;
      row: number;
      left: number;
      right: number;
      y: number;
      height: number;
      top: number;
      bottom: number;
    }[],
  };
  // The keys held, asked for when a test needs them rather than kept each frame.
  const statsHook = Object.assign(stats, {
    heldKeys: () => [...held.keys()],
    /** Pins every ambient loop at this time into its run (null lets each run from its own start). */
    pinLoops: (ms: number | null) => {
      loopClock = ms;
    },
    /** Draws the fades as they stand, or none until turned on again (A21's screen without them, A2's keyframes alone). */
    showFades: (on: boolean) => {
      fadesOn = on;
      presenter.fades(on ? fadesDrawn : null);
    },
    /** Draws the washes and the stretches in view, or none until turned on again (A2's keyframes alone). */
    showLoops: (on: boolean) => {
      loopsOn = on;
    },
  });
  (globalThis as { __rtd?: typeof statsHook }).__rtd = statsHook;
  /** The plan the stats describe: a recompose plans afresh even where the keys and count hold, and its clips move. */
  let statsPlanned: readonly PlannedFrame[] | null = null;
  /** The entrances and the seen hosts the stats describe, rebuilt only when either changes. */
  let statsEntrances: Entrances | null = null;
  let statsSeen: Seen | null = null;
  /**
   * A keyframe's weight: in over its fade; a stale one leaving, out over the
   * same fade, so the pair stays a convex combination (1 - t), t (§7); a
   * stale one waiting for its successor, whole. Reduced motion drops the fade.
   */
  const shownWeight = (entry: HeldFrame, now: number) => {
    const until = entry.stale?.until;
    if (until !== null && until !== undefined) {
      return leaving(until, now, entry.fade, reducedMotion.matches);
    }
    return progress(entry.since, now, entry.fade, reducedMotion.matches);
  };
  const tick = (now: number) => {
    requestAnimationFrame(tick);
    if (stats.last && now - stats.last > stats.worstGapMs) {
      stats.worstGapMs = now - stats.last;
      stats.gapAt = `${Math.round(now)}ms keyframes=${held.size}`;
    }
    const dt = stats.last ? now - stats.last : 0;
    stats.last = now;
    stats.frames += 1;
    if (lost || !laid) return;
    watchRenderer(now);
    if (recomposeWanted) compose();
    for (const [key, entry] of held) {
      if (
        entry.stale?.until !== null &&
        entry.stale?.until !== undefined &&
        entry.stale.until <= now
      ) {
        presenter.release(entry.held);
        held.delete(key);
      }
    }

    // The frame clock as an intent: the scroll settles, the URL write comes
    // due, the dwell matures into a painted hover (§13.5). A moving viewport
    // wants other frames: a plan larger than the layers is held around the
    // viewport, so the frames it uncovers are ordered as it moves (the pump
    // finds nothing missing while the plan is held).
    dispatch({ kind: 'tick', now, dt }, now);
    const top = interaction.scroll.y;
    const bottom = top + grid.height;
    // The handoff: the scrub follows the site layer's progress as GSAP's does;
    // under reduced motion, and once both rest at the end, none of it is drawn.
    handoffNow = null;
    stats.handoff = null;
    if (stage) {
      const scene: HandoffScene = {
        siteTop: stage.siteTop,
        width: grid.width,
        height: grid.height,
        zoom: t.zoom,
        bare: stage.bare,
      };
      const progress = handoffProgress(scene, top);
      const track: Track =
        reducedMotion.matches || scrub === null
          ? trackAt(progress, now)
          : retarget(scrub, progress, now, {
              type: 'tween',
              duration: stage.spec.scrubMs,
              ease: SCRUB_EASE,
            });
      scrub = track;
      const shown = valueOf(track, now);
      if (!reducedMotion.matches && !(progress >= 1 && shown >= 1)) {
        const pose = handoffPose(stage.spec, scene, top, shown);
        handoffNow = { pose, scene };
        stats.handoff = {
          progress,
          shown,
          lag: pose.lag,
          scale: pose.scale,
          pivotY: pose.pivot.y,
          shadow: pose.shadow,
        };
      }
    }
    const bands = handoffNow ? bandsAt(handoffNow.pose, handoffNow.scene, top) : null;
    const onStage = (section: string) => stage !== null && section === stage.id;
    /** Whether a document frame shows: in its layer's band while the handoff runs, else under the viewport. */
    const inView = (section: string, clip: { top: number; bottom: number }) => {
      const band = bands ? (onStage(section) ? bands.stage : bands.site) : { top, bottom };
      return clip.bottom > band.top && clip.top < band.bottom;
    };
    const live = liveChoice(interaction, world());
    const target = live.choice;
    canvas.style.cursor = live.hovered ? 'pointer' : 'default';
    // Every choice the reader acts on is aimed at its sheet's pose for the
    // state it is in, on the site's snap transition (instant under reduced
    // motion, as the site's stylesheet makes it); the rest return to rest.
    const snap: Transition = reducedMotion.matches
      ? { type: 'instant' }
      : { type: 'tween', duration: TRANSITIONS.snap.ms, ease: cubicBezier(TRANSITIONS.snap.ease) };
    const priority = new Map<string, number>();
    const aims: Aim[] = [];
    const aim = (id: string, state: 'press' | 'hover' | 'focus', order: number) => {
      const choice = choiceById.get(id);
      if (choice && hiddenByFace(choice)) return;
      const sheet = sheets.get(id);
      const pose = sheet?.[state] ?? (state === 'press' ? sheet?.hover : null);
      if (!sheet || !pose || priority.has(id)) return;
      priority.set(id, order);
      aims.push({ id, pose, rest: sheet.rest, transition: snap });
    };
    if (target && !live.disabled) {
      if (live.pressed) aim(target.id, 'press', POSE_PRIORITY.pressed);
      else if (live.hovered) aim(target.id, 'hover', POSE_PRIORITY.hovered);
    }
    if (interaction.focusVisible && interaction.focus !== null) {
      aim(interaction.focus, 'focus', POSE_PRIORITY.focused);
    }
    // The entrances: held back while armed on screen, played once seen with
    // their keyframes there; under reduced motion nothing is held back. The
    // hosts are the site layer's, seen through its scale while the handoff runs.
    const { top: viewTop, bottom: viewBottom } = bands?.site ?? { top, bottom };
    if (reducedMotion.matches) {
      const unseen = entranceHosts.hosts.filter(({ id }) => !entered.seen.has(id));
      if (unseen.length > 0 || entered.held.size > 0) {
        entered = {
          seen: new Map([
            ...entered.seen,
            ...unseen.map(({ id }): [string, number] => [id, SHOWN]),
          ]),
          held: new Set(),
        };
      }
    } else {
      const played = entrances({
        hosts: entranceHosts.hosts,
        state: entered,
        view: { top: viewTop, bottom: viewBottom },
        painted: (host) => {
          const from = Math.max(viewTop, host.rect.y);
          const to = Math.min(viewBottom, host.rect.y + host.rect.height);
          return frames.every(
            ({ key, clip }) => clip.bottom <= from || clip.top >= to || held.has(key)
          );
        },
        underlaid: (host) => host.rows.every((row) => rowUnderlaid(row, now)),
        rest: (row) => rowRest(row.id),
        ease: cubicBezier(press.motion.ease),
        now,
      });
      entered = played.state;
      for (const row of played.aims) {
        if (priority.has(row.id)) continue;
        priority.set(row.id, POSE_PRIORITY.entering);
        aims.push(row);
      }
    }
    // Presence: each old face bound for its exit; at its end, what lay under
    // it stands in its place and the face is set back at once.
    const exits = presences(leavingFaces, faceRest, cubicBezier(press.motion.ease), now);
    leavingFaces = exits.leaving;
    exits.ended.forEach(promote);
    for (const face of exits.aims) {
      if (priority.has(face.id)) continue;
      priority.set(face.id, POSE_PRIORITY.leaving);
      aims.push(face);
    }
    for (const [section, { start, fade }] of arriving) {
      const shown = frames
        .filter((frame) => frame.section === section)
        .every((frame) => held.get(frame.key)?.provisional === false);
      if (now >= start + fade.ms && shown) arriving.delete(section);
    }
    for (const key of promoted) if (!held.has(key)) promoted.delete(key);
    motion = drive(motion, aims, now);

    // The dock shows over the sections that reveal it, by the site's own test
    // in the dock's px - their edges on screen, through the site layer's scale
    // while the handoff runs, as the site's bounding boxes see it; a change
    // starts its slide.
    const onSiteScreen = (y: number) =>
      handoffNow
        ? handoffNow.pose.pivot.y + (y - handoffNow.scene.siteTop) * handoffNow.pose.scale
        : y - top;
    const dockFrame = overlayFrames.find(({ section }) => overlayOf(section)?.stands === 'nav');
    const dockHeight = dockFrame ? dockFrame.clip.bottom - dockFrame.clip.top : 0;
    const revealed =
      dockFrame !== undefined &&
      dockRevealed(
        sections.flatMap(({ id, y, height }) => {
          const mode = NAV_REVEAL[id];
          return mode ? [{ mode, top: onSiteScreen(y), bottom: onSiteScreen(y + height) }] : [];
        }),
        dockHeight,
        NAV_REVEAL_SLACK_PX * t.zoom
      );
    if (revealed !== dockShown) {
      dockShown = revealed;
      dockSince = now;
    }
    const slid = dockSlid(now);
    const parked = -dockHeight * DOCK.hiddenShare;
    const dockOffset = dockShown ? parked * (1 - slid) : parked * slid;
    const shown: Shown[] = [];
    // The painted state's variants crossfade in over their rest frames from
    // when each lands - a model round trip after the state is painted - the
    // pair a convex combination; another choice's variants are not shown.
    const variantWeight = (since: number) =>
      progress(
        Math.max(interaction.paintedAt, since),
        now,
        TRANSITIONS.variant,
        reducedMotion.matches
      );
    const underVariant = new Map<string, number>();
    for (const entry of held.values()) {
      const named = variantNamed(entry.frame.key);
      if (named && samePainted(named, interaction.painted))
        underVariant.set(named.rest, entry.since);
    }
    let variants = 0;
    const pinnedKeys = pinned();
    for (const [heldKey, entry] of held) {
      const { clip, rect, space, key } = entry.frame;
      // A before frame shows under what moves over it while its rest frame
      // wants it or a face leaving pins it, then leaves; one put in a face's
      // place shows as its section's stale painting.
      if (derivedOf(key)?.kind === 'before' && !promoted.has(heldKey)) {
        if (!pinnedKeys.has(heldKey) && !beforeWanted(key, now)) {
          presenter.release(entry.held);
          held.delete(heldKey);
          continue;
        }
        if (!inView(entry.frame.section, clip)) continue;
        const weight = shownWeight(entry, now);
        shown.push({ held: entry.held, rect, clip, weight, before: true, stack: DOCUMENT_STACK });
        continue;
      }
      const named = variantNamed(key);
      if (named) variants += 1;
      if (named && !samePainted(named, interaction.painted)) continue;
      const variantSince = underVariant.get(key);
      const weight = named
        ? variantWeight(entry.since)
        : variantSince !== undefined
          ? 1 - variantWeight(variantSince)
          : shownWeight(entry, now);
      const variant = named !== null;
      if (space === 'viewport') {
        const stack = stackOf(entry.frame.section);
        if (overlayOf(entry.frame.section)?.stands === 'nav') {
          // Parked, the dock is not drawn; sliding, its frame moves with it.
          if (!dockShown && slid >= 1) continue;
          shown.push({
            held: entry.held,
            rect: { ...rect, y: rect.y + dockOffset },
            clip: { top: clip.top + dockOffset, bottom: clip.bottom + dockOffset },
            weight,
            covers: true,
            variant,
            stack,
          });
          continue;
        }
        shown.push({ held: entry.held, rect, clip, weight, covers: true, variant, stack });
        continue;
      }
      if (!inView(entry.frame.section, clip)) continue;
      shown.push({
        held: entry.held,
        rect,
        clip,
        weight,
        variant,
        stage: bands !== null && onStage(entry.frame.section),
        stack: DOCUMENT_STACK,
      });
    }

    // The poses that show, ranked for the presenter's budget: each choice's
    // body moved and its box reprinted, in its space - the dock's with the
    // dock's slide - from the palette each layer was painted in to the pose's.
    const centre = top + grid.height / 2;
    // A rank's span: past any distance on the page, so priority orders first.
    const span = (laid.rect.height || grid.height) + grid.height;
    // Within a class, nearer the centre first; an entrance's rows smaller first,
    // since the shader takes the first pose over a point and a row may lie
    // over a larger one (a chapter's copy over its evidence layer).
    const rank = (id: string) => {
      const order = priority.get(id) ?? POSE_PRIORITY.returning;
      const row = rowById.get(id);
      if (row && order === POSE_PRIORITY.entering) {
        return order * span + (row.body.width * row.body.height) / grid.width;
      }
      const body = choiceById.get(id)?.body ?? row?.body ?? leavingFaces.get(id)?.box.body;
      const distance = body ? Math.abs(body.y + body.height / 2 - centre) : Infinity;
      return order * span + distance;
    };
    const posed = posesAt(motion, now, rank);
    const underlaid: string[] = [];
    const poses = posed.flatMap(({ id, pose }): ShownPose[] => {
      // A move lands on whole texels, so a moved label is not resampled soft.
      const move = {
        x: Math.round(pose.x),
        y: Math.round(pose.y),
        scale: pose.scale,
        rotate: pose.rotate,
      };
      const face = leavingFaces.get(id);
      if (face) {
        const rest = faceRest(face.box);
        const map = paletteMap(paletteOf(rest), paletteOf(pose));
        return [
          {
            space: 'document',
            clip: true,
            paper: rest.back,
            opacity: pose.opacity,
            underlay: (pins.get(id) ?? []).every((key) => held.has(key)),
            body: face.box.body,
            box: face.box.body,
            move,
            rest: map,
            variant: map,
          },
        ];
      }
      const row = rowById.get(id);
      if (row) {
        const rest = rowRest(id);
        const map = paletteMap(paletteOf(rest), paletteOf(pose));
        const underlay = rowUnderlaid(row, now);
        if (underlay) underlaid.push(id);
        return [
          {
            space: 'document',
            clip: true,
            paper: rest.back,
            opacity: pose.opacity,
            underlay,
            body: row.body,
            box: row.body,
            move,
            rest: map,
            variant: map,
          },
        ];
      }
      const choice = choiceById.get(id);
      const sheet = sheets.get(id);
      if (!choice || !sheet) return [];
      const docked = overlayOf(choice.overlay ?? '')?.stands === 'nav' ? dockOffset : 0;
      const shift = (r: Rect): Rect => ({ ...r, y: r.y + docked });
      const knockout = pressRgb(choice.painting.knockout);
      const to = paletteOf(pose);
      const painted = interaction.painted?.id === id ? interaction.painted.state : null;
      const variantPose: Pose = (painted ? sheet[painted] : null) ?? sheet.rest;
      return [
        {
          space: choice.space,
          clip: false,
          paper: knockout,
          opacity: pose.opacity,
          underlay: false,
          body: shift(choice.body),
          box: shift(choice.rect),
          move,
          rest: paletteMap(paletteOf(sheet.rest), to),
          variant: paletteMap(paletteOf(variantPose), to),
        },
      ];
    });
    stats.poses = posed.map(({ id, pose }) => ({
      id,
      x: pose.x,
      y: pose.y,
      scale: pose.scale,
      opacity: pose.opacity,
      back: pose.back,
      fore: pose.fore,
    }));
    if (statsEntrances !== entranceHosts) {
      statsEntrances = entranceHosts;
      stats.entrances.hosts = entranceHosts.hosts.map(
        ({ id, rect, threshold, ms, rise, rows }) => ({
          id,
          top: rect.y,
          bottom: rect.y + rect.height,
          threshold,
          ms,
          rise,
          rows: rows.map((row) => ({
            id: row.id,
            left: row.body.x,
            right: row.body.x + row.body.width,
            top: row.body.y,
            bottom: row.body.y + row.body.height,
            delayMs: row.delayMs,
            fades: row.fades,
          })),
        })
      );
    }
    stats.entrances.befores = [...held.keys()].filter(
      (key) => derivedOf(key)?.kind === 'before' && !promoted.has(key)
    ).length;
    stats.presence = {
      faces: faces.boxes.map((box) => ({
        id: box.id,
        section: box.section,
        face: box.face,
        left: box.body.x,
        right: box.body.x + box.body.width,
        top: box.body.y,
        bottom: box.body.y + box.body.height,
        exitY: box.exit.y,
        underlaid: faceUnderlaid(box, now),
      })),
      leaving: [...leavingFaces.values()].map(({ box, since }) => ({
        id: box.id,
        face: box.face,
        since,
        end: exitEnd({ box, since }),
        underlaid: (pins.get(box.id) ?? []).every((key) => held.has(key)),
      })),
      pinned: [...pinnedKeys],
      promoted: [...promoted],
      arriving: [...arriving.keys()],
      ended: stats.presence.ended + exits.ended.length,
    };
    stats.entrances.underlaid = underlaid;
    if (statsSeen !== entered.seen) {
      stats.entrances.seen = Object.fromEntries(entered.seen);
      statsSeen = entered.seen;
    }

    stats.hover = interaction.painted?.id ?? null;
    stats.painted = interaction.painted;
    stats.focus = interaction.focus;
    stats.focusVisible = interaction.focusVisible;
    stats.variants = variants;
    stats.dock = dockShown ? 'shown' : 'hidden';
    // The page's keyframes: a before frame is what lies under a row, not a frame of the plan.
    stats.keyframes = held.size - stats.entrances.befores;
    stats.scrollY = interaction.scroll.y;
    stats.sections = sections.length;
    stats.planned = frames.length;
    stats.reading = data.reading.size;
    stats.clock = data.desks.now;
    stats.look = look;
    stats.overlays = overlayFrames.length;
    stats.phase = phase;
    if (statsPlanned !== frames) {
      statsPlanned = frames;
      stats.plan = frames.map(({ key, column, row, rect, clip }) => ({
        key,
        column,
        row,
        left: rect.x,
        right: rect.x + rect.width,
        y: rect.y,
        height: rect.height,
        top: clip.top,
        bottom: clip.bottom,
      }));
    }
    stats.scale = 1 / grid.scale;
    stats.choices = choices;
    stats.documentHeight = laid.rect.height;
    stats.gridHeight = grid.height;
    // The ambient loops in view, each at its clock's values; under reduced
    // motion those that hold, held.
    const inks = (ground: LoopBox['ground']) => ({
      back: pressRgb(ground.back),
      fore: pressRgb(ground.fore),
      accent: pressRgb(ground.accent),
    });
    // An animated fade's factor: its loop's alpha at its clock; under reduced motion its base.
    const pulseOf = (pulses: readonly Pulse[]) =>
      pulses.reduce(
        (factor, { id, loop }) =>
          factor *
          (reducedMotion.matches
            ? loop.base.alpha
            : loopAt(loop, loopClock ?? now - (bornAt.get(id) ?? now)).alpha),
        1
      );
    const fadePulse = fadePulses.map(pulseOf);
    stats.fadePulse = fadePulse;
    // Each labelled glyph's groups on its own clock: the shimmer from each group's delay on.
    const labelPhase = fadeLabels.map((id) =>
      labelPhases(loopClock ?? now - (bornAt.get(id) ?? now), reducedMotion.matches)
    );
    stats.labelPhase = labelPhase;
    const drawn = loopBoxes.flatMap(
      (box): { id: string; values: Readonly<Record<WashValue, number>>; loop: ShownLoop }[] => {
        const { wash } = box;
        const values = reducedMotion.matches
          ? wash.held
          : loopAt(box.loop, loopClock ?? now - (bornAt.get(box.id) ?? now));
        if (!values) return [];
        const weight = values.alpha * box.opacity * pulseOf(box.pulses);
        const radius = wash.radius * values.scale;
        // A shadow spreads out from the element's edge and never under it; a ring straddles its radius.
        const half = (wash.width * values.scale) / 2;
        const [inner, outer] =
          wash.shape === 'shadow'
            ? [radius, radius + values.spread]
            : [radius - half, radius + half];
        if (weight <= 0 || outer <= Math.max(inner, 0)) return [];
        const docked = box.space === 'viewport' && overlayOf(box.section)?.stands === 'nav';
        if (docked && !dockShown && slid >= 1) return [];
        const centre = { x: box.centre.x, y: box.centre.y + (docked ? dockOffset : 0) };
        if (
          box.space === 'document' &&
          !inView(box.section, { top: centre.y - outer, bottom: centre.y + outer })
        )
          return [];
        const ground = inks(box.ground);
        return [
          {
            id: box.id,
            values,
            loop: {
              space: box.space,
              layer:
                box.space === 'viewport' || !bands
                  ? 'any'
                  : onStage(box.section)
                    ? 'stage'
                    : 'site',
              centre,
              inner,
              outer,
              weight,
              map: paletteMap(ground, { ...ground, back: pressRgb(wash.tint) }),
              sheer: box.sheer,
            },
          },
        ];
      }
    );
    // The block holds so many; past it a loop is counted, never dropped unseen.
    const kept = drawn.slice(0, RUNTIME.present.loops);
    stats.loopsDropped = drawn.length - kept.length;
    const loops = kept.map(({ loop }) => loop);
    stats.loops = kept.map(({ id, values, loop }) => ({
      id,
      x: loop.centre.x,
      y: loop.centre.y,
      inner: loop.inner,
      outer: loop.outer,
      weight: loop.weight,
      values,
      map: loop.map,
      sheer: loop.sheer,
    }));
    // The stretch columns in view, each at its breath's scale on its clock;
    // under reduced motion none. A column at rest reads as it stands.
    const seen = (clip: { top: number; bottom: number }) =>
      bands
        ? [bands.stage, bands.site].some((band) => clip.bottom > band.top && clip.top < band.bottom)
        : clip.bottom > top && clip.top < bottom;
    const breathing = reducedMotion.matches
      ? []
      : stretchColumns.flatMap((column) => {
          if (!seen(columnReach(column))) return [];
          const elapsed = loopClock ?? now - (bornAt.get(column.id) ?? now);
          return [{ column, scale: stretchScale(column.delayMs, elapsed, false) }];
        });
    const stretching = breathing.filter(({ scale }) => !atRest(scale));
    const stretches = stretching.slice(0, RUNTIME.present.stretches);
    stats.stretchesDropped = stretching.length - stretches.length;
    stats.stretches = breathing.map(({ column: { id, x0, x1, foot, top: band, clip }, scale }) => ({
      id,
      x0,
      x1,
      foot,
      top: band,
      clip,
      scale,
    }));
    const drawStarted = performance.now();
    const scroll = { x: 0, y: interaction.scroll.y };
    const print = livePrint(now);
    presenter.draw({
      print,
      loops: loopsOn ? loops : [],
      stretches: loopsOn
        ? stretches.map(({ column, scale }) => ({
            x0: column.x0,
            x1: column.x1,
            foot: column.foot,
            top: column.top,
            clip: column.clip,
            paper: pressRgb(column.ground.back),
            scale,
          }))
        : [],
      fadePulse,
      labelPhase,
      scroll,
      viewport: { width: grid.width, height: grid.height },
      frames: shown,
      poses,
      handoff:
        handoffNow && stage
          ? {
              pose: handoffNow.pose,
              shade: pressRgb(stage.spec.shade),
              siteTop: stage.siteTop,
              bare: stage.bare,
            }
          : null,
    });
    stats.drawMs = Math.max(stats.drawMs, performance.now() - drawStarted);
    // The live texture asks only with every wanted keyframe held; hidden, not
    // at all; under reduced motion only when the viewport has moved off it.
    stream.pump(
      !print || !wantedHeld || document.visibilityState !== 'visible'
        ? 'off'
        : reducedMotion.matches
          ? 'still'
          : 'live',
      toneScreen(),
      lookPrint(look).tone ?? '',
      { x: scroll.x, y: scroll.y, width: grid.width, height: grid.height },
      now
    );
    stats.textures = stream.landed();
  };
  requestAnimationFrame(tick);
}
