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
import { BREAKPOINTS, metaOf, theme, type Locale, type Theme } from '../components';
import { find, layout, walk, type Laid, type Rect } from '../layout';
import { CONTROL_ID, styleControl } from '../pages/control';
import { DOCK, DOCK_ID, navDock } from '../pages/dock';
import { dockRevealed, NAV_REVEAL, NAV_REVEAL_SLACK_PX } from '@sync/civic/press/nav-reveal';
import { cubicBezier } from './ease';
import type { MandateDecision } from '@sync/civic/living-consensus/mandate';
import { DESK_LOADING, NO_DESKS, type Desks, type LocateFailure } from '../pages/desks';
import { NO_FIELD, type FieldReadings } from '../pages/intro';
import { readPictures } from './pictures';
import { homePage, plateWidthPx, routePlates } from '../pages/home';
import { cached, type Measurer } from '../text';
import {
  fontFaces,
  MODEL,
  press,
  printPalette,
  rendererStyle,
  type FontFile,
  type Look,
  type Surface,
  MOTION,
} from '../tokens';
import {
  digest,
  framesUnder,
  gridOf,
  planFrames,
  planOverlay,
  underViewport,
  variantNamed,
  variantOf,
  wanted,
  type Grid,
  type GridLimits,
  type PlannedFrame,
  type SectionSpan,
} from './frames';
import { readDesk, readField } from './data';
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
import { choiceAt, choicesOf, nextChoice, type Choice } from './hit';
import { RUNTIME } from './limits';
import { browserMeasurer } from './measure';
import { startPainter, type PainterOverlay } from './painter';
import { createPresenter, type Held, type Shown } from './present';
import { AT_REST, jumpTo, scrollBy, scrollMax, scrollTo, settle, type Scroll } from './scroll';

/** The alphabet whose glyph bounds define the ink height, per script. */
/** The advance that is a CSS `ch`. */
const CH_SAMPLE = '0';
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

/**
 * Everything a tree's paint depends on, as a digest: each box's rect relative
 * to the tree, its words with their run keys, and its role.
 */
function digestOf(root: Laid): string {
  const drawn: unknown[] = [];
  for (const box of walk(root)) {
    const meta = metaOf(box.element);
    const { rect } = box;
    drawn.push([
      Math.round(rect.x - root.rect.x),
      Math.round(rect.y - root.rect.y),
      Math.round(rect.width),
      Math.round(rect.height),
      meta?.role ?? '',
      box.lines?.map((line) => line.runs.map((run) => `${run.key}:${run.text}`).join('')) ?? '',
      meta?.role === 'choice' && meta.hover ? meta.hover : '',
    ]);
  }
  return digest(JSON.stringify(drawn));
}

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

const easeAmount = (current: number, target: number, dtMs: number, timeMs: number) =>
  current + (target - current) * (1 - Math.exp(-dtMs / timeMs));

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

  // The page, laid out for the grid.
  let grid: Grid = gridOf({ width: 1, height: 1 }, t.zoom, GRID_LIMITS);
  let viewport = { width: 0, height: 0 };
  let laid: Laid | null = null;
  let sections: SectionSpan[] = [];
  let frames: PlannedFrame[] = [];
  let choices: Choice[] = [];
  let generation = 0;
  let desks: Desks = NO_DESKS;
  // The opening's field and mandate: the site's public ledger, read once (§13.7).
  let field: FieldReadings = NO_FIELD;
  const mandate: readonly MandateDecision[] = [];
  let recomposeWanted = false;

  // The look (§13.2) and the style control, the first overlay root (§13.6):
  // the catalogue names the looks; until it lands the control is not shown.
  let look: Look = readLook(new URL(window.location.href));
  // The version of the votes section (§13.12): in the URL, read once; the homepage's own when absent.
  const version = readVersion(new URL(window.location.href));
  let catalogue: readonly StyleLabel[] = [];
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
    /** How long it crossfades in - and its predecessor out. */
    readonly fadeMs: number;
    stale: { until: number | null } | null;
  }
  /** By frame key; a predecessor leaving under its successor by its key at its phase. */
  const held = new Map<string, HeldFrame>();
  const orders = new Map<string, { frame: PlannedFrame; generation: number; phase: number }>();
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
  // The hover, painted (§13.5): the choice pointed at or focused, since when;
  // past the dwell its hover is painted - the frames it crosses under a
  // sibling key - and shown crossfaded over the rest frames from `paintedAt`.
  let dwell: { readonly id: string; readonly since: number } | null = null;
  let painted: string | null = null;
  let paintedAt = 0;
  // The nav dock (§13.6): shown over the sections that reveal it, slid in
  // and out over the site's reveal transition from `dockSince`.
  let dockShown = false;
  let dockSince = 0;
  const easeReveal = cubicBezier(MOTION.easeReveal);
  /** How far the dock has slid to where it is going, 0 to 1. */
  const dockSlid = (now: number) =>
    reducedMotion.matches ? 1 : easeReveal(Math.min(1, (now - dockSince) / MOTION.dockRevealMs));
  /** An overlay root's choices are there only while it shows: the dock's, when it stands. */
  const overlayShown = (overlay: string | undefined) => overlay !== DOCK_ID || dockShown;

  // Where the reader is, what they point at.
  let scroll: Scroll = AT_REST;
  let scrollDirection: 1 | -1 = 1;
  let scrolledAt = 0;
  let urlWritten = true;
  let pointer: { x: number; y: number } | null = null;
  let focus: string | null = null;
  let pressing: { id: number; choice: Choice | null; y: number; scrolled: boolean } | null = null;
  const lift = { box: null as Rect | null, amount: 0, target: 0 };

  const toModel = (css: number) => css * grid.scale;
  const max = () => scrollMax(laid?.rect.height ?? 0, grid.height);
  const deadlineMs = (planned: PlannedFrame) =>
    MODEL.msPerPixel * planned.paint.width * planned.paint.height * RUNTIME.model.deadlineHeadroom +
    RUNTIME.model.transferMs;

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
    const place = laid ? placeOf(sections, scroll.target, t.floor) : null;
    const page = homePage(
      t,
      { width: grid.width, height: grid.height },
      { locale, desks, field, mandate, version }
    );
    laid = layout(page.root, { width: grid.width, direction: t.direction }, yoga, measurer);
    sections = sectionsOf(laid, page.surfaces, inkRatio);
    frames = planFrames(sections, grid, salt(), GRID_LIMITS);
    stats.hardJoins = frames.filter(({ hard }) => hard).length;
    choices = choicesOf(laid, toModel(RUNTIME.input.hitMinCss));
    // The overlay roots, each laid out at the viewport's size: the nav dock, then the control.
    overlays = [];
    overlayFrames = [];
    {
      const root = layout(
        navDock(t, { width: grid.width, height: grid.height }, { locale }),
        { width: grid.width, direction: t.direction },
        yoga,
        measurer
      );
      const dock = find(root, DOCK_ID);
      if (dock) {
        overlays.push({ id: DOCK_ID, laid: root });
        overlayFrames.push(
          planOverlay({ id: DOCK_ID, rect: dock.rect, digest: digestOf(dock) }, salt(), GRID_LIMITS)
        );
        choices.push(...choicesOf(root, toModel(RUNTIME.input.hitMinCss), 'viewport', DOCK_ID));
      }
    }
    if (catalogue.length > 0) {
      controlOpen ??= viewport.width >= BREAKPOINTS.md;
      const root = layout(
        styleControl(
          t,
          { width: grid.width, height: grid.height },
          { locale, look, open: controlOpen, styles: catalogue }
        ),
        { width: grid.width, direction: t.direction },
        yoga,
        measurer
      );
      const control = find(root, CONTROL_ID);
      if (control) {
        overlays.push({ id: CONTROL_ID, laid: root });
        overlayFrames.push(
          planOverlay(
            { id: CONTROL_ID, rect: control.rect, digest: digestOf(control) },
            salt(),
            GRID_LIMITS
          )
        );
        choices.push(...choicesOf(root, toModel(RUNTIME.input.hitMinCss), 'viewport', CONTROL_ID));
      }
    }
    painter.page(laid, overlays, generation);
    const live = new Map([...overlayFrames, ...frames].map((planned) => [planned.key, planned]));
    for (const [key, entry] of held) {
      const planned = live.get(key);
      if (planned) {
        entry.frame = planned;
        entry.stale = null;
        continue;
      }
      // A hover variant follows its rest frame; without one it is gone.
      const named = variantNamed(entry.frame.key);
      if (named) {
        const base = live.get(named.rest);
        if (base) {
          entry.frame = variantOf(base, named.id);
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
      if (!was || !now || entry.stale) {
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
    if (place) {
      const y = scrollOf(sections, place, t.floor);
      if (y !== null) scroll = jumpTo(y, max());
    }
    scroll = scrollTo(scroll, scroll.target, max());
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
      orders.delete(key);
    },
    onFrame: (key, _painted, bitmap) => {
      everPainted = true;
      const order = orders.get(key);
      orders.delete(key);
      // A keyframe is accepted while its key is in the plan: the key names the
      // sketch, so a frame painted a recompose ago is still the frame wanted;
      // a hover variant while its rest key is (§13.5). Under a held frame it
      // is the successor only at a newer phase (§13.4).
      const named = variantNamed(key);
      const base = [...overlayFrames, ...frames].find(
        (candidate) => candidate.key === (named?.rest ?? key)
      );
      const planned = base && named ? variantOf(base, named.id) : base;
      const current = held.get(key);
      const at = order?.phase ?? phase;
      if (!planned || lost || (current && current.phase >= at)) {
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
        // predecessor leaving under it; a first keyframe over the crossfade.
        const fadeMs = current
          ? successorFadeMs(current.since, now, RUNTIME.present.crossfadeMs)
          : RUNTIME.present.crossfadeMs;
        if (current) {
          held.delete(key);
          held.set(leavingKey(key, current.phase), { ...current, stale: { until: now + fadeMs } });
          stats.drifted += 1;
        }
        held.set(key, { held: slot, frame: planned, since: now, phase: at, fadeMs, stale: null });
        // Stale keyframes under the new one leave once it has crossfaded in.
        for (const entry of held.values()) {
          if (entry.stale?.until === null && overlapping(entry.frame, planned)) {
            entry.stale.until = now + fadeMs;
          }
        }
      }
      pump();
    },
  });

  const overlapping = (a: PlannedFrame, b: PlannedFrame) =>
    a.space === b.space && a.clip.top < b.clip.bottom && a.clip.bottom > b.clip.top;

  /** The painted hover's frames: those the choice crosses, under the variant key (§13.5). */
  const hoverFrames = (): PlannedFrame[] => {
    if (painted === null) return [];
    const choice = choices.find(({ id }) => id === painted);
    if (!choice?.hover) return [];
    const id = painted;
    return framesUnder(
      choice.space === 'viewport' ? overlayFrames : frames,
      choice.rect,
      choice.space
    ).map((frame) => variantOf(frame, id));
  };

  /**
   * The frames worth holding now, in the order they are asked for: the
   * overlays and the frames under the viewport, nearest the centre first;
   * the painted hover's variants; then ahead of the scroll and behind - as
   * many as the presenter holds, so a frame that would not be held is never
   * ordered.
   */
  const wantedNow = (): PlannedFrame[] => {
    const tiers = [
      ...overlayFrames.filter(({ section }) => overlayShown(section)),
      ...underViewport(frames, scroll.y, grid.height),
      ...hoverFrames(),
      ...overlayFrames.filter(({ section }) => !overlayShown(section)),
      ...wanted(frames, scroll.y, grid.height, scrollDirection),
    ];
    const seen = new Set<string>();
    const list: PlannedFrame[] = [];
    // A layer stays free for a keyframe landing over a held one (a successor, a variant).
    const room = Math.max(1, presenter.capacity() - RUNTIME.present.spareLayers);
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
    const leaving = [...held.entries()]
      .filter(([, entry]) => entry.stale !== null)
      .sort(([, a], [, b]) => (a.stale?.until ?? Infinity) - (b.stale?.until ?? Infinity))[0];
    if (leaving) {
      presenter.release(leaving[1].held);
      held.delete(leaving[0]);
      return;
    }
    const keep = new Set(wantedNow().map(({ key }) => key));
    keep.add(incoming.key);
    const centre = scroll.y + grid.height / 2;
    const distance = (f: PlannedFrame) => Math.abs((f.clip.top + f.clip.bottom) / 2 - centre);
    const spare = [...held.entries()]
      .filter(([key]) => !keep.has(key))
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
    if (first && now - firstOrderAt > deadlineMs(first) * RUNTIME.model.lostAfter) {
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
    const visible = [...overlayFrames, ...underViewport(frames, scroll.y, grid.height)].filter(
      (frame) => !orders.has(frame.key)
    );
    return driftNext(visible, (key) => held.get(key)?.phase, phase, RUNTIME.drift.phaseStep);
  };

  function pump() {
    if (lost || !laid || !painter.idle()) return;
    const missing = wantedNow().find(
      (candidate) => !held.has(candidate.key) && !orders.has(candidate.key)
    );
    const drift = missing ? null : driftNow();
    const next = missing ?? drift?.frame;
    if (!next) return;
    if (drift) phase = drift.phase;
    firstOrderAt ??= performance.now();
    orders.set(next.key, { frame: next, generation, phase });
    painter.order({
      frame: next,
      style: rendererStyle(next.surface, look),
      palette: printPalette(next.surface),
      // One phase for the whole page: frames of one material share the noise field.
      phase,
      state: { hover: variantNamed(next.key)?.id ?? null },
      deadlineMs: deadlineMs(next),
      generation,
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
      ? placeOf(sections, scroll.y, t.floor)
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
    scroll = jumpTo(y ?? 0, max());
  }

  // WebGL context loss: every keyframe is gone; ask for the frames again.
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    lost = true;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    presenter = createPresenter(canvas);
    presenter.resize(canvas.width, canvas.height);
    presenter.allocate(
      Math.min(MODEL.maxSide, grid.width),
      grid.frameHeight,
      RUNTIME.present.budgetBytes
    );
    held.clear();
    orders.clear();
    lost = false;
    pump();
  });

  // Where the reader is, in the URL.
  const writeUrl = (record: 'push' | 'replace') => {
    const url = writePlace(
      new URL(window.location.href),
      placeOf(sections, scroll.target, t.floor)
    );
    if (url.href === window.location.href) return;
    if (record === 'push') window.history.pushState(null, '', url);
    else window.history.replaceState(window.history.state, '', url);
  };
  window.addEventListener('popstate', () => {
    const y = scrollOf(sections, readPlace(new URL(window.location.href)), t.floor);
    if (y !== null) scroll = scrollTo(scroll, y, max());
  });

  // What a choice does.
  const documentPoint = (css: { x: number; y: number }) => ({
    x: toModel(css.x),
    y: toModel(css.y) + scroll.y,
  });
  const choiceUnder = (css: { x: number; y: number } | null) => {
    if (!css) return null;
    // An overlay root's choices first, where the pointer is on screen.
    const over = choiceAt(
      choices.filter(({ space, overlay }) => space === 'viewport' && overlayShown(overlay)),
      toModel(css.x),
      toModel(css.y)
    );
    if (over) return over;
    const point = documentPoint(css);
    return choiceAt(
      choices.filter(({ space }) => space === 'document'),
      point.x,
      point.y
    );
  };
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
        scroll = scrollTo(scroll, section.y, max());
        writeUrl('push');
      }
      return;
    }
    if (target.act === 'town') chooseTown(target.town);
    else if (target.act === 'question') {
      desks = { ...desks, showing: { ...desks.showing, [target.desk]: target.vote } };
      recompose();
    } else if (target.act === 'locale') window.location.assign(localePath(target.locale));
    else if (target.act === 'locate') locate();
    else if (target.act === 'change') settleLocality({ ...desks.locality, asking: true });
    else if (target.act === 'map') {
      desks = { ...desks, map: { chosen: target.town } };
      recompose();
    } else if (target.act === 'look') chooseLook(target.look);
    else if (target.act === 'fold') {
      controlOpen = !(controlOpen ?? true);
      recompose();
    } else settleLocality({ ...desks.locality, detected: null, failed: null });
  };

  // The look: in the URL, never stored; every frame re-keys and the page
  // repaints viewport first, each frame crossfading from the old look (§13.2).
  const chooseLook = (next: Look) => {
    if (next === look) return;
    look = next;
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
        if (response.ok) catalogue = styleLabelsOf(await response.json());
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

  // The desks' data: the town's reads, cancelled together when the town changes; the Knesset's once.
  let townReads: AbortController | null = null;
  let reading = 0;
  const settleLocality = (locality: Desks['locality']) => {
    desks = { ...desks, locality };
    recompose();
  };
  const readTownDesk = (town: string) => {
    townReads?.abort();
    const reads = new AbortController();
    townReads = reads;
    desks = { ...desks, local: DESK_LOADING, showing: { ...desks.showing, local: null } };
    reading += 1;
    void readDesk(town, reads.signal).then((state) => {
      reading -= 1;
      if (reads.signal.aborted) return;
      desks = { ...desks, local: state, now: Date.now() };
      recompose();
    });
  };
  /** The reader's standing choice: kept on the device, in the URL, and read at once. */
  const chooseTown = (town: string) => {
    setStoredMunicipality(town);
    window.history.replaceState(
      window.history.state,
      '',
      writeTown(new URL(window.location.href), town)
    );
    settleLocality({ town, detected: null, failed: null, locating: false, asking: false });
    readTownDesk(town);
  };
  /** Asks the device where it is; a match waits for the reader to confirm it. The position never leaves the device. */
  const locate = () => {
    const unmatched = (failed: LocateFailure) => {
      settleLocality({ ...desks.locality, detected: null, failed, locating: false });
    };
    if (!('geolocation' in navigator)) {
      unmatched('unsupported');
      return;
    }
    settleLocality({ ...desks.locality, failed: null, locating: true });
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const match = municipalityFromCoords(coords.latitude, coords.longitude);
        if (match)
          settleLocality({
            ...desks.locality,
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
  const scrolled = () => {
    scrolledAt = performance.now();
    urlWritten = false;
  };

  // Input: wheel, keys, pointer and touch.
  window.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const css = event.deltaMode === 0 ? event.deltaY : event.deltaY * RUNTIME.input.wheelLineCss;
      scroll = scrollBy(scroll, toModel(css), max());
      scrollDirection = css >= 0 ? 1 : -1;
      scrolled();
    },
    { passive: false }
  );
  window.addEventListener('keydown', (event) => {
    const page = grid.height * RUNTIME.input.pageShare;
    const arrow = toModel(RUNTIME.input.arrowCss);
    const by = (delta: number) => {
      scroll = scrollBy(scroll, delta, max());
      scrollDirection = delta >= 0 ? 1 : -1;
      scrolled();
    };
    switch (event.key) {
      case 'ArrowDown':
        by(arrow);
        break;
      case 'ArrowUp':
        by(-arrow);
        break;
      case 'PageDown':
      case ' ':
        if (event.key === ' ' && focus !== null) {
          const choice = choices.find(({ id }) => id === focus);
          if (choice) activate(choice);
        } else by(event.shiftKey ? -page : page);
        break;
      case 'PageUp':
        by(-page);
        break;
      case 'Home':
        scroll = scrollTo(scroll, 0, max());
        scrolled();
        break;
      case 'End':
        scroll = scrollTo(scroll, max(), max());
        scrolled();
        break;
      case 'Tab': {
        const next = nextChoice(
          choices.filter(({ overlay }) => overlayShown(overlay)),
          focus,
          event.shiftKey ? -1 : 1
        );
        focus = next?.id ?? null;
        if (
          next?.space === 'document' &&
          (next.rect.y < scroll.target ||
            next.rect.y + next.rect.height > scroll.target + grid.height)
        ) {
          scroll = scrollTo(scroll, next.rect.y - grid.height / 2 + next.rect.height / 2, max());
          scrolled();
        }
        break;
      }
      case 'Enter': {
        const choice = choices.find(({ id }) => id === focus);
        if (choice) activate(choice);
        break;
      }
      case 'Escape':
        focus = null;
        break;
      default:
        return;
    }
    event.preventDefault();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!event.isPrimary) return;
    pointer = { x: event.offsetX, y: event.offsetY };
    if (pressing?.id === event.pointerId && event.pointerType !== 'mouse') {
      const travel = pressing.y - event.offsetY;
      if (pressing.scrolled || Math.abs(travel) > RUNTIME.input.dragShare * viewport.height) {
        pressing = { ...pressing, scrolled: true, y: event.offsetY };
        scroll = jumpTo(scroll.target + toModel(travel), max());
        scrollDirection = travel >= 0 ? 1 : -1;
        scrolled();
      }
    }
  });
  canvas.addEventListener('pointerleave', () => {
    pointer = null;
  });
  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    pointer = { x: event.offsetX, y: event.offsetY };
    pressing = {
      id: event.pointerId,
      choice: choiceUnder(pointer),
      y: event.offsetY,
      scrolled: false,
    };
  });
  canvas.addEventListener('pointercancel', (event) => {
    if (pressing?.id === event.pointerId) pressing = null;
  });
  canvas.addEventListener('pointerup', (event) => {
    const began = pressing;
    if (began?.id !== event.pointerId) return;
    pressing = null;
    if (began.scrolled) return;
    const choice = choiceUnder({ x: event.offsetX, y: event.offsetY });
    if (choice && began.choice?.id === choice.id) {
      focus = choice.id;
      activate(choice);
    }
  });

  // Whose day this is: the URL's town, else the stored choice, else the ask.
  {
    const stored = getStoredMunicipality();
    const town =
      readTown(new URL(window.location.href), isTown) ?? (isTown(stored) ? stored : null);
    desks = { ...desks, locality: { ...desks.locality, town }, now: Date.now() };
    if (town !== null) readTownDesk(town);
    reading += 1;
    void readDesk(KNESSET_SCOPE, new AbortController().signal).then((state) => {
      reading -= 1;
      desks = { ...desks, national: state, now: Date.now() };
      recompose();
    });
    void readField(KNESSET_SCOPE, new AbortController().signal).then((next) => {
      field = next;
      recompose();
    });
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
    /** The look the page is in, and the overlay roots planned (§13.2, §13.6). */
    look: 'plain' as Look,
    overlays: 0,
    /** The page's noise phase, turns, and the successors drift has landed (§13.4). */
    phase: 0,
    drifted: 0,
    /** The choice whose hover is painted, and the hover variants held (§13.5). */
    hover: null as string | null,
    variants: 0,
    /** Whether the nav dock stands over the page (§13.6). */
    dock: 'hidden' as 'hidden' | 'shown',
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
  (globalThis as { __rtd?: typeof stats }).__rtd = stats;
  /** The plan the stats describe: a recompose plans afresh even where the keys and count hold, and its clips move. */
  let statsPlanned: readonly PlannedFrame[] | null = null;
  /**
   * A keyframe's weight: in over its fade; a stale one leaving, out over the
   * same fade, so the pair stays a convex combination (1 - t), t (§7); a
   * stale one waiting for its successor, whole. Reduced motion drops the fade.
   */
  const shownWeight = (entry: HeldFrame, now: number) => {
    const until = entry.stale?.until;
    if (until !== null && until !== undefined) {
      return reducedMotion.matches ? 0 : Math.max(0, Math.min(1, (until - now) / entry.fadeMs));
    }
    return reducedMotion.matches ? 1 : Math.min(1, (now - entry.since) / entry.fadeMs);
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

    const wasY = scroll.y;
    scroll = settle(scroll, dt, RUNTIME.input.scrollMs, reducedMotion.matches);
    if (!urlWritten && now - scrolledAt > RUNTIME.input.urlIdleMs) {
      urlWritten = true;
      writeUrl('replace');
    }
    // A moving viewport wants other frames: a plan larger than the layers
    // is held around the viewport, so the frames it uncovers are ordered as
    // it moves (the pump finds nothing missing while the plan is held).
    if (scroll.y !== wasY) pump();

    const hovered = choiceUnder(pointer);
    const focused = focus === null ? null : (choices.find(({ id }) => id === focus) ?? null);
    const target = hovered ?? focused;
    canvas.style.cursor = hovered ? 'pointer' : 'default';
    // The hover, painted past the dwell for a choice the site paints one on;
    // leaving shows the rest frames at once (§13.5).
    if (target?.id !== dwell?.id) dwell = target ? { id: target.id, since: now } : null;
    const dwelled =
      dwell !== null && target?.hover && now - dwell.since >= MOTION.hoverDwellMs ? dwell.id : null;
    if (dwelled !== painted) {
      painted = dwelled;
      paintedAt = now;
      pump();
    }
    // An overlay root's choices are not lifted: the site's chips do not move.
    if (target?.space === 'document') {
      lift.box = target.rect;
      lift.target =
        pressing?.choice?.id === target.id ? RUNTIME.present.press : RUNTIME.present.lift;
    } else lift.target = 0;
    lift.amount = reducedMotion.matches
      ? lift.target
      : easeAmount(lift.amount, lift.target, dt, RUNTIME.present.liftMs);

    const top = scroll.y;
    const bottom = top + grid.height;
    // The dock shows over the sections that reveal it, by the site's own test
    // in the dock's px; a change starts its slide.
    const dockFrame = overlayFrames.find(({ section }) => section === DOCK_ID);
    const dockHeight = dockFrame ? dockFrame.clip.bottom - dockFrame.clip.top : 0;
    const revealed =
      dockFrame !== undefined &&
      dockRevealed(
        sections.flatMap(({ id, y, height }) => {
          const mode = NAV_REVEAL[id];
          return mode ? [{ mode, top: y - top, bottom: y + height - top }] : [];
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
    // The painted hover's variants crossfade in over their rest frames, the
    // pair a convex combination; another choice's variants are not shown.
    const variantWeight = reducedMotion.matches
      ? 1
      : Math.min(1, (now - paintedAt) / RUNTIME.present.crossfadeMs);
    const underVariant = new Set<string>();
    for (const entry of held.values()) {
      const named = variantNamed(entry.frame.key);
      if (named?.id === painted) underVariant.add(named.rest);
    }
    let variants = 0;
    for (const entry of held.values()) {
      const { clip, rect, space, key } = entry.frame;
      const named = variantNamed(key);
      if (named) variants += 1;
      if (named && named.id !== painted) continue;
      const weight = named
        ? variantWeight
        : underVariant.has(key)
          ? 1 - variantWeight
          : shownWeight(entry, now);
      if (space === 'viewport') {
        if (entry.frame.section === DOCK_ID) {
          // Parked, the dock is not drawn; sliding, its frame moves with it.
          if (!dockShown && slid >= 1) continue;
          shown.push({
            held: entry.held,
            rect: { ...rect, y: rect.y + dockOffset },
            clip: { top: clip.top + dockOffset, bottom: clip.bottom + dockOffset },
            weight,
            covers: true,
          });
          continue;
        }
        shown.push({ held: entry.held, rect, clip, weight, covers: true });
        continue;
      }
      if (clip.bottom <= top || clip.top >= bottom) continue;
      shown.push({ held: entry.held, rect, clip, weight });
    }
    stats.hover = painted;
    stats.variants = variants;
    stats.dock = dockShown ? 'shown' : 'hidden';
    stats.keyframes = held.size;
    stats.scrollY = scroll.y;
    stats.sections = sections.length;
    stats.planned = frames.length;
    stats.reading = reading;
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
    presenter.draw({
      scroll: { x: 0, y: scroll.y },
      viewport: { width: grid.width, height: grid.height },
      frames: shown,
      lift: lift.box && lift.amount !== 0 ? { box: lift.box, amount: lift.amount } : null,
    });
  };
  requestAnimationFrame(tick);
}
