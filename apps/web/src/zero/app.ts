/**
 * The zero-DOM surface (docs/ZERO_DOM.md): the day's open questions as model
 * keyframes on one canvas. Boot leaves the document as html, an empty head, and
 * a body holding the canvas; every pixel after that is the model's.
 *
 * civic ballots -> screens (layout) -> guide sketch -> service -> keyframe
 *   -> presenter (resampling only); input -> screen, lift, activation.
 */

import { CIVIC_VOTES_COPY } from '@/components/press/sections/civic-votes/copy';
import type { Locale } from '@/lib/i18n';
import { localePath } from '@/lib/i18n/config';
import { isOpenAt, type CivicBallot } from '@/lib/living-consensus/ballot';
import {
  agree,
  countOf,
  formatCivicDay,
  formatTimeLeft,
} from '@/lib/living-consensus/civic-format';
import { composeQueue } from '@/lib/living-consensus/civic-votes';
import { isUnanswered, sharesOf, type ClosedRecord } from '@/lib/living-consensus/closed';
import { CIVIC_VOTES } from '@/lib/living-consensus/params';
import { drawPage, fontOf } from '@/lib/zero-dom/guide';
import {
  answerAt,
  DoesNotFit,
  modelFrame,
  screenPages,
  type AnswerPlace,
  type ModelFrame,
  type Page,
  type ScreenContent,
  type TypeMetrics,
} from '@/lib/zero-dom/layout';
import { VERSIONS, ZERO_DOM_LIMITS, type Version } from '@/lib/zero-dom/limits';
import { openFrameChannel } from './channel';
import { createPresenter, type Keyframe, type Lift, type Scene } from './present';

const { type, present, input } = ZERO_DOM_LIMITS;

/** The surface's own words; everything else is the civic section's copy. */
const COPY: Record<
  Locale,
  { place: (at: number, of: number) => string; open: (count: number) => string }
> = {
  he: {
    place: (at, of) => `שאלה ${at} מתוך ${of}`,
    open: (count) =>
      agree('he', countOf(count, 'he'), {
        one: 'שאלה אחת פתוחה עכשיו - גללו למטה כדי לענות',
        other: `${countOf(count, 'he').text} שאלות פתוחות עכשיו - גללו למטה כדי לענות`,
      }),
  },
  en: {
    place: (at, of) => `Question ${at} of ${of}`,
    open: (count) =>
      agree('en', countOf(count, 'en'), {
        one: 'One question is open now - scroll down to answer',
        other: `${countOf(count, 'en').text} questions are open now - scroll down to answer`,
      }),
  },
};

interface Screen {
  /** `<kind or vote id>.<page>`: the screen's identity in the URL and in history. */
  readonly id: string;
  /** The open ballot a question screen asks; null on every other screen. */
  readonly ballot: CivicBallot | null;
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

interface Civic {
  readonly municipality: string;
  readonly open: readonly CivicBallot[];
  readonly record: ClosedRecord | null;
}

async function readCivic(municipality: string): Promise<Civic> {
  const query = `municipality=${encodeURIComponent(municipality)}`;
  const [open, record] = await Promise.all([
    fetch(`/api/civic-ballots?${query}`).then(async (response) => {
      if (!response.ok) throw new Error(`civic ballots ${response.status}`);
      const body = (await response.json()) as { ballots: CivicBallot[] };
      return composeQueue(body.ballots, Date.now()).queue;
    }),
    // The record is what was decided; the day's questions stand without it.
    fetch(`/api/civic-record?${query}`)
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { record: ClosedRecord } | null) => body?.record ?? null)
      .catch(() => null),
  ]);
  return { municipality, open, record };
}

/**
 * The day in order: what is on the table, each open question, then what was
 * decided - the record's summary and its latest closures with their results.
 */
function contentsOf(
  civic: Civic,
  locale: Locale,
  version: Version,
  now: number
): { id: string; ballot: CivicBallot | null; content: ScreenContent }[] {
  const t = CIVIC_VOTES_COPY[locale];
  const words = COPY[locale];
  const town = civic.municipality;
  const answered = (count: number) => t.answeredCount(countOf(count, locale));
  const cover = {
    id: 'cover',
    ballot: null,
    content: { header: `${t.kicker} · ${town}`, body: [words.open(civic.open.length)] },
  };
  const questions = civic.open.map((ballot, index) => {
    const left = formatTimeLeft(ballot.vote.endDate, now, locale);
    const place = [
      words.place(index + 1, civic.open.length),
      left ? t.closes(left) : null,
      ballot.vote.participants > 0 ? answered(ballot.vote.participants) : null,
    ];
    return {
      id: ballot.vote.id,
      ballot,
      content: {
        header: place.filter(Boolean).join(' · '),
        title: ballot.vote.title,
        titleScale: version.titleScale,
        body: [],
        answers: ballot.options,
      },
    };
  });
  const record = civic.record;
  if (!record) return [cover, ...questions];
  const decidedFirst = version.order === 'record-first';
  const days = countOf(CIVIC_VOTES.record.windowDays, locale);
  const summary = {
    id: 'record',
    ballot: null,
    content: {
      header: `${t.recordTitle} · ${town}`,
      body: [
        record.closed
          ? t.recordSummary(
              countOf(record.unanswered, locale),
              countOf(record.closed, locale),
              days
            )
          : t.recordEmpty(days),
      ],
    },
  };
  const decided = record.recent.map((closed) => {
    const shares = sharesOf(closed);
    const day = formatCivicDay(closed.closedAt, locale);
    const empty = isUnanswered(closed);
    return {
      id: `d-${closed.id}`,
      ballot: null,
      content: {
        header: [day ? t.closedOn(day) : null, empty ? null : answered(closed.participants)]
          .filter(Boolean)
          .join(' · '),
        title: closed.title,
        titleScale: version.titleScale,
        body: empty ? [t.closedEmpty] : [],
        results: empty
          ? []
          : closed.results.map((result, index) => ({
              label: result.label,
              figure: `${countOf(result.votes, locale).text} · ${Math.round(shares[index] * 100)}%`,
              share: shares[index],
            })),
      },
    };
  });
  return decidedFirst
    ? [cover, summary, ...decided, ...questions]
    : [cover, ...questions, summary, ...decided];
}

function screensOf(
  civic: Civic,
  frame: ModelFrame,
  metrics: TypeMetrics,
  locale: Locale,
  version: Version
): Screen[] {
  return contentsOf(civic, locale, version, Date.now()).flatMap(({ id: root, ballot, content }) => {
    let pages: Page[];
    try {
      pages = screenPages(content, frame, metrics);
    } catch (error) {
      // A question no screen can hold at the type floor stays on the readable site.
      if (!(error instanceof DoesNotFit)) throw error;
      console.warn('[zero] left to the readable site:', root, error.message);
      return [];
    }
    return pages.map((page, at) => {
      const id = `${root}.${at}`;
      const drawn = JSON.stringify([page.lines, page.answers, page.bars]);
      return {
        id,
        ballot,
        page,
        key: [
          `${id}@${frame.width}x${frame.height}`,
          `${Math.round(frame.content.width)}x${Math.round(frame.content.height)}`,
          `${version.style}v${ZERO_DOM_LIMITS.version}#${digest(drawn).toString(36)}`,
        ].join(':'),
      };
    });
  });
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
  const municipality = query.get('m') ?? config.get('municipality') ?? '';
  const version = VERSIONS.find(({ id }) => id === query.get('v')) ?? VERSIONS[0];
  const [metrics, civic] = await Promise.all([
    typeMetrics(config.get('font') ?? ''),
    readCivic(municipality),
  ]);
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
    if (id && url.searchParams.get('s') !== id && record !== 'none') {
      url.searchParams.set('s', id);
      if (record === 'push') window.history.pushState(null, '', url);
      else window.history.replaceState(window.history.state, '', url);
    }
    pump();
  };

  const layout = () => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === viewport.width && height === viewport.height) return;
    const current = screens[index]?.id ?? new URL(window.location.href).searchParams.get('s');
    viewport = { width, height };
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    presenter.resize(Math.round(width * ratio), Math.round(height * ratio));
    frame = modelFrame(width, height);
    generation += 1;
    screens = screensOf(civic, frame, metrics, locale, version);
    show(resolve(current), 'replace');
  };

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

  const step = (by: 1 | -1) => {
    const next = index + by;
    if (next >= 0 && next < screens.length) show(next, 'push');
  };
  window.addEventListener('popstate', () => {
    show(resolve(new URL(window.location.href).searchParams.get('s')), 'none');
  });

  /** On screen, settled, and the screen the state asks for. */
  const settled = (): Snapshot | null =>
    shown && transition === null && shown.key === screens[index]?.key ? shown : null;
  const activate = (answer: AnswerPlace) => {
    const ballot = settled()?.screen.ballot;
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
          kind: shown.screen.id === incoming.screen.id ? 'fade' : 'slide',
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
    lift.amount += (lift.target - lift.amount) * (1 - Math.exp(-dt / present.liftMs));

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
