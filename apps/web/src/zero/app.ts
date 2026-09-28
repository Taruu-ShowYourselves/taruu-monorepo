/**
 * The zero-DOM surface (docs/ZERO_DOM.md): the day's open questions as model
 * keyframes on one canvas. Boot leaves the document as html, an empty head, and
 * a body holding the canvas; every pixel after that is the model's.
 *
 * civic ballots -> screens (layout) -> guide sketch -> service -> keyframe
 *   -> presenter (resampling only); input -> screen, lift, activation.
 */

import { KNESSET_SCOPE, municipalityFromCoords } from '@sync/shared';
import { CIVIC_VOTES_COPY } from '@/components/press/sections/civic-votes/copy';
import type { Locale } from '@/lib/i18n';
import { localePath } from '@/lib/i18n/config';
import { isOpenAt, type CivicBallot } from '@/lib/living-consensus/ballot';
import type { ClosedRecord } from '@/lib/living-consensus/closed';
import {
  getStoredMunicipality,
  isTown,
  LOCATE_OPTIONS,
  setStoredMunicipality,
} from '@/lib/locality';
import { drawPage, fontOf } from '@/lib/zero-dom/guide';
import {
  answerAt,
  DoesNotFit,
  modelFrame,
  screenPages,
  type AnswerPlace,
  type ModelFrame,
  type Page,
  type TypeMetrics,
} from '@/lib/zero-dom/layout';
import { VERSIONS, ZERO_DOM_LIMITS, type Version } from '@/lib/zero-dom/limits';
import { openFrameChannel } from './channel';
import {
  destinationOf,
  laidOutSteps,
  SURFACE_WORDS,
  type Civic,
  type DayScreen,
  type SurfaceAct,
} from './day';
import { composeSite, OPENING, type Locality, type National } from './site';
import { createPresenter, type Keyframe, type Lift, type Scene } from './present';

const { type, present, input } = ZERO_DOM_LIMITS;

interface Screen {
  /** `<kind or vote id>.<page>`: the screen's identity in the URL and in history. */
  readonly id: string;
  /** The open ballot a question screen asks; null on every other screen. */
  readonly ballot: CivicBallot | null;
  /** The screen's root identity: the day's screen this page belongs to. */
  readonly root: string;
  /** A choice's id to the root of the screen it opens. */
  readonly opens: Readonly<Record<string, string>>;
  /** A choice's id to the readable site's page it leaves for. */
  readonly leaves: DayScreen['leaves'];
  /** A choice's id to what it does on the surface itself. */
  readonly acts: DayScreen['acts'];
  /** Off the day's run: where a step forward or back leads (`DayScreen.steps`). */
  readonly steps: DayScreen['steps'];
  readonly page: Page;
  /** Everything the keyframe depends on; a keyframe under another key is stale. */
  readonly key: string;
}

/**
 * A painted screen, immutable: the keyframe and everything it was drawn from.
 * What is on screen is hit-tested and lifted through its own snapshot, never
 * through the current layout.
 */
interface Snapshot {
  readonly key: string;
  readonly screen: Screen;
  readonly model: ModelFrame;
  readonly frame: Keyframe;
}

/** A request's inputs, captured when it is prepared. */
interface Order {
  readonly screen: Screen;
  readonly model: ModelFrame;
  readonly generation: number;
}

/** FNV-1a: a short, stable digest for keys and noise phases. */
const digest = (text: string): number => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function boot(): { canvas: HTMLCanvasElement; config: URLSearchParams } {
  const script = document.querySelector('script');
  const config = new URL(import.meta.url).searchParams;
  script?.remove();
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
    touchAction: 'none',
    webkitTapHighlightColor: 'transparent',
  });
  document.body.append(canvas);
  return { canvas, config };
}

async function typeMetrics(fontUrl: string): Promise<TypeMetrics> {
  const face = new FontFace('Heebo', `url(${fontUrl})`, { weight: '100 900' });
  document.fonts.add(await face.load());
  const context = new OffscreenCanvas(1, 1).getContext('2d');
  if (!context) throw new Error('2D canvas is unavailable');
  const probe = 100;
  context.font = fontOf(probe);
  const ink = context.measureText(type.inkSample);
  const fontPx =
    (type.inkFloor * probe) / (ink.actualBoundingBoxAscent + ink.actualBoundingBoxDescent);
  context.font = fontOf(fontPx);
  return { fontPx, width: (text) => context.measureText(text).width };
}

/** One scope's open ballots - a town's or the Knesset's; null when they could not be read. */
function readOpen(scope: string): Promise<CivicBallot[] | null> {
  return fetch(`/api/civic-ballots?${new URLSearchParams({ municipality: scope })}`)
    .then(async (response) => {
      if (!response.ok) throw new Error(`civic ballots ${response.status}`);
      const body = (await response.json()) as { ballots: CivicBallot[] };
      return body.ballots;
    })
    .catch((error: unknown) => {
      console.warn(`[zero] open ballots of ${scope} unavailable:`, error);
      return null;
    });
}

/** What one scope decided; the open questions stand without it, so a failed read is none. */
function readRecord(scope: string): Promise<ClosedRecord | null> {
  return fetch(`/api/civic-record?${new URLSearchParams({ municipality: scope })}`)
    .then((response) => (response.ok ? response.json() : null))
    .then((body: { record: ClosedRecord } | null) => body?.record ?? null)
    .catch(() => null);
}

async function readCivic(municipality: string): Promise<Civic> {
  // A failed read of the open questions is a screen of its own (the day's
  // notice), never a blank canvas.
  const [open, record] = await Promise.all([readOpen(municipality), readRecord(municipality)]);
  // Only a town the reader accepted is named: the query is anyone's to write,
  // and a name painted into the header must not be.
  return {
    municipality: open === null ? '' : municipality,
    open: open ?? [],
    unavailable: open === null,
    record,
  };
}

/** The national desk's ballots; a failed read of the open ones is the desk's own notice. */
async function readNational(): Promise<National> {
  const [open, record] = await Promise.all([readOpen(KNESSET_SCOPE), readRecord(KNESSET_SCOPE)]);
  return { open: open ?? [], unavailable: open === null, record };
}

function screensOf(
  civic: Civic,
  national: National,
  locality: Locality,
  frame: ModelFrame,
  metrics: TypeMetrics,
  locale: Locale,
  version: Version
): Screen[] {
  const site = composeSite(version.variant, {
    civic,
    national,
    locality,
    locale,
    copy: CIVIC_VOTES_COPY[locale],
    words: SURFACE_WORDS[locale],
    titleScale: version.titleScale,
    now: Date.now(),
  });
  const paged = site.flatMap((screen) => {
    try {
      return [{ screen, pages: screenPages(screen.content, frame, metrics) }];
    } catch (error) {
      // A question no screen can hold at the type floor stays on the readable site.
      if (!(error instanceof DoesNotFit)) throw error;
      console.warn('[zero] left to the readable site:', screen.id, error.message);
      return [];
    }
  });
  const steps = new Map(
    laidOutSteps(site, new Set(paged.map(({ screen }) => screen.id))).map(({ id, steps }) => [
      id,
      steps,
    ])
  );
  return paged.flatMap(({ screen: { id: root, ballot, opens, leaves, acts }, pages }) =>
    pages.map((page, at) => {
      const id = `${root}.${at}`;
      const drawn = JSON.stringify([page.lines, page.answers, page.bars, page.rail]);
      return {
        id,
        root,
        ballot,
        opens,
        leaves,
        acts,
        steps: steps.get(root),
        page,
        key: [
          `${id}@${frame.width}x${frame.height}`,
          `${Math.round(frame.content.width)}x${Math.round(frame.content.height)}`,
          `${version.style}v${ZERO_DOM_LIMITS.version}#${digest(drawn).toString(36)}`,
        ].join(':'),
      };
    })
  );
}

async function guidePng(screen: Screen, frame: ModelFrame, fontPx: number): Promise<Uint8Array> {
  const canvas = new OffscreenCanvas(frame.width, frame.height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas is unavailable');
  drawPage(context, frame, screen.page, fontPx);
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return new Uint8Array(await blob.arrayBuffer());
}

async function main(): Promise<void> {
  const { canvas, config } = boot();
  const locale: Locale = config.get('locale') === 'en' ? 'en' : 'he';
  const query = new URL(window.location.href).searchParams;
  // The reader's town: the link's, else their standing choice; without either,
  // the busiest town's day, and the locality desk asks for theirs.
  const linked = query.get('m');
  const stored = getStoredMunicipality();
  const standing = isTown(linked) ? linked : isTown(stored) ? stored : null;
  const version = VERSIONS.find(({ id }) => id === query.get('v')) ?? VERSIONS[0];
  const [metrics, first, national] = await Promise.all([
    typeMetrics(config.get('font') ?? ''),
    readCivic(standing ?? config.get('municipality') ?? ''),
    readNational(),
  ]);
  let civic = first;
  let locality: Locality = {
    home: standing && civic.municipality ? civic.municipality : null,
    detected: null,
    failed: null,
  };
  let presenter = createPresenter(canvas);
  let lost = false;

  let viewport = { width: 0, height: 0 };
  let frame = modelFrame(1, 1);
  let generation = 0;
  let screens: Screen[] = [];
  let index = 0;
  const held = new Map<string, Snapshot>();
  /** Keys being prepared, awaited or decoded: never asked for twice. */
  const orders = new Map<string, Order>();
  let preparing = false;

  // What is on screen, and how it got there.
  let shown: Snapshot | null = null;
  let transition: {
    from: Snapshot;
    kind: 'slide' | 'fade';
    direction: 1 | -1;
    started: number;
  } | null = null;
  const lift = { box: [0, 0, 0, 0] as Lift['box'], amount: 0, target: 0 };
  let focus: number | null = null;
  let pointer: { x: number; y: number } | null = null;
  let press: { id: number; answer: AnswerPlace | null; key: string; y: number } | null = null;

  /**
   * The index a screen identity resolves to: itself, else its ballot's (or
   * section's) first page, else the first screen. Navigation, history and
   * resize all resolve through here.
   */
  const resolve = (id: string | null): number => {
    if (!id) return 0;
    const exact = screens.findIndex((screen) => screen.id === id);
    if (exact >= 0) return exact;
    const root = id.slice(0, id.lastIndexOf('.'));
    return Math.max(
      0,
      screens.findIndex((screen) => screen.id.startsWith(`${root}.`))
    );
  };
  const show = (at: number, record: 'push' | 'replace' | 'none') => {
    index = at;
    focus = null;
    press = null;
    const url = new URL(window.location.href);
    const id = screens[index]?.id;
    if (id) url.searchParams.set('s', id);
    // Only the reader's own town travels in the link.
    if (locality.home) url.searchParams.set('m', locality.home);
    if (url.href !== window.location.href && record !== 'none') {
      if (record === 'push') window.history.pushState(null, '', url);
      else window.history.replaceState(window.history.state, '', url);
    }
    pump();
  };

  /** The canvas's size, as the resize observer last reported it. */
  let measured = { width: canvas.clientWidth, height: canvas.clientHeight };
  new ResizeObserver(([entry]) => {
    if (!entry) return;
    const { inlineSize, blockSize } = entry.contentBoxSize[0] ?? {};
    measured = {
      width: inlineSize ?? entry.contentRect.width,
      height: blockSize ?? entry.contentRect.height,
    };
  }).observe(canvas);
  const layout = () => {
    const { width, height } = measured;
    if (width === viewport.width && height === viewport.height) return;
    const current = screens[index]?.id ?? new URL(window.location.href).searchParams.get('s');
    viewport = { width, height };
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    presenter.resize(Math.round(width * ratio), Math.round(height * ratio));
    frame = modelFrame(width, height);
    recompose();
    show(resolve(current), 'replace');
  };
  /** The site again, from what is now known; unchanged pages keep their keys and keyframes. */
  function recompose() {
    generation += 1;
    screens = screensOf(civic, national, locality, frame, metrics, locale, version);
  }

  const pinned = () => new Set([shown?.key, transition?.from.key].filter(Boolean));
  const release = (snapshot: Snapshot) => {
    if (!pinned().has(snapshot.key)) presenter.release(snapshot.frame);
  };
  const wanted = () =>
    [0, 1, -1, 2, -2]
      .map((offset) => screens[index + offset])
      .filter((screen): screen is Screen => Boolean(screen));
  const evict = () => {
    const keep = new Set([...wanted().map((screen) => screen.key), ...pinned()]);
    const spare = [...held.values()].filter(({ key }) => !keep.has(key));
    spare.slice(0, Math.max(0, held.size - present.retained)).forEach((snapshot) => {
      held.delete(snapshot.key);
      presenter.release(snapshot.frame);
    });
  };

  // Keyframes: the demanded screen first, then its neighbours.
  const channel = openFrameChannel({
    url: config.get('service') ?? '',
    onIdle: () => pump(),
    onFailed: (scene) => {
      orders.delete(scene);
    },
    onFrame: (scene, jpeg) => {
      const order = orders.get(scene);
      if (!order) return;
      void createImageBitmap(new Blob([jpeg as BlobPart], { type: 'image/jpeg' }))
        .then((bitmap) => {
          orders.delete(scene);
          if (order.generation !== generation || lost || held.has(scene)) {
            bitmap.close();
            return;
          }
          const { model } = order;
          const extent = [
            model.content.width / model.width,
            model.content.height / model.height,
          ] as const;
          held.set(scene, {
            key: scene,
            screen: order.screen,
            model,
            frame: presenter.upload(bitmap, extent),
          });
          bitmap.close();
          evict();
          pump();
        })
        .catch(() => orders.delete(scene));
    },
  });
  function pump() {
    if (preparing || lost || !channel.idle()) return;
    const next = wanted().find((screen) => !held.has(screen.key) && !orders.has(screen.key));
    if (!next) return;
    const order: Order = { screen: next, model: frame, generation };
    orders.set(next.key, order);
    preparing = true;
    void guidePng(next, order.model, metrics.fontPx)
      .then((png) => {
        if (order.generation !== generation) {
          orders.delete(next.key);
          return;
        }
        channel.send({
          scene: next.key,
          style: version.style,
          size: [order.model.width, order.model.height],
          phase: (digest(next.id) % 1000) / 1000,
          png,
        });
      })
      .catch(() => orders.delete(next.key))
      .finally(() => {
        preparing = false;
        pump();
      });
  }

  // WebGL context loss: every texture is gone; ask for the screens again.
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    lost = true;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    presenter = createPresenter(canvas);
    presenter.resize(canvas.width, canvas.height);
    held.clear();
    shown = null;
    transition = null;
    lost = false;
    pump();
  });

  /** The first page of a day's screen, when it was laid out. */
  const firstPage = (root: string) => screens.findIndex((screen) => screen.root === root);
  /**
   * A step: to the next page of the same screen; from an off-run screen, where
   * its steps lead; otherwise along the day's run, past off-run screens.
   */
  const step = (by: 1 | -1) => {
    const here = screens[index];
    if (!here) return;
    const next = screens[index + by];
    if (next?.root === here.root) {
      show(index + by, 'push');
      return;
    }
    if (here.steps) {
      const at = firstPage(by > 0 ? here.steps.forward : here.steps.back);
      if (at >= 0) show(at, 'push');
      return;
    }
    let at = index + by;
    while (screens[at]?.steps) at += by;
    if (at >= 0 && at < screens.length) show(at, 'push');
  };
  /** A town's day: read, then the site again, landing where `land` names. */
  let reading = false;
  const readTown = async (town: string, land: () => number, record: 'push' | 'none') => {
    if (reading) return;
    reading = true;
    civic = await readCivic(town);
    reading = false;
    locality = { home: town, detected: null, failed: null };
    recompose();
    show(land(), record);
  };
  /** The day's first screen: the run's next after the opening. */
  const dayStart = () =>
    Math.max(
      0,
      screens.findIndex(({ root, steps }) => root !== OPENING && !steps)
    );
  const settle = (next: Locality, root: string, record: 'push' | 'replace') => {
    locality = next;
    recompose();
    show(Math.max(0, firstPage(root)), record);
  };
  const perform = (act: SurfaceAct) => {
    if (act.kind === 'town') {
      setStoredMunicipality(act.town);
      void readTown(act.town, dayStart, 'push');
      return;
    }
    const unmatched = (failed: Locality['failed']) =>
      settle({ ...locality, detected: null, failed }, 'locality', 'replace');
    if (!('geolocation' in navigator)) return unmatched('unsupported');
    // The position is matched to a town here, on the device, and goes no further.
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const town = municipalityFromCoords(coords.latitude, coords.longitude)?.name;
        if (town) settle({ ...locality, detected: town, failed: null }, 'locality-confirm', 'push');
        else unmatched('nearby');
      },
      () => unmatched('permission'),
      LOCATE_OPTIONS
    );
  };
  window.addEventListener('popstate', () => {
    const params = new URL(window.location.href).searchParams;
    const town = params.get('m');
    const land = () => resolve(params.get('s'));
    if (isTown(town) && town !== locality.home) void readTown(town, land, 'none');
    else show(land(), 'none');
  });

  /** On screen, settled, and the screen the state asks for. */
  const settled = (): Snapshot | null =>
    shown && transition === null && shown.key === screens[index]?.key ? shown : null;
  const activate = (answer: AnswerPlace) => {
    const screen = settled()?.screen;
    const leaves = screen?.leaves?.[answer.optionId];
    if (leaves) {
      window.location.assign(localePath(locale, `/${leaves}`));
      return;
    }
    const act = screen?.acts?.[answer.optionId];
    if (act) {
      perform(act);
      return;
    }
    const opens = screen?.opens[answer.optionId];
    if (opens) {
      const laidOut = new Set(screens.map(({ root }) => root));
      const questions = new Set([...civic.open, ...national.open].map(({ vote }) => vote.id));
      const to = destinationOf(opens, laidOut, questions);
      if (to?.kind === 'screen') show(firstPage(to.root), 'push');
      else if (to?.kind === 'readable') {
        window.location.assign(localePath(locale, `/votes/${to.voteId}`));
      }
      return;
    }
    const ballot = screen?.ballot;
    if (!ballot || !isOpenAt(ballot, Date.now())) return;
    const vote = localePath(locale, `/votes/${ballot.vote.id}`);
    window.location.assign(`${vote}?option=${encodeURIComponent(answer.optionId)}`);
  };
  const answerUnder = (x: number, y: number) => {
    const snapshot = settled();
    return snapshot
      ? answerAt(snapshot.screen.page, x * snapshot.model.scale, y * snapshot.model.scale)
      : null;
  };

  // Input: wheel, keys, pointer and touch.
  let wheel = { travel: 0, stepped: false, last: 0 };
  window.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      const now = performance.now();
      if (now - wheel.last > input.wheelIdleMs) wheel = { travel: 0, stepped: false, last: now };
      wheel.last = now;
      if (wheel.stepped) return;
      wheel.travel +=
        event.deltaMode === 0 ? event.deltaY : Math.sign(event.deltaY) * input.wheelStep;
      if (Math.abs(wheel.travel) >= input.wheelStep) {
        wheel.stepped = true;
        step(wheel.travel > 0 ? 1 : -1);
      }
    },
    { passive: false }
  );
  window.addEventListener('keydown', (event) => {
    const answers = settled()?.screen.page.answers ?? [];
    const forward = locale === 'he' ? 'ArrowLeft' : 'ArrowRight';
    const back = locale === 'he' ? 'ArrowRight' : 'ArrowLeft';
    if (['ArrowDown', 'PageDown'].includes(event.key)) step(1);
    else if (['ArrowUp', 'PageUp'].includes(event.key)) step(-1);
    else if (answers.length && [forward, back, 'Tab'].includes(event.key)) {
      const by = event.key === back || (event.key === 'Tab' && event.shiftKey) ? -1 : 1;
      const from = focus ?? (by > 0 ? -1 : answers.length);
      focus = (from + by + answers.length) % answers.length;
    } else if ((event.key === 'Enter' || event.key === ' ') && focus !== null && answers[focus]) {
      activate(answers[focus]);
    } else if (event.key === 'Escape') focus = null;
    else return;
    event.preventDefault();
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.isPrimary) pointer = { x: event.offsetX, y: event.offsetY };
  });
  canvas.addEventListener('pointerleave', () => {
    pointer = null;
  });
  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    pointer = { x: event.offsetX, y: event.offsetY };
    press = {
      id: event.pointerId,
      answer: answerUnder(event.offsetX, event.offsetY),
      key: shown?.key ?? '',
      y: event.offsetY,
    };
  });
  canvas.addEventListener('pointercancel', (event) => {
    if (press?.id === event.pointerId) press = null;
  });
  canvas.addEventListener('pointerup', (event) => {
    const began = press;
    if (!began || began.id !== event.pointerId) return;
    press = null;
    const travel = event.offsetY - began.y;
    if (Math.abs(travel) > input.swipe * viewport.height) {
      step(travel < 0 ? 1 : -1);
      return;
    }
    const answer = answerUnder(event.offsetX, event.offsetY);
    if (answer && began.answer?.optionId === answer.optionId && began.key === shown?.key) {
      activate(answer);
    }
  });

  // Reduced motion: a step crossfades instead of sliding, and hover or focus
  // lifts an answer at once instead of easing it up.
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // The frame loop: pick what is on screen, then draw it.
  const stats = { frames: 0, worstGapMs: 0, last: 0, keyframes: 0, shown: '' };
  (globalThis as { __zero?: typeof stats }).__zero = stats;
  const tick = (now: number) => {
    requestAnimationFrame(tick);
    layout();
    if (stats.last) stats.worstGapMs = Math.max(stats.worstGapMs, now - stats.last);
    stats.frames += 1;
    const dt = stats.last ? now - stats.last : 0;
    stats.last = now;
    if (lost) return;

    const screen = screens[index];
    const incoming = screen ? held.get(screen.key) : undefined;
    if (transition) {
      const duration = transition.kind === 'slide' ? present.slideMs : present.crossfadeMs;
      if (now - transition.started >= duration) {
        const { from } = transition;
        transition = null;
        if (!held.has(from.key)) release(from);
      }
    } else if (incoming && shown?.key !== incoming.key) {
      if (shown) {
        const from = screens.findIndex((candidate) => candidate.id === shown?.screen.id);
        transition = {
          from: shown,
          kind: shown.screen.id === incoming.screen.id || reducedMotion.matches ? 'fade' : 'slide',
          direction: from > index ? -1 : 1,
          started: now,
        };
      }
      shown = incoming;
    }

    const snapshot = settled();
    const hovered = pointer ? answerUnder(pointer.x, pointer.y) : null;
    const target =
      hovered ??
      (snapshot && focus !== null ? (snapshot.screen.page.answers[focus] ?? null) : null);
    canvas.style.cursor = hovered ? 'pointer' : 'default';
    if (snapshot && target) {
      const { box } = target;
      const { width, height } = snapshot.model.content;
      lift.box = [
        box.x / width,
        box.y / height,
        (box.x + box.width) / width,
        (box.y + box.height) / height,
      ];
      lift.target = press?.answer?.optionId === target.optionId ? present.press : present.lift;
    } else lift.target = 0;
    lift.amount = reducedMotion.matches
      ? lift.target
      : lift.amount + (lift.target - lift.amount) * (1 - Math.exp(-dt / present.liftMs));

    let scene: Scene = { kind: 'blank' };
    if (shown && transition) {
      const duration = transition.kind === 'slide' ? present.slideMs : present.crossfadeMs;
      const progress = easeInOut(Math.min(1, (now - transition.started) / duration));
      scene =
        transition.kind === 'slide'
          ? {
              kind: 'slide',
              from: transition.from.frame,
              to: shown.frame,
              progress,
              direction: transition.direction,
            }
          : { kind: 'fade', from: transition.from.frame, to: shown.frame, progress };
    } else if (shown) {
      scene = { kind: 'still', frame: shown.frame, lift: { box: lift.box, amount: lift.amount } };
    }
    stats.keyframes = held.size;
    stats.shown = shown?.screen.id ?? '';
    presenter.draw(scene);
  };
  requestAnimationFrame(tick);
}

void main().catch((error: unknown) => console.error('[zero]', error));
