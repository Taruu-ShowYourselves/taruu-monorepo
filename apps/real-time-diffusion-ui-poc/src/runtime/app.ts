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
import { loadYoga } from 'yoga-layout/load';
import { theme, type Locale, type Theme } from '../components';
import { layout, type Laid, type Rect } from '../layout';
import { drawGuide } from '../paint';
import { homePage, type HomeInput } from '../pages/home';
import { cached, type Measurer } from '../text';
import { MODEL, press, rendererStyle, type Surface } from '../tokens';
import { openFrameChannel } from './channel';
import { digest, planFrames, wanted, type PlannedFrame, type SectionSpan } from './frames';
import { placeOf, readPlace, scrollOf, writePlace } from './history';
import { choiceAt, choicesOf, nextChoice, type Choice } from './hit';
import { RUNTIME } from './limits';
import { browserMeasurer } from './measure';
import { createPresenter, type Held, type Shown } from './present';
import { AT_REST, jumpTo, scrollBy, scrollMax, scrollTo, settle, type Scroll } from './scroll';

/** The alphabet whose glyph bounds define the ink height, per script. */
const INK_SAMPLE: Record<Locale, string> = {
  he: 'אבגדהוזחטיכלמנסעפצקרשת',
  en: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
};

interface Config {
  readonly service: string;
  readonly locale: Locale;
  readonly fonts: Readonly<Record<'heebo' | 'assistant', string>>;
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
      locale: params.get('locale') === 'en' ? 'en' : 'he',
      fonts: { heebo: params.get('heebo') ?? '', assistant: params.get('assistant') ?? '' },
    },
  };
}

async function loadFonts(fonts: Config['fonts']): Promise<void> {
  const faces = [
    new FontFace(press.fonts.display, `url(${fonts.heebo})`, { weight: '100 900' }),
    new FontFace(press.fonts.body, `url(${fonts.assistant})`, { weight: '200 800' }),
  ];
  for (const face of faces) document.fonts.add(await face.load());
}

/** The frame a viewport is painted as: the largest scale that fits the side limit, on the latent grid. */
function frameOf(width: number, height: number): { scale: number; width: number; height: number } {
  const scale = Math.min(MODEL.maxSide / width, MODEL.maxSide / height);
  const snap = (side: number) =>
    Math.min(
      MODEL.maxSide,
      Math.max(MODEL.minSide, Math.ceil((side * scale) / MODEL.grid) * MODEL.grid)
    );
  return { scale, width: snap(width), height: snap(height) };
}

/** A section's span and digest, from the laid page. */
function sectionsOf(laid: Laid, surfaces: ReadonlyMap<string, Surface>): SectionSpan[] {
  return laid.children.flatMap((child) => {
    const id = child.element.id;
    if (id === undefined) return [];
    const drawn = JSON.stringify(
      [...walkRects(child)].map(([rect, text]) => [
        Math.round(rect.x),
        Math.round(rect.y - child.rect.y),
        Math.round(rect.width),
        Math.round(rect.height),
        text,
      ])
    );
    return [
      {
        id,
        y: child.rect.y,
        height: child.rect.height,
        digest: digest(drawn),
        surface: surfaces.get(id) ?? 'paper',
      },
    ];
  });
}

function* walkRects(laid: Laid): Generator<readonly [Rect, string]> {
  yield [
    laid.rect,
    laid.lines?.map((line) => line.runs.map((run) => run.text).join('')).join('\n') ?? '',
  ];
  for (const child of laid.children) yield* walkRects(child);
}

/** The page's place on the noise loop; the field, not the phase, tells frames apart. */
const PAGE_PHASE = 0;

const easeAmount = (current: number, target: number, dtMs: number, timeMs: number) =>
  current + (target - current) * (1 - Math.exp(-dtMs / timeMs));

export async function main(): Promise<void> {
  const { canvas, config } = boot();
  const { locale } = config;
  await loadFonts(config.fonts);
  const browser = browserMeasurer();
  const measurer: Measurer = cached(browser);
  const inkRatio = browser.inkRatio(press.fonts.display, MODEL.weight, INK_SAMPLE[locale]);
  const t: Theme = theme(locale, inkRatio);
  const yoga = await loadYoga();
  let presenter = createPresenter(canvas);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // The page, laid out for the frame.
  let frame = frameOf(1, 1);
  let viewport = { width: 0, height: 0 };
  let laid: Laid | null = null;
  let sections: SectionSpan[] = [];
  let frames: PlannedFrame[] = [];
  let choices: Choice[] = [];
  let generation = 0;
  const input: HomeInput = { locale };

  // Keyframes.
  const held = new Map<string, { held: Held; frame: PlannedFrame; since: number }>();
  const orders = new Map<string, { frame: PlannedFrame; generation: number }>();
  let preparing = false;
  let lost = false;

  // Where the reader is, what they point at.
  let scroll: Scroll = AT_REST;
  let scrollDirection: 1 | -1 = 1;
  let scrolledAt = 0;
  let urlWritten = true;
  let pointer: { x: number; y: number } | null = null;
  let focus: string | null = null;
  let pressing: { id: number; choice: Choice | null; y: number; scrolled: boolean } | null = null;
  const lift = { box: null as Rect | null, amount: 0, target: 0 };

  const toModel = (css: number) => css * frame.scale;
  const max = () => scrollMax(laid?.rect.height ?? 0, frame.height);
  const deadlineMs = () =>
    MODEL.msPerPixel * frame.width * frame.height * RUNTIME.model.deadlineHeadroom +
    RUNTIME.model.transferMs;

  /** The page again, for the frame; unchanged sections keep their keys and keyframes. */
  const compose = () => {
    generation += 1;
    const page = homePage(t, { width: frame.width, height: frame.height }, input);
    laid = layout(page.root, { width: frame.width, direction: t.direction }, yoga, measurer);
    sections = sectionsOf(laid, page.surfaces);
    frames = planFrames(
      sections,
      { width: frame.width, height: frame.height },
      `${locale}:v${RUNTIME.version}`,
      MODEL.grid
    );
    choices = choicesOf(laid, toModel(RUNTIME.input.hitMinCss));
    const live = new Set(frames.map(({ key }) => key));
    for (const [key, entry] of held) {
      if (!live.has(key)) {
        presenter.release(entry.held);
        held.delete(key);
      }
    }
    scroll = scrollTo(scroll, scroll.target, max());
    pump();
  };

  // Keyframes: the frames under the viewport first, then ahead, then behind.
  const channel = openFrameChannel({
    url: config.service,
    onIdle: () => {
      pump();
    },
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
          evictFor(order.frame);
          const slot = presenter.upload(bitmap);
          bitmap.close();
          if (slot) {
            // The rate is measured from the first keyframe on: boot's layout is not a frame gap.
            if (held.size === 0) stats.worstGapMs = 0;
            held.set(scene, { held: slot, frame: order.frame, since: performance.now() });
          }
          pump();
        })
        .catch(() => orders.delete(scene));
    },
  });

  /** Frees the held frame farthest from the viewport when no layer is free for `incoming`. */
  function evictFor(incoming: PlannedFrame) {
    if (held.size < RUNTIME.present.layers) return;
    const centre = scroll.y + frame.height / 2;
    const distance = (f: PlannedFrame) => Math.abs((f.clip.top + f.clip.bottom) / 2 - centre);
    const farthest = [...held.entries()]
      .filter(([, entry]) => distance(entry.frame) > distance(incoming))
      .sort((a, b) => distance(b[1].frame) - distance(a[1].frame))[0];
    if (!farthest) return;
    presenter.release(farthest[1].held);
    held.delete(farthest[0]);
  }

  async function guidePng(planned: PlannedFrame): Promise<Uint8Array> {
    if (!laid) throw new Error('no page');
    const sheet = new OffscreenCanvas(planned.rect.width, planned.rect.height);
    const context = sheet.getContext('2d');
    if (!context) throw new Error('2D canvas is unavailable');
    drawGuide(context, laid, planned.rect, { measurer, direction: t.direction, zoom: t.zoom });
    const blob = await sheet.convertToBlob({ type: 'image/png' });
    return new Uint8Array(await blob.arrayBuffer());
  }

  function pump() {
    if (preparing || lost || !laid || !channel.idle()) return;
    const next = wanted(frames, scroll.y, frame.height, scrollDirection).find(
      (candidate) => !held.has(candidate.key) && !orders.has(candidate.key)
    );
    if (!next) return;
    const order = { frame: next, generation };
    orders.set(next.key, order);
    preparing = true;
    void guidePng(next)
      .then((png) => {
        if (order.generation !== generation) {
          orders.delete(next.key);
          return;
        }
        channel.send({
          scene: next.key,
          style: rendererStyle(next.surface),
          size: [next.rect.width, next.rect.height],
          offset: [next.rect.x, next.rect.y],
          // One phase for the whole page: frames of one material share the noise field.
          phase: PAGE_PHASE,
          png,
          deadlineMs: deadlineMs(),
        });
      })
      .catch(() => orders.delete(next.key))
      .finally(() => {
        preparing = false;
        pump();
      });
  }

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
    frame = frameOf(width, height);
    presenter.allocate(frame.width, frame.height);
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
    presenter.allocate(frame.width, frame.height);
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
    const point = documentPoint(css);
    return choiceAt(choices, point.x, point.y);
  };
  const activate = (choice: Choice) => {
    const { target } = choice;
    if (target.kind === 'leaves') {
      window.location.assign(localePath(locale, `/${target.path}`));
      return;
    }
    if (target.kind === 'opens') {
      const section = sections.find(({ id }) => id === target.section);
      if (section) {
        scroll = scrollTo(scroll, section.y, max());
        writeUrl('push');
      }
    }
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
    const page = frame.height * RUNTIME.input.pageShare;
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
        const next = nextChoice(choices, focus, event.shiftKey ? -1 : 1);
        focus = next?.id ?? null;
        if (
          next &&
          (next.rect.y < scroll.target ||
            next.rect.y + next.rect.height > scroll.target + frame.height)
        ) {
          scroll = scrollTo(scroll, next.rect.y - frame.height / 2 + next.rect.height / 2, max());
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

  // The frame loop: settle the scroll and the lift, pick the frames on screen, draw.
  const stats = { frames: 0, worstGapMs: 0, last: 0, keyframes: 0, scrollY: 0, sections: 0 };
  (globalThis as { __rtd?: typeof stats }).__rtd = stats;
  const tick = (now: number) => {
    requestAnimationFrame(tick);
    if (stats.last) stats.worstGapMs = Math.max(stats.worstGapMs, now - stats.last);
    const dt = stats.last ? now - stats.last : 0;
    stats.last = now;
    stats.frames += 1;
    if (lost || !laid) return;

    scroll = settle(scroll, dt, RUNTIME.input.scrollMs, reducedMotion.matches);
    if (!urlWritten && now - scrolledAt > RUNTIME.input.urlIdleMs) {
      urlWritten = true;
      writeUrl('replace');
    }
    if (Math.abs(scroll.target - scroll.y) > 0 && held.size < frames.length) pump();

    const hovered = choiceUnder(pointer);
    const focused = focus === null ? null : (choices.find(({ id }) => id === focus) ?? null);
    const target = hovered ?? focused;
    canvas.style.cursor = hovered ? 'pointer' : 'default';
    if (target) {
      lift.box = target.rect;
      lift.target =
        pressing?.choice?.id === target.id ? RUNTIME.present.press : RUNTIME.present.lift;
    } else lift.target = 0;
    lift.amount = reducedMotion.matches
      ? lift.target
      : easeAmount(lift.amount, lift.target, dt, RUNTIME.present.liftMs);

    const top = scroll.y;
    const bottom = top + frame.height;
    const shown: Shown[] = [];
    for (const entry of held.values()) {
      const { clip, rect } = entry.frame;
      if (clip.bottom <= top || clip.top >= bottom) continue;
      const age = now - entry.since;
      const weight = reducedMotion.matches ? 1 : Math.min(1, age / RUNTIME.present.crossfadeMs);
      shown.push({ held: entry.held, rect, clip, weight });
    }
    stats.keyframes = held.size;
    stats.scrollY = scroll.y;
    stats.sections = sections.length;
    presenter.draw({
      scroll: { x: 0, y: scroll.y },
      viewport: { width: frame.width, height: frame.height },
      frames: shown,
      lift: lift.box && lift.amount !== 0 ? { box: lift.box, amount: lift.amount } : null,
    });
  };
  requestAnimationFrame(tick);
}
