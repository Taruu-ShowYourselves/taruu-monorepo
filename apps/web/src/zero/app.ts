/**
 * The zero-DOM surface (docs/ZERO_DOM.md): the day's open questions as model
 * keyframes on one canvas. Boot leaves the document as html, an empty head, and
 * a body holding the canvas; every pixel after that is the model's.
 *
 * civic ballots -> screens (layout) -> guide sketch -> service -> keyframe
 *   -> presenter (resampling only); input -> screen, lift, activation.
 */

import { isOpenAt, type CivicBallot } from '@/lib/living-consensus/ballot';
import { composeQueue } from '@/lib/living-consensus/civic-votes';
import { localePath } from '@/lib/i18n/config';
import { drawPage, fontOf } from '@/lib/zero-dom/guide';
import {
  answerAt,
  modelFrame,
  questionPages,
  type AnswerPlace,
  type ModelFrame,
  type Page,
  type TypeMetrics,
} from '@/lib/zero-dom/layout';
import { ZERO_DOM_LIMITS } from '@/lib/zero-dom/limits';
import { openFrameChannel } from './channel';
import { createPresenter, type Keyframe, type Lift, type Scene } from './present';

const { type, present, input } = ZERO_DOM_LIMITS;

const COPY = {
  he: {
    kicker: (at: number, of: number, place: string) => `שאלה ${at} מתוך ${of} · ${place}`,
  },
  en: {
    kicker: (at: number, of: number, place: string) => `Question ${at} of ${of} · ${place}`,
  },
} as const;
type Locale = keyof typeof COPY;

interface Screen {
  /** `<vote id>.<page>`: the screen's identity in the URL and in history. */
  readonly id: string;
  readonly ballot: CivicBallot;
  readonly page: Page;
  /** Everything the keyframe depends on; a keyframe under another key is stale. */
  readonly key: string;
}

interface Held {
  readonly frame: Keyframe;
  readonly screenId: string;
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

async function openBallots(municipality: string): Promise<CivicBallot[]> {
  const response = await fetch(
    `/api/civic-ballots?municipality=${encodeURIComponent(municipality)}`
  );
  if (!response.ok) throw new Error(`civic ballots ${response.status}`);
  const body = (await response.json()) as { ballots: CivicBallot[] };
  return composeQueue(body.ballots, Date.now()).queue;
}

function screensOf(
  ballots: readonly CivicBallot[],
  frame: ModelFrame,
  metrics: TypeMetrics,
  locale: Locale,
  municipality: string
): Screen[] {
  return ballots.flatMap((ballot, index) =>
    questionPages(
      {
        kicker: COPY[locale].kicker(index + 1, ballots.length, municipality),
        title: ballot.vote.title,
        options: ballot.options,
      },
      frame,
      metrics
    ).map((page, at) => {
      const id = `${ballot.vote.id}.${at}`;
      const content = JSON.stringify([page.lines, page.answers]);
      return {
        id,
        ballot,
        page,
        key: `${id}@${frame.width}x${frame.height}v${ZERO_DOM_LIMITS.version}#${digest(content).toString(36)}`,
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
  const page = new URL(window.location.href).searchParams;
  const municipality = page.get('m') ?? config.get('municipality') ?? '';
  const [metrics, ballots] = await Promise.all([
    typeMetrics(config.get('font') ?? ''),
    openBallots(municipality),
  ]);
  const presenter = createPresenter(canvas);

  let viewport = { width: 0, height: 0 };
  let frame = modelFrame(1, 1);
  let screens: Screen[] = [];
  let index = 0;
  const held = new Map<string, Held>();

  const layout = () => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width === viewport.width && height === viewport.height) return;
    const current = screens[index]?.id ?? page.get('s');
    viewport = { width, height };
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    presenter.resize(Math.round(width * ratio), Math.round(height * ratio));
    frame = modelFrame(width, height);
    screens = screensOf(ballots, frame, metrics, locale, municipality);
    const voteOf = (id: string | null) => id?.split('.')[0];
    index = Math.max(
      0,
      screens.findIndex((screen) => screen.id === current) >= 0
        ? screens.findIndex((screen) => screen.id === current)
        : screens.findIndex((screen) => screen.id.split('.')[0] === voteOf(current))
    );
    pump();
  };

  // Keyframes: the demanded screen first, then its neighbours.
  const channel = openFrameChannel({
    url: config.get('service') ?? '',
    onIdle: () => pump(),
    onFrame: (scene, jpeg) => {
      const screen = screens.find((candidate) => candidate.key === scene);
      if (!screen) return;
      void createImageBitmap(new Blob([jpeg as BlobPart], { type: 'image/jpeg' })).then(
        (bitmap) => {
          const extent = [
            frame.content.width / frame.width,
            frame.content.height / frame.height,
          ] as const;
          held.set(scene, { frame: presenter.upload(bitmap, extent), screenId: screen.id });
          bitmap.close();
          evict();
        }
      );
    },
  });
  const wanted = () =>
    [0, 1, -1, 2, -2]
      .map((offset) => screens[index + offset])
      .filter((screen): screen is Screen => Boolean(screen));
  function pump() {
    if (!channel.idle()) return;
    const next = wanted().find((screen) => !held.has(screen.key));
    if (!next) return;
    void guidePng(next, frame, metrics.fontPx).then((png) =>
      channel.send({
        scene: next.key,
        size: [frame.width, frame.height],
        phase: (digest(next.id) % 1000) / 1000,
        png,
      })
    );
  }
  const evict = () => {
    const keep = new Set(wanted().map((screen) => screen.key));
    if (shown) keep.add(shown.key);
    const spare = [...held.keys()].filter((key) => !keep.has(key));
    spare.slice(0, Math.max(0, held.size - present.retained)).forEach((key) => {
      const entry = held.get(key);
      if (entry) presenter.release(entry.frame);
      held.delete(key);
    });
  };

  // What is on screen, and how it got there.
  let shown: { key: string; screen: Screen; frame: Keyframe } | null = null;
  let transition: {
    from: Keyframe;
    kind: 'slide' | 'fade';
    direction: 1 | -1;
    started: number;
  } | null = null;
  const lift = { box: [0, 0, 0, 0] as Lift['box'], amount: 0, target: 0 };
  let focus: number | null = null;
  let pointer: { x: number; y: number } | null = null;
  let press: { answer: AnswerPlace | null; key: string; y: number } | null = null;

  const step = (by: 1 | -1) => {
    const next = index + by;
    if (next < 0 || next >= screens.length) return;
    index = next;
    focus = null;
    press = null;
    const url = new URL(window.location.href);
    url.searchParams.set('s', screens[index].id);
    window.history.pushState(null, '', url);
    pump();
  };
  window.addEventListener('popstate', () => {
    const id = new URL(window.location.href).searchParams.get('s');
    const at = screens.findIndex((screen) => screen.id === id);
    index = Math.max(0, at);
    pump();
  });

  const settledOn = (screen: Screen) => shown?.key === screen.key && transition === null;
  const activate = (answer: AnswerPlace) => {
    const screen = screens[index];
    if (!settledOn(screen) || !isOpenAt(screen.ballot, Date.now())) return;
    const flow = localePath(locale, `/votes/${screen.ballot.vote.id}/flow`);
    window.location.assign(`${flow}?option=${encodeURIComponent(answer.optionId)}`);
  };
  const answerUnder = (x: number, y: number) => {
    const screen = screens[index];
    return screen && settledOn(screen)
      ? answerAt(screen.page, x * frame.scale, y * frame.scale)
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
    const answers = screens[index]?.page.answers ?? [];
    const forward = locale === 'he' ? 'ArrowLeft' : 'ArrowRight';
    const back = locale === 'he' ? 'ArrowRight' : 'ArrowLeft';
    if (['ArrowDown', 'PageDown'].includes(event.key)) step(1);
    else if (['ArrowUp', 'PageUp'].includes(event.key)) step(-1);
    else if (answers.length && [forward, back, 'Tab'].includes(event.key)) {
      const by = event.key === back || (event.key === 'Tab' && event.shiftKey) ? -1 : 1;
      focus =
        focus === null
          ? by > 0
            ? 0
            : answers.length - 1
          : (focus + by + answers.length) % answers.length;
    } else if ((event.key === 'Enter' || event.key === ' ') && focus !== null && answers[focus]) {
      activate(answers[focus]);
    } else if (event.key === 'Escape') focus = null;
    else return;
    event.preventDefault();
  });
  canvas.addEventListener('pointermove', (event) => {
    pointer = { x: event.offsetX, y: event.offsetY };
  });
  canvas.addEventListener('pointerleave', () => {
    pointer = null;
    press = null;
  });
  canvas.addEventListener('pointerdown', (event) => {
    pointer = { x: event.offsetX, y: event.offsetY };
    press = {
      answer: answerUnder(event.offsetX, event.offsetY),
      key: shown?.key ?? '',
      y: event.offsetY,
    };
  });
  canvas.addEventListener('pointerup', (event) => {
    const began = press;
    press = null;
    if (!began) return;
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
    layout();
    if (stats.last) stats.worstGapMs = Math.max(stats.worstGapMs, now - stats.last);
    stats.frames += 1;
    const dt = stats.last ? now - stats.last : 0;
    stats.last = now;

    const screen = screens[index];
    const incoming = screen ? held.get(screen.key) : undefined;
    if (transition) {
      const duration = transition.kind === 'slide' ? present.slideMs : present.crossfadeMs;
      if (now - transition.started >= duration) transition = null;
    } else if (screen && incoming && shown?.key !== screen.key) {
      if (shown) {
        const from = screens.findIndex((candidate) => candidate.id === shown?.screen.id);
        transition = {
          from: shown.frame,
          kind: shown.screen.id === screen.id ? 'fade' : 'slide',
          direction: from > index ? -1 : 1,
          started: now,
        };
      }
      shown = { key: screen.key, screen, frame: incoming.frame };
    }

    const hovered = pointer ? answerUnder(pointer.x, pointer.y) : null;
    const target = hovered ?? (focus !== null ? (screen?.page.answers[focus] ?? null) : null);
    canvas.style.cursor = hovered ? 'pointer' : 'default';
    if (target) {
      const { box } = target;
      const { width, height } = frame.content;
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
              from: transition.from,
              to: shown.frame,
              progress,
              direction: transition.direction,
            }
          : { kind: 'fade', from: transition.from, to: shown.frame, progress };
    } else if (shown) {
      scene = { kind: 'still', frame: shown.frame, lift: { box: lift.box, amount: lift.amount } };
    }
    stats.keyframes = held.size;
    stats.shown = shown?.screen.id ?? '';
    presenter.draw(scene);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

void main().catch((error: unknown) => console.error('[zero]', error));
