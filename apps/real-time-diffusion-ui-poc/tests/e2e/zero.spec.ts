/**
 * The canvas homepage's browser acceptance (docs/REAL_TIME_DIFFUSION_UI.md
 * §1, §10): A1 the DOM census, A2 model pixels only (a checkerboard of marker
 * keyframes from a stand-in service), A3 the rate under a scroll-and-point
 * workload while keyframes arrive, A4 scroll, keys, history and reload, A6
 * the choices against the box tree and the smallest hit target, A8 the look
 * in the URL and in every key, chosen and folded at the style control, A9 a
 * look drifts once the plan is held - successors land at a stepped phase and
 * the rate holds - and the plain look, a hidden page and reduced motion do not,
 * A10 a choice pointed at past the dwell has its hover painted as a sibling
 * keyframe of the frames it crosses, shown over them and left at once, A16 a
 * choice answers the pointer within a frame (docs/RTD_ANIMATION.md §7), A17
 * a section entering the view reveals its rows once (the same §7), A11
 * the nav dock stands over the locality desk and not over the opening, its
 * choices there only while it stands, A7 the section census of the readable
 * page against the canvas's plan (§13.10).
 *
 * A1, A2, A6 and A7 need no model; A3 and A4 need keyframes, so they run only
 * where the diffusion service (ZERO_DOM_DIFFUSION_URL) answers its health
 * check - a missing service measures the environment, not the surface.
 */

import fs from 'node:fs/promises';
import { test, expect, type Page } from '@playwright/test';
import { packMessage } from '@sync/civic/living-consensus/frame-protocol';
import { PRESS_INKS, PRESS_SNAP_MS } from '../fixtures/press';
import { TOWN } from '../fixtures/towns';
import { WebSocketServer } from 'ws';
import { shadowAt, type HandoffPose, type HandoffScene } from '../../src/engine/motion/handoff';
import { RUNTIME } from '../../src/runtime/limits';
import { PARITY } from '../../src/tokens/parity';
import { DESK_TABS } from '@sync/civic/press/home-sections';
import { LEDGER_METRICS } from '@sync/civic/press/field';

const SERVICE = process.env.ZERO_DOM_DIFFUSION_URL ?? '';
/** A3: at least 25 presented frames per second, no gap over 40 ms. */
const MIN_FPS = 25;
const MAX_GAP_MS = 40;
/** A keyframe's arrival: the service's deadline many times over, cold start included. */
const KEYFRAME_MS = 40_000;
/** The rate workload, sampled over this long. */
const WORKLOAD_MS = 8_000;
/** A day: the clock step A14 takes, past every "closes in N days". */
const DAY_MS = 24 * 60 * 60 * 1000;
/** The nav dock's slide (press.motion.durationRevealMs): waited out before its links are pointed at. */
const MOTION_REVEAL_MS = 320;

interface Choice {
  readonly id: string;
  readonly target: { readonly kind: string; readonly path?: string };
  readonly space: 'document' | 'viewport';
  readonly rect: { x: number; y: number; width: number; height: number };
  readonly hit: { x: number; y: number; width: number; height: number };
  readonly states: { readonly hover?: object } | null;
}

interface Stats {
  readonly frames: number;
  readonly worstGapMs: number;
  /** Where the worst gap fell: the clock and the keyframes held. */
  readonly gapAt: string;
  readonly keyframes: number;
  readonly planned: number;
  readonly scrollY: number;
  readonly scale: number;
  readonly choices: readonly Choice[];
  readonly documentHeight: number;
  /** The viewport's height on the latent grid, model px. */
  readonly gridHeight: number;
  readonly plan: readonly {
    key: string;
    column: number;
    row: number;
    left: number;
    right: number;
    y: number;
    height: number;
    top: number;
    bottom: number;
  }[];
  readonly reading: number;
  readonly sections: number;
  /** The data store's clock: what time left is printed against. */
  readonly clock: number;
  /** The look the page is in, and the overlay roots planned. */
  readonly look: string;
  readonly overlays: number;
  /** The page's noise phase, turns, and the successors drift has landed. */
  readonly phase: number;
  readonly drifted: number;
  /** The choice whose hover is painted, and the hover variants held. */
  readonly hover: string | null;
  readonly painted: { readonly id: string; readonly state: 'hover' | 'focus' } | null;
  readonly focus: string | null;
  readonly focusVisible: boolean;
  readonly variants: number;
  /** The poses showing, ranked: each choice's move and the palette it shows in. */
  readonly poses: readonly {
    readonly id: string;
    readonly x: number;
    readonly y: number;
    readonly scale: number;
    readonly opacity: number;
    readonly back: Rgb;
    readonly fore: Rgb;
  }[];
  /** The entrances: each host, its rows, and the hosts seen - when each played. */
  readonly entrances: {
    readonly hosts: readonly EntranceHost[];
    readonly seen: Readonly<Record<string, number>>;
    /** The before frames held, and the rows showing over theirs rather than the paper. */
    readonly befores: number;
    readonly underlaid: readonly string[];
  };
  /**
   * Presence: the boxes keyed by a face, the old faces leaving, the
   * paintings pinned under them, the before frames standing in a face's
   * place, the sections whose new face is arriving, the exits ended.
   */
  readonly presence: {
    readonly faces: readonly {
      readonly id: string;
      readonly section: string;
      readonly face: string;
      readonly left: number;
      readonly right: number;
      readonly top: number;
      readonly bottom: number;
      readonly exitY: number;
      readonly underlaid: boolean;
    }[];
    readonly leaving: readonly {
      readonly id: string;
      readonly face: string;
      readonly since: number;
      readonly end: number;
      readonly underlaid: boolean;
    }[];
    readonly pinned: readonly string[];
    readonly promoted: readonly string[];
    readonly arriving: readonly string[];
    readonly ended: number;
  };
  /** Whether the nav dock stands over the page. */
  readonly dock: 'hidden' | 'shown';
  /**
   * The ambient loops drawn this frame: each one's centre and radii (model
   * px, in its space), its weight, its loop's values, and its palette map.
   */
  /** Loops in view past the presenter's block, undrawn. */
  readonly loopsDropped: number;
  /** The fades drawn into the presenter's map, and the rects past its table. */
  readonly fades: {
    readonly cell: number;
    readonly cells: readonly {
      readonly rect: { x: number; y: number; width: number; height: number };
      readonly alpha: number;
      readonly entry: number;
      readonly sheer: number;
    }[];
    readonly entries: readonly {
      readonly map: { readonly m: readonly number[]; readonly b: readonly number[] };
      readonly paper: readonly [number, number, number];
    }[];
    readonly sheers: readonly {
      readonly rect: { x: number; y: number; width: number; height: number };
      readonly alpha: number;
      readonly feather: { readonly x: number; readonly y: number };
    }[];
    readonly labels: readonly {
      readonly entry: number;
      readonly glyph: { readonly strokes: readonly { group: number; opacity: number }[] };
    }[];
    readonly gate: { readonly from: number; readonly to: number };
  } | null;
  readonly fadesDropped: number;
  /** Each fade entry's factor this frame: its animated fades' values. */
  readonly fadePulse: readonly number[];
  /** Each labelled glyph's id and its groups' phases this frame (below nought: each stroke's own opacity). */
  readonly labelIds: readonly string[];
  readonly labelPhase: readonly (readonly number[])[];
  readonly loops: readonly {
    readonly id: string;
    readonly x: number;
    readonly y: number;
    readonly inner: number;
    readonly outer: number;
    readonly weight: number;
    readonly values: { readonly spread: number; readonly scale: number; readonly alpha: number };
    readonly map: { readonly m: readonly number[]; readonly b: readonly number[] };
    /** The sheer it lies under, by index in the fades' (0 none). */
    readonly sheer: number;
  }[];
  /** The handoff's stage: its section, what it declares, where the site layer starts, its bare strip. */
  readonly stage: {
    readonly id: string;
    readonly spec: {
      readonly scrubMs: number;
      readonly scaleFrom: number;
      readonly shadowFrom: { readonly y: number; readonly blur: number; readonly alpha: number };
      readonly shadowTo: { readonly y: number; readonly blur: number; readonly alpha: number };
      readonly shade: string;
    };
    readonly top: number;
    readonly siteTop: number;
    readonly bare: { readonly above: number; readonly below: number };
  } | null;
  /** The handoff while it is drawn: progress, the scrub's, the stage's lag, the layer's scale and shadow. */
  readonly handoff: {
    readonly progress: number;
    readonly shown: number;
    readonly lag: number;
    readonly scale: number;
    readonly pivotY: number;
    readonly shadow: { readonly offset: number; readonly sigma: number; readonly alpha: number };
  } | null;
  /** Layers the presenter holds; keyframes it could not hold on arrival; joins cut through a crossing. */
  readonly layers: number;
  readonly dropped: number;
  readonly hardJoins: number;
  /** Damage: patches landed, paintings re-keyed untouched, patched frames painted whole since, and each new frame's repair. */
  readonly patched: number;
  readonly rekeyed: number;
  readonly converged: number;
  readonly damage: readonly { readonly key: string; readonly outcome: string }[];
}

interface EntranceHost {
  readonly id: string;
  readonly top: number;
  readonly bottom: number;
  readonly threshold: number;
  readonly ms: number;
  readonly rise: number;
  readonly rows: readonly {
    readonly id: string;
    readonly left: number;
    readonly right: number;
    readonly top: number;
    readonly bottom: number;
    readonly delayMs: number;
    readonly fades: boolean;
  }[];
}

const stats = (page: Page) => page.evaluate(() => (globalThis as { __rtd?: Stats }).__rtd ?? null);

/** Every element and text node the document holds, by tag. */
const census = (page: Page) =>
  page.evaluate(() => {
    const walker = document.createTreeWalker(document, NodeFilter.SHOW_TEXT);
    let texts = 0;
    while (walker.nextNode()) texts += 1;
    const elements = [...document.querySelectorAll('*')];
    return {
      tags: elements.map((element) => element.tagName),
      texts,
      shadows: elements.filter((element) => element.shadowRoot).length,
      headChildren: document.head.childElementCount,
      bodyChildren: [...document.body.children].map((element) => element.tagName),
    };
  });

const expectCensus = async (page: Page) => {
  expect(await census(page)).toEqual({
    tags: ['HTML', 'HEAD', 'BODY', 'CANVAS'],
    texts: 0,
    shadows: 0,
    headChildren: 0,
    bodyChildren: ['CANVAS'],
  });
};

/** Waits until the presenter holds `count` keyframes. */
const keyframes = (page: Page, count: number) =>
  page.waitForFunction(
    (wanted) => ((globalThis as { __rtd?: Stats }).__rtd?.keyframes ?? 0) >= wanted,
    count,
    { timeout: KEYFRAME_MS }
  );

/**
 * Waits until the desks' reads have landed and the whole plan, with the
 * overlays, is held - or every layer is, a layer spare, less those the
 * before frames of an entrance near the view hold.
 */
const allFrames = (page: Page) =>
  page.waitForFunction(
    () => {
      const rtd = (globalThis as { __rtd?: Stats }).__rtd;
      return (
        rtd?.reading === 0 &&
        rtd.planned > 0 &&
        rtd.keyframes >=
          Math.min(rtd.planned + rtd.overlays, rtd.layers - 1 - rtd.entrances.befores)
      );
    },
    undefined,
    { timeout: KEYFRAME_MS * 3 }
  );

/**
 * Wheels the document to a model-px position. A synthesized wheel reaches
 * Chrome scaled (deltaY doubled on macOS), so the ratio is measured from a
 * first turn rather than assumed.
 */
const wheelTo = async (page: Page, targetY: number) => {
  const PROBE = 100;
  const from = (await stats(page))!.scrollY;
  await page.mouse.wheel(0, PROBE);
  await rested(page);
  const moved = (await stats(page))!.scrollY - from;
  const perCss = moved > 0 ? moved / PROBE : 1;
  const remaining = targetY - (from + moved);
  await page.mouse.wheel(0, remaining / perCss);
  await rested(page);
};

/** Waits for the scroll to come to rest and the URL to follow it. */
const rested = async (page: Page) => {
  // A fresh watch: the last rest must not count as this one.
  await page.evaluate(() => {
    (globalThis as { __restY?: number | undefined }).__restY = undefined;
  });
  await page.waitForFunction(
    () => {
      const rtd = (globalThis as { __rtd?: Stats }).__rtd;
      const held = globalThis as { __restY?: number | undefined };
      const same = rtd !== undefined && held.__restY === rtd.scrollY;
      held.__restY = rtd?.scrollY;
      return same;
    },
    undefined,
    { polling: RUNTIME.input.scrollMs, timeout: KEYFRAME_MS }
  );
  await page.waitForTimeout(RUNTIME.input.urlIdleMs * 2);
};

const settled = (page: Page) =>
  page.waitForFunction(
    () => {
      const rtd = (globalThis as { __rtd?: Stats }).__rtd;
      return Boolean(rtd);
    },
    undefined,
    { timeout: KEYFRAME_MS }
  );

/** The page composed and its data read: nothing in flight. */
const dataRead = (page: Page) =>
  page.waitForFunction(
    () => {
      const rtd = (globalThis as { __rtd?: Stats }).__rtd;
      return rtd !== undefined && rtd.sections > 0 && rtd.reading === 0;
    },
    undefined,
    { timeout: KEYFRAME_MS }
  );

/**
 * A7: the readable page's section census - each marked root's flow extent
 * (its top to the next root's; the opening's stage is two viewports with the
 * next section pulled up one) - and the desk tab the site has active.
 */
const siteCensus = (page: Page) =>
  page.evaluate((tabs) => {
    const roots = [...document.querySelectorAll<HTMLElement>('[data-section]')].filter(
      (root) => root.closest('[inert]') === null
    );
    const tops = roots.map((root) => root.getBoundingClientRect().top + scrollY);
    const block = roots.find((root) => root.dataset.section === tabs.block);
    const national = block?.querySelector<HTMLElement>(`[data-section="${tabs.panels.national}"]`);
    const activeDesk = national?.inert === false ? tabs.panels.national : tabs.panels.local;
    // The last root (the colophon, a footer) is its own height: the document's tail below it is the page's, not a section's.
    const own = (root: HTMLElement) => root.getBoundingClientRect().height;
    return {
      activeDesk,
      sections: roots.map((root, index) => ({
        id: root.dataset.section ?? '',
        top: tops[index]!,
        height: index + 1 < tops.length ? tops[index + 1]! - tops[index]! : own(root),
      })),
    };
  }, DESK_TABS);

/** A7: the canvas's census from its plan - each section's band, the union of its frames' clips, CSS px. */
const canvasCensus = (rtd: Stats) => {
  const bands = new Map<string, { top: number; bottom: number }>();
  for (const frame of rtd.plan) {
    const id = frame.key.slice(0, frame.key.indexOf('#'));
    const band = bands.get(id) ?? { top: Infinity, bottom: -Infinity };
    bands.set(id, {
      top: Math.min(band.top, frame.top),
      bottom: Math.max(band.bottom, frame.bottom),
    });
  }
  return [...bands]
    .map(([id, band]) => ({
      id,
      top: band.top * rtd.scale,
      height: (band.bottom - band.top) * rtd.scale,
    }))
    .sort((a, b) => a.top - b.top);
};

type Rgb = readonly [number, number, number];

/** A2's markers: even frames of the plan in one colour, odd in another - a checkerboard down the page. */
const MARKERS: readonly [Rgb, Rgb] = [
  [214, 48, 40],
  [36, 72, 212],
];
/** A19's third marker: every patch, so its blend over the frame's marker is read off the screen. */
const PATCH_MARKER: Rgb = [40, 176, 72];
/** A20's markers: every before frame, and the locality desk's frames once its face has changed. */
const BEFORE_MARKER: Rgb = [232, 184, 32];
const FACE_MARKER: Rgb = [128, 48, 176];

/** One flat keyframe of `size`, encoded as the service encodes its frames. */
const paint = async (helper: Page, rgb: Rgb, size: readonly [number, number]) =>
  Uint8Array.from(
    await helper.evaluate(
      async ({ rgb: [r, g, b], size: [width, height] }) => {
        const canvas = new OffscreenCanvas(width, height);
        const context = canvas.getContext('2d');
        if (!context) throw new Error('2D canvas is unavailable');
        context.fillStyle = `rgb(${r} ${g} ${b})`;
        context.fillRect(0, 0, width, height);
        const blob = await canvas.convertToBlob({ type: 'image/jpeg' });
        return [...new Uint8Array(await blob.arrayBuffer())];
      },
      { rgb, size }
    )
  );

/** A render request as the stand-in reads it. */
interface RenderHeader {
  readonly type: string;
  readonly revision: number;
  readonly scene: string;
  readonly size: readonly [number, number];
  readonly offset?: readonly [number, number];
  readonly phase?: number;
}

/**
 * A stand-in for the service, a real socket server (the painter's socket
 * opens in a worker, past the page's routing), which the document names as
 * its service and lets the page reach: each render request is answered with
 * the keyframe `answer` paints for it.
 */
async function standIn(
  page: Page,
  answer: (header: RenderHeader) => Promise<Uint8Array>
): Promise<{ readonly sent: () => number; readonly close: () => void }> {
  let sent = 0;
  let closed = false;
  const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await new Promise<void>((resolve) => server.once('listening', resolve));
  server.on('connection', (socket) => {
    socket.on('message', (message: Buffer | ArrayBuffer | Buffer[]) => {
      const bytes = Buffer.isBuffer(message)
        ? message
        : Array.isArray(message)
          ? Buffer.concat(message)
          : Buffer.from(message);
      const length = bytes.readUInt32BE(0);
      const header = JSON.parse(bytes.subarray(4, 4 + length).toString('utf8')) as RenderHeader;
      if (header.type !== 'render') return;
      void answer(header)
        .then((jpeg) => {
          sent += 1;
          socket.send(
            Buffer.from(
              packMessage({ type: 'frame', revision: header.revision, latencyMs: 0 }, jpeg)
            )
          );
        })
        .catch((error: unknown) => {
          // A request the page makes as the test ends is answered by no one.
          if (!closed) throw error;
        });
    });
  });
  const address = server.address();
  const service = typeof address === 'object' && address ? `ws://127.0.0.1:${address.port}/ws` : '';
  await page.route(/\/zero(\?[^/]*)?$/, async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      /service=[^&"]+/,
      `service=${encodeURIComponent(service)}`
    );
    const headers = { ...response.headers() };
    headers['content-security-policy'] = (headers['content-security-policy'] ?? '').replace(
      /connect-src 'self' [^;]+/,
      `connect-src 'self' ${new URL(service).origin}`
    );
    await route.fulfill({ response, body, headers });
  });
  return {
    sent: () => sent,
    close: () => {
      closed = true;
      for (const client of server.clients) client.terminate();
      server.close();
    },
  };
}

interface Reading {
  readonly median: Rgb;
  /** The farthest any pixel strays from the median, in 8-bit levels. */
  readonly spread: number;
  /** The farthest any pixel strays from the mixes of the two markers. */
  readonly offMix: number;
  /** How far the pixels reach along the segment from the first marker to the second. */
  readonly reach: number;
}

/**
 * A7's colour arm: every pixel to its nearest press token, counted only
 * within that token's own reach (half the way to its nearest neighbour
 * token - a grain or an edge between two inks belongs to neither), each
 * cluster's median and its share of the frame.
 */
/** A screenshot's pixels, RGBA row by row. */
const pixelsOf = (helper: Page, png: Buffer) =>
  helper.evaluate(async (b64): Promise<{ width: number; data: number[] }> => {
    const bitmap = await createImageBitmap(
      await (await fetch(`data:image/png;base64,${b64}`)).blob()
    );
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D canvas is unavailable');
    context.drawImage(bitmap, 0, 0);
    return {
      width: bitmap.width,
      data: [...context.getImageData(0, 0, bitmap.width, bitmap.height).data],
    };
  }, png.toString('base64'));

/** Waits out `count` animation frames, the app's tick among them. */
const framesPass = (page: Page, count: number) =>
  page.evaluate(
    (left) =>
      new Promise<void>((resolve) => {
        const step = () => {
          left -= 1;
          if (left <= 0) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    count
  );

/** How many colours a screenshot holds: one where a flat fill stands. */
const coloursOf = (helper: Page, png: Buffer) =>
  helper.evaluate(async (b64): Promise<number> => {
    const bitmap = await createImageBitmap(
      await (await fetch(`data:image/png;base64,${b64}`)).blob()
    );
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D canvas is unavailable');
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const colours = new Set<number>();
    for (let i = 0; i < data.length; i += 4) {
      colours.add(((data[i] ?? 0) << 16) | ((data[i + 1] ?? 0) << 8) | (data[i + 2] ?? 0));
    }
    return colours.size;
  }, png.toString('base64'));

const inksOf = (helper: Page, png: Buffer, tokens: readonly Rgb[]) =>
  helper.evaluate(
    async ({ b64, tokens }): Promise<{ median: Rgb; share: number }[]> => {
      const bitmap = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${b64}`)).blob()
      );
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('2D canvas is unavailable');
      context.drawImage(bitmap, 0, 0);
      const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
      const histograms = tokens.map(() => [0, 1, 2].map(() => new Array<number>(256).fill(0)));
      const counts = tokens.map(() => 0);
      const apart = (p: readonly number[], q: readonly number[]) =>
        ((p[0] ?? 0) - (q[0] ?? 0)) ** 2 +
        ((p[1] ?? 0) - (q[1] ?? 0)) ** 2 +
        ((p[2] ?? 0) - (q[2] ?? 0)) ** 2;
      const reach = tokens.map(
        (token, at) =>
          Math.min(
            ...tokens.filter((_, other) => other !== at).map((other) => apart(token, other))
          ) / 4
      );
      for (let i = 0; i < data.length; i += 4) {
        const pixel = [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0];
        const [r, g, b] = pixel as [number, number, number];
        let nearest = 0;
        let best = Infinity;
        tokens.forEach((token, at) => {
          const d = apart(pixel, token);
          if (d < best) {
            best = d;
            nearest = at;
          }
        });
        if (best > (reach[nearest] ?? 0)) continue;
        counts[nearest] = (counts[nearest] ?? 0) + 1;
        const cluster = histograms[nearest] ?? [];
        [r, g, b].forEach((level, channel) => {
          const histogram = cluster[channel] ?? [];
          histogram[level] = (histogram[level] ?? 0) + 1;
        });
      }
      const pixels = data.length / 4;
      return tokens.map((_, at) => {
        const half = (counts[at] ?? 0) / 2;
        const median = histograms[at]!.map((histogram) => {
          let seen = 0;
          const level = histogram.findIndex((count) => (seen += count) >= half);
          return level < 0 ? 0 : level;
        }) as unknown as Rgb;
        return { median, share: (counts[at] ?? 0) / pixels };
      });
    },
    { b64: png.toString('base64'), tokens }
  );

/** A press colour token as levels. */
/**
 * A18: how far each row of `shaded` is mixed toward `shade` from `plain`, the
 * same pixels without the shadow - per pixel the share t in
 * shaded = plain + t (shade - plain), each row's median over the pixels far
 * enough from the shade to say.
 */
const shareToward = (helper: Page, plain: Buffer, shaded: Buffer, shade: Rgb) =>
  helper.evaluate(
    async ({ a, b, shade }): Promise<number[]> => {
      const pixels = async (b64: string) => {
        const bitmap = await createImageBitmap(
          await (await fetch(`data:image/png;base64,${b64}`)).blob()
        );
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = canvas.getContext('2d');
        if (!context) throw new Error('2D canvas is unavailable');
        context.drawImage(bitmap, 0, 0);
        return context.getImageData(0, 0, bitmap.width, bitmap.height);
      };
      const [from, to] = await Promise.all([pixels(a), pixels(b)]);
      const rows: number[] = [];
      for (let y = 0; y < from.height; y += 1) {
        const shares: number[] = [];
        for (let x = 0; x < from.width; x += 1) {
          const i = (y * from.width + x) * 4;
          const away = [0, 1, 2].map((c) => (shade[c] ?? 0) - (from.data[i + c] ?? 0));
          const reach = away.reduce((sum, d) => sum + d * d, 0);
          // A pixel near the shade's own colour cannot say how far it moved toward it.
          if (reach < 64 * 64) continue;
          const moved = [0, 1, 2].map((c) => (to.data[i + c] ?? 0) - (from.data[i + c] ?? 0));
          shares.push(moved.reduce((sum, d, c) => sum + d * (away[c] ?? 0), 0) / reach);
        }
        shares.sort((p, q) => p - q);
        rows.push(shares[Math.floor(shares.length / 2)] ?? NaN);
      }
      return rows;
    },
    { a: plain.toString('base64'), b: shaded.toString('base64'), shade }
  );

const hexRgb = (hex: string): Rgb =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)) as unknown as Rgb;

/** Every pixel of a screenshot, read in a blank page, with no image library. */
const read = (helper: Page, png: Buffer, between: readonly [Rgb, Rgb]) =>
  helper.evaluate(
    async ({ b64, between: [a, b] }): Promise<Reading> => {
      const bitmap = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${b64}`)).blob()
      );
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('2D canvas is unavailable');
      context.drawImage(bitmap, 0, 0);
      const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
      const histograms = [0, 1, 2].map(() => new Array<number>(256).fill(0));
      const at = (i: number) => data[i] ?? 0;
      for (let i = 0; i < data.length; i += 4) {
        for (let c = 0; c < 3; c += 1) {
          const histogram = histograms[c] ?? [];
          histogram[at(i + c)] = (histogram[at(i + c)] ?? 0) + 1;
        }
      }
      const half = data.length / 8;
      const median = histograms.map((histogram) => {
        let seen = 0;
        return histogram.findIndex((count) => (seen += count) >= half);
      }) as unknown as Rgb;
      const distance = (p: Rgb, q: Rgb) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      const ab = [0, 1, 2].map((c) => (b[c] ?? 0) - (a[c] ?? 0));
      const length = ab.reduce((sum, v) => sum + v * v, 0);
      let spread = 0;
      let offMix = 0;
      let reach = 0;
      for (let i = 0; i < data.length; i += 4) {
        const pixel: Rgb = [at(i), at(i + 1), at(i + 2)];
        spread = Math.max(spread, distance(pixel, median));
        const along = [0, 1, 2].reduce(
          (sum, c) => sum + ((pixel[c] ?? 0) - (a[c] ?? 0)) * (ab[c] ?? 0),
          0
        );
        const t = length ? Math.min(1, Math.max(0, along / length)) : 0;
        reach = Math.max(reach, t);
        offMix = Math.max(
          offMix,
          distance(pixel, [0, 1, 2].map((c) => (a[c] ?? 0) + t * (ab[c] ?? 0)) as unknown as Rgb)
        );
      }
      return { median, spread, offMix, reach };
    },
    { b64: png.toString('base64'), between }
  );

/**
 * Counts every texture upload the page makes, by its source: A2 allows only
 * keyframes, decoded to ImageBitmaps, into the frame array; allocation
 * (`texStorage3D`) carries no pixels.
 */
/**
 * A sheer's share at a document point, by its index in the fades' (0 none):
 * 1 - alpha h v, each ramp rising from its edge over its share of the axis.
 */
const sheerShare = (fades: Stats['fades'], sheer: number, x: number, y: number) => {
  const under = fades?.sheers[sheer - 1];
  if (!under) return 1;
  const { rect, alpha, feather } = under;
  const ramp = (inside: number, span: number) => Math.min(1, Math.max(0, inside / span));
  const h = ramp(Math.min(x - rect.x, rect.x + rect.width - x), feather.x * rect.width);
  const v = ramp(Math.min(y - rect.y, rect.y + rect.height - y), feather.y * rect.height);
  return 1 - alpha * h * v;
};

const countUploads = () => {
  const record = { sources: [] as string[], other: 0 };
  (globalThis as { __uploads?: typeof record }).__uploads = record;
  type Method = (this: unknown, ...args: unknown[]) => unknown;
  const proto = WebGL2RenderingContext.prototype as unknown as Record<string, Method | undefined>;
  const texSubImage3D = proto.texSubImage3D;
  if (!texSubImage3D) return;
  proto.texSubImage3D = function (this: unknown, ...args: unknown[]) {
    const source = args.at(-1);
    record.sources.push(
      typeof source === 'object' && source !== null ? source.constructor.name : typeof source
    );
    return texSubImage3D.apply(this, args);
  };
  for (const name of [
    'texImage2D',
    'texSubImage2D',
    'texImage3D',
    'copyTexImage2D',
    'copyTexSubImage2D',
    'copyTexSubImage3D',
    'compressedTexImage2D',
    'compressedTexSubImage2D',
    'compressedTexImage3D',
    'compressedTexSubImage3D',
  ]) {
    const original = proto[name];
    if (!original) continue;
    proto[name] = function (this: unknown, ...args: unknown[]) {
      record.other += 1;
      return original.apply(this, args);
    };
  }
};

const serviceUp = async () => {
  if (!SERVICE) return false;
  const health = new URL('/health', SERVICE.replace(/^ws/, 'http'));
  const response = await fetch(health).catch(() => null);
  return Boolean(response?.ok);
};

/** A choice's centre on screen, CSS px, given the page's scroll. */
const centreOf = (choice: Choice, rtd: Stats) => ({
  x: (choice.rect.x + choice.rect.width / 2) * rtd.scale,
  y: (choice.rect.y + choice.rect.height / 2 - rtd.scrollY) * rtd.scale,
});

test.describe('the canvas homepage', () => {
  for (const locale of ['', '/en']) {
    test(`A1: the document is html, an empty head and a body holding one canvas (${locale || 'he'})`, async ({
      page,
    }) => {
      const response = await page.goto(`${locale}/zero`);
      expect(response?.headers()['content-security-policy']).toContain("default-src 'none'");
      expect(response?.headers()['x-robots-tag']).toContain('noindex');
      await page.waitForFunction(() => document.querySelector('canvas') !== null);
      await settled(page);
      await expectCensus(page);
    });
  }

  test('A2: nothing before the first keyframe, then only keyframes, joined where the plan says', async ({
    page,
    context,
  }) => {
    test.setTimeout(KEYFRAME_MS * 4);
    const helper = await context.newPage();
    await page.addInitScript(countUploads);
    // The stand-in's first answer waits until the canvas has been read with
    // nothing painted; each answer is a flat marker keyframe, its colour by
    // the frame's row in the document (its origin over its height) - bands
    // down the page, one colour across a row, so the top viewport is one
    // colour and a join down the page is two.
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const service = await standIn(page, async (header) => {
      await held;
      const band = Math.floor((header.offset?.[1] ?? 0) / header.size[1]);
      return paint(helper, MARKERS[band % 2]!, header.size);
    });

    await page.goto('/zero');
    await page.waitForFunction(() => document.querySelector('canvas') !== null);
    await settled(page);
    // The keyframes alone, without the loop layer over them (A21 measures it):
    // a fade acts on whatever stands off the paper, and a flat marker stands
    // off it everywhere; a wash maps whatever lies in its spread.
    await page.evaluate(() => {
      const hook = (
        globalThis as {
          __rtd?: { showFades: (on: boolean) => void; showWashes: (on: boolean) => void };
        }
      ).__rtd!;
      hook.showFades(false);
      hook.showWashes(false);
    });
    await page.waitForTimeout(RUNTIME.present.crossfadeMs * 2);
    // Before the first keyframe the canvas presents nothing: the page is one flat colour.
    expect((await read(helper, await page.screenshot(), MARKERS)).spread).toBe(0);

    release();
    await allFrames(page);
    await page.waitForTimeout(RUNTIME.present.crossfadeMs * 2);
    // The first frame row is its marker, edge to edge, give the JPEG's rounding:
    // a viewport taller than a frame row shows the next row's marker under it.
    const first = (await stats(page))!;
    const rowCss = Math.floor(first.plan[0]!.height * first.scale) - 2;
    const viewport = page.viewportSize()!;
    // Above the reach of the handoff's shadow, which A18 measures: four of its sigmas.
    const shaded = first.handoff
      ? Math.floor(
          (first.handoff.pivotY + first.handoff.shadow.offset - 4 * first.handoff.shadow.sigma) *
            first.scale
        )
      : viewport.height;
    const top = await read(
      helper,
      await page.screenshot({
        clip: {
          x: 0,
          y: 0,
          width: viewport.width,
          height: Math.min(rowCss, viewport.height, shaded),
        },
      }),
      MARKERS
    );
    expect(top.spread).toBeLessThan(8);
    expect(top.reach).toBeLessThan(0.1);

    // Scrolled onto a join of two frames of different markers, every pixel
    // is one marker or the other - or, at the join's edge, the display's
    // resampling between them. The join is past the handoff, which A18 measures.
    const rtd = (await stats(page))!;
    const bandOf = (frame: Stats['plan'][number]) => Math.floor(frame.y / frame.height) % 2;
    const viewportHeight = (page.viewportSize()?.height ?? 0) / rtd.scale;
    const settledFrom = rtd.stage?.siteTop ?? 0;
    const seam = rtd.plan.find(
      (frame, at) =>
        at > 0 &&
        bandOf(frame) !== bandOf(rtd.plan[at - 1]!) &&
        frame.top - viewportHeight / 2 >= settledFrom
    )!;
    await page.mouse.move(720, 450);
    await wheelTo(page, seam.top - viewportHeight / 2);
    expect(Math.abs((await stats(page))!.scrollY - (seam.top - viewportHeight / 2))).toBeLessThan(
      2
    );
    await page.waitForFunction(() => (globalThis as { __rtd?: Stats }).__rtd?.handoff === null);
    const join = await read(helper, await page.screenshot(), MARKERS);
    expect(join.offMix).toBeLessThanOrEqual(top.spread + Math.sqrt(3) + 4);
    expect(join.reach).toBeGreaterThan(0.9);
    expect(join.spread).toBeGreaterThan(top.spread);

    const uploads = await page.evaluate(
      () => (globalThis as { __uploads?: { sources: string[]; other: number } }).__uploads
    );
    expect(uploads?.other).toBe(0);
    expect(uploads?.sources.length).toBeGreaterThan(0);
    expect(uploads?.sources.length).toBeLessThanOrEqual(service.sent());
    expect(new Set(uploads?.sources)).toEqual(new Set(['ImageBitmap']));
    await expectCensus(page);
    service.close();
  });

  test('A19: a changed count repaints as a patch over the painting under it, blended over bare paper, then whole; a reflow sends none', async ({
    page,
    context,
  }) => {
    test.setTimeout(KEYFRAME_MS * 4);
    const helper = await context.newPage();
    await page.addInitScript(countUploads);
    // The stand-in paints each whole frame A2's marker for its row, each
    // patch the third marker, and holds the whole repaint of a patched key
    // until the patch has been read off the screen.
    const requests: RenderHeader[] = [];
    const planSize = (scene: string) => (/@(\d+)x(\d+)/.exec(scene) ?? []).slice(1).map(Number);
    const isPatch = ({ scene, size }: RenderHeader) => {
      const [width, height] = planSize(scene);
      return size[0] !== width || size[1] !== height;
    };
    const position = (scene: string) => scene.slice(0, scene.indexOf('@'));
    const bandMarker = (header: RenderHeader) =>
      MARKERS[Math.floor((header.offset?.[1] ?? 0) / header.size[1]) % 2]!;
    const patchedScenes = new Set<string>();
    let releaseWhole: () => void = () => undefined;
    const wholeHeld = new Promise<void>((resolve) => {
      releaseWhole = resolve;
    });
    const service = await standIn(page, async (header) => {
      requests.push(header);
      if (isPatch(header)) {
        patchedScenes.add(header.scene);
        return paint(helper, PATCH_MARKER, header.size);
      }
      if (patchedScenes.has(header.scene)) await wholeHeld;
      return paint(helper, bandMarker(header), header.size);
    });
    // The desks' ballots, each counted at its source: a stable count, one
    // step up on cue; a summary set out six times over on cue, so the card
    // outgrows its row and the section moves. Read again every two seconds.
    let comments = 100;
    let longer = false;
    const observedAt = new Date(Date.now() - DAY_MS).toISOString();
    await page.route(/\/api\/civic-ballots\?/, async (route) => {
      const response = await route.fetch();
      const body = (await response.json()) as {
        ballots?: {
          summary: string | null;
          source: { url?: string | null } | null;
        }[];
      };
      for (const ballot of body.ballots ?? []) {
        ballot.source = {
          comments,
          reactions: 0,
          posts: 1,
          url: ballot.source?.url ?? null,
          observedAt,
        } as typeof ballot.source;
        if (longer && ballot.summary) ballot.summary = Array(6).fill(ballot.summary).join(' ');
      }
      await route.fulfill({
        response,
        json: body,
        headers: { ...response.headers(), 'cache-control': 'public, max-age=2' },
      });
    });

    // A town whose consensus desk prints: the first active question's.
    const active = (await (
      await page.request.get('/api/votes?status=active&include=options')
    ).json()) as { votes?: readonly { municipality?: string | null }[] };
    const towns = [
      ...new Set((active.votes ?? []).flatMap(({ municipality }) => municipality ?? [])),
    ];
    let desk: Stats['plan'] = [];
    for (const town of towns.slice(0, 5)) {
      await page.goto(`/zero?m=${encodeURIComponent(town)}`);
      await dataRead(page);
      desk = (await stats(page))!.plan.filter(({ key }) => key.startsWith('consensus-desk#'));
      if (desk.length > 0) break;
    }
    test.skip(desk.length === 0, 'no town prints a consensus desk');
    await allFrames(page);
    await page.mouse.move(720, 450);
    await wheelTo(page, desk[0]!.top);
    await page.waitForFunction(
      () => {
        const rtd = (globalThis as { __rtd?: Stats & { heldKeys: () => string[] } }).__rtd;
        if (!rtd) return false;
        const held = new Set(rtd.heldKeys());
        const bottom = rtd.scrollY + rtd.gridHeight;
        return rtd.plan
          .filter(
            ({ key, top: t, bottom: b }) =>
              key.startsWith('consensus-desk#') && b > rtd.scrollY && t < bottom
          )
          .every(({ key }) => held.has(key));
      },
      undefined,
      { timeout: KEYFRAME_MS }
    );

    // One count up: the first requests for the desk are its patches.
    const mark = requests.length;
    comments += 1;
    await expect
      .poll(
        () => requests.slice(mark).some((r) => r.scene.startsWith('consensus-desk#') && isPatch(r)),
        {
          timeout: KEYFRAME_MS,
        }
      )
      .toBe(true);
    const after = requests.slice(mark).filter((r) => r.scene.startsWith('consensus-desk#'));
    expect(isPatch(after[0]!)).toBe(true);
    const patch = after.find(isPatch)!;
    // Over its base - the last whole painting at its place - on the grid, inside it, at its phase.
    const base = requests
      .slice(0, mark)
      .filter((r) => !isPatch(r) && position(r.scene) === position(patch.scene))
      .at(-1)!;
    expect(base).toBeDefined();
    const grid = 8;
    for (const value of [...patch.offset!, ...patch.size]) expect(value % grid).toBe(0);
    for (const axis of [0, 1] as const) {
      expect(patch.offset![axis]).toBeGreaterThanOrEqual(base.offset![axis]);
      expect(patch.offset![axis] + patch.size[axis]).toBeLessThanOrEqual(
        base.offset![axis] + base.size[axis]
      );
    }
    expect(patch.phase).toBe(base.phase);

    // The patch shown: its marker whole a feather inside its rect, the base's
    // outside it, and between them only mixes of the two, ramping monotonely.
    await page.waitForFunction(() => ((globalThis as { __rtd?: Stats }).__rtd?.patched ?? 0) > 0);
    await page.waitForTimeout(RUNTIME.present.crossfadeMs * 2);
    const rtd = (await stats(page))!;
    const frame = rtd.plan.find(({ key }) => key === patch.scene)!;
    const viewport = page.viewportSize()!;
    const css = (x: number, y: number) => ({ x: x * rtd.scale, y: (y - rtd.scrollY) * rtd.scale });
    const feather = RUNTIME.damage.featherPx * rtd.scale;
    const margin = Math.ceil(feather);
    const [px, py] = patch.offset!;
    const [pw, ph] = patch.size;
    const from = css(px, py);
    const to = css(px + pw, py + ph);
    const frameFrom = css(frame.left, Math.max(frame.y, frame.top));
    const frameTo = css(frame.right, Math.min(frame.y + frame.height, frame.bottom));
    const clip = {
      x: Math.ceil(Math.max(0, frameFrom.x, from.x - margin)),
      y: Math.ceil(Math.max(0, frameFrom.y, from.y - margin)),
      right: Math.floor(Math.min(viewport.width, frameTo.x, to.x + margin)),
      bottom: Math.floor(Math.min(viewport.height, frameTo.y, to.y + margin)),
    };
    expect(clip.right - clip.x).toBeGreaterThan(2 * margin);
    expect(clip.bottom - clip.y).toBeGreaterThan(2 * margin);
    const shot = await page.screenshot({
      clip: { x: clip.x, y: clip.y, width: clip.right - clip.x, height: clip.bottom - clip.y },
    });
    const blend = await helper.evaluate(
      async ({ b64, a, b, patchRect, inset }) => {
        const bitmap = await createImageBitmap(
          await (await fetch(`data:image/png;base64,${b64}`)).blob()
        );
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = canvas.getContext('2d');
        if (!context) throw new Error('2D canvas is unavailable');
        context.drawImage(bitmap, 0, 0);
        const { data, width } = context.getImageData(0, 0, bitmap.width, bitmap.height);
        const sx = width / patchRect.clipWidth;
        const ab = [0, 1, 2].map((c) => (b[c] ?? 0) - (a[c] ?? 0));
        const length = ab.reduce((sum, v) => sum + v * v, 0);
        const sample = (x: number, y: number) => {
          const i = (Math.floor(y * sx) * width + Math.floor(x * sx)) * 4;
          const pixel = [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0];
          const t =
            [0, 1, 2].reduce((sum, c) => sum + ((pixel[c] ?? 0) - (a[c] ?? 0)) * (ab[c] ?? 0), 0) /
            length;
          const off = Math.hypot(
            ...[0, 1, 2].map((c) => (pixel[c] ?? 0) - ((a[c] ?? 0) + t * (ab[c] ?? 0)))
          );
          return { t, off };
        };
        let offMix = 0;
        let insideMin = Infinity;
        let outsideMax = -Infinity;
        const { x0, y0, x1, y1 } = patchRect;
        for (let y = 0; y < patchRect.clipHeight; y += 1) {
          for (let x = 0; x < patchRect.clipWidth; x += 1) {
            const { t, off } = sample(x, y);
            offMix = Math.max(offMix, off);
            if (x >= x0 + inset && x < x1 - inset && y >= y0 + inset && y < y1 - inset)
              insideMin = Math.min(insideMin, t);
            if (x < x0 - 1 || x >= x1 + 1 || y < y0 - 1 || y >= y1 + 1)
              outsideMax = Math.max(outsideMax, t);
          }
        }
        // Along the middle row and column, the weight never turns back on the way in or out.
        const turns = (line: number[]) => {
          const peak = line.indexOf(Math.max(...line));
          let worst = 0;
          for (let k = 1; k <= peak; k += 1)
            worst = Math.max(worst, (line[k - 1] ?? 0) - (line[k] ?? 0));
          for (let k = peak + 1; k < line.length; k += 1)
            worst = Math.max(worst, (line[k] ?? 0) - (line[k - 1] ?? 0));
          return worst;
        };
        const midY = Math.floor((Math.max(0, y0) + Math.min(patchRect.clipHeight, y1)) / 2);
        const midX = Math.floor((Math.max(0, x0) + Math.min(patchRect.clipWidth, x1)) / 2);
        const row = Array.from({ length: patchRect.clipWidth }, (_, x) => sample(x, midY).t);
        const column = Array.from({ length: patchRect.clipHeight }, (_, y) => sample(midX, y).t);
        return { offMix, insideMin, outsideMax, turns: Math.max(turns(row), turns(column)) };
      },
      {
        b64: shot.toString('base64'),
        a: bandMarker(base),
        b: PATCH_MARKER,
        inset: Math.ceil(feather) + 1,
        patchRect: {
          x0: from.x - clip.x,
          y0: from.y - clip.y,
          x1: to.x - clip.x,
          y1: to.y - clip.y,
          clipWidth: clip.right - clip.x,
          clipHeight: clip.bottom - clip.y,
        },
      }
    );
    // A JPEG's rounding of a flat marker, and the display's resampling at an edge.
    const tolerance = 0.06;
    expect(blend.offMix).toBeLessThan(12);
    expect(blend.insideMin).toBeGreaterThan(1 - tolerance);
    expect(blend.outsideMax).toBeLessThan(tolerance);
    expect(blend.turns).toBeLessThan(tolerance);

    // Then the key's whole painting lands over it, and no patch marker remains.
    releaseWhole();
    await expect
      .poll(() => requests.some((r) => r.scene === patch.scene && !isPatch(r)), {
        timeout: KEYFRAME_MS,
      })
      .toBe(true);
    await page.waitForFunction(() => ((globalThis as { __rtd?: Stats }).__rtd?.converged ?? 0) > 0);
    await expect
      .poll(
        async () =>
          (
            await read(
              helper,
              await page.screenshot({
                clip: {
                  x: clip.x,
                  y: clip.y,
                  width: clip.right - clip.x,
                  height: clip.bottom - clip.y,
                },
              }),
              [bandMarker(base), PATCH_MARKER]
            )
          ).reach,
        { timeout: KEYFRAME_MS }
      )
      .toBeLessThan(tolerance);

    // The desk's other frames kept their paintings under their new keys: nothing was asked for them.
    const repainted = requests
      .slice(mark)
      .filter((r) => r.scene.startsWith('consensus-desk#'))
      .map((r) => ({ at: position(r.scene), patch: isPatch(r) }));
    const patchedAt = new Set(repainted.filter((r) => r.patch).map((r) => r.at));
    expect(repainted.every((r) => patchedAt.has(r.at))).toBe(true);
    if (desk.length > patchedAt.size) expect((await stats(page))!.rekeyed).toBeGreaterThan(0);

    // A summary that moves the section: the desk repaints whole, no patch sent.
    const moved = requests.length;
    longer = true;
    await expect
      .poll(
        async () =>
          (await stats(page))!.damage.some(
            ({ key, outcome }) => key.startsWith('consensus-desk#') && outcome === 'reflow'
          ),
        { timeout: KEYFRAME_MS }
      )
      .toBe(true);
    await expect
      .poll(() => requests.slice(moved).some((r) => r.scene.startsWith('consensus-desk#')), {
        timeout: KEYFRAME_MS,
      })
      .toBe(true);
    expect(
      requests.slice(moved).filter((r) => r.scene.startsWith('consensus-desk#') && isPatch(r))
    ).toEqual([]);

    const uploads = await page.evaluate(
      () => (globalThis as { __uploads?: { sources: string[]; other: number } }).__uploads
    );
    expect(uploads?.other).toBe(0);
    expect(new Set(uploads?.sources)).toEqual(new Set(['ImageBitmap']));
    expect(uploads?.sources.length).toBeLessThanOrEqual(service.sent());
    expect((await stats(page))!.dropped).toBe(0);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    service.close();
  });

  test('A20: a face leaving moves off over the painting under it, which stands in its place until the new face arrives over it; reduced motion poses none', async ({
    page,
    context,
  }) => {
    test.setTimeout(KEYFRAME_MS * 4);
    const helper = await context.newPage();
    // The stand-in paints each before frame the third marker and the locality
    // desk's frames asked for after the change the fourth; every request made
    // after the change is held until released; any other frame A2's marker
    // for its row.
    const requests: RenderHeader[] = [];
    let mark = Infinity;
    let answeredAfter = 0;
    let release: () => void = () => undefined;
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    const isBefore = ({ scene }: RenderHeader) => scene.includes(':b=');
    const isDesk = ({ scene }: RenderHeader) => scene.startsWith('locality-desk#');
    const restOf = (scene: string) => scene.slice(0, scene.indexOf(':b='));
    const planSize = (scene: string) => (/@(\d+)x(\d+)/.exec(scene) ?? []).slice(1).map(Number);
    const bandMarker = (header: RenderHeader) =>
      MARKERS[Math.floor((header.offset?.[1] ?? 0) / header.size[1]) % 2]!;
    const service = await standIn(page, async (header) => {
      const after = requests.push(header) - 1 >= mark;
      if (after) {
        await released;
        answeredAfter += 1;
      }
      if (isBefore(header)) return paint(helper, BEFORE_MARKER, header.size);
      if (after && isDesk(header)) return paint(helper, FACE_MARKER, header.size);
      return paint(helper, bandMarker(header), header.size);
    });
    const underlaidAll = () =>
      page.waitForFunction(
        () => {
          const rtd = (globalThis as { __rtd?: Stats }).__rtd;
          return (
            rtd !== undefined &&
            rtd.presence.faces.length > 0 &&
            rtd.presence.faces.every(({ underlaid }) => underlaid)
          );
        },
        undefined,
        { timeout: KEYFRAME_MS }
      );

    // The desk on screen, asking; what lies under each face held - each
    // before frame whole, at its rest's phase, asked for after it.
    await page.goto('/zero');
    await dataRead(page);
    await allFrames(page);
    const opening = (await stats(page))!;
    expect(opening.presence.faces.map(({ id, face }) => [id, face])).toEqual([
      ['locality:story', 'ask'],
      ['locality:face', 'ask'],
    ]);
    const card = opening.presence.faces.find(({ id }) => id === 'locality:face')!;
    await page.mouse.move(720, 450);
    await wheelTo(page, Math.max(0, (card.top + card.bottom) / 2 - opening.gridHeight / 2));
    await underlaidAll();
    const befores = requests.filter((r) => isDesk(r) && isBefore(r));
    expect(befores.length).toBeGreaterThan(0);
    for (const before of befores) {
      expect(before.size).toEqual(planSize(before.scene));
      const rest = requests
        .slice(0, requests.indexOf(before))
        .filter(({ scene }) => scene === restOf(before.scene))
        .at(-1);
      expect(rest).toBeDefined();
      expect(before.phase).toBe(rest!.phase);
    }

    // The change: a town picked. Watched in the page, frame by frame: the
    // frame the pointer lifts in, the first each face is posed in, how far
    // the card goes, and whether it read what lies under it throughout.
    const rtd = (await stats(page))!;
    const chip = rtd.choices.find(({ id }) => id === 'locality:town:0')!;
    const chipAt = centreOf(chip, rtd);
    interface Watch {
      up: number;
      card: number;
      story: number;
      lowest: number;
      rise: number;
      underlaid: boolean;
    }
    await page.evaluate(() => {
      const now = () => (globalThis as { __rtd?: Stats }).__rtd!;
      const watch: Watch = { up: -1, card: -1, story: -1, lowest: 1, rise: 0, underlaid: true };
      (globalThis as { __a20?: Watch }).__a20 = watch;
      document.querySelector('canvas')?.addEventListener(
        'pointerup',
        () => {
          watch.up = now().frames;
        },
        { capture: true, once: true }
      );
      const look = () => {
        const at = now();
        const pose = at.poses.find(({ id }) => id === 'locality:face');
        if (pose) {
          if (watch.card < 0) watch.card = at.frames;
          watch.lowest = Math.min(watch.lowest, pose.opacity);
          watch.rise = Math.min(watch.rise, pose.y);
        }
        if (watch.story < 0 && at.poses.some(({ id }) => id === 'locality:story'))
          watch.story = at.frames;
        if (at.presence.leaving.some(({ underlaid }) => !underlaid)) watch.underlaid = false;
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    mark = requests.length;
    await page.mouse.click(chipAt.x, chipAt.y);
    await page.waitForFunction(
      () => ((globalThis as { __rtd?: Stats }).__rtd?.presence.ended ?? 0) >= 2,
      undefined,
      { timeout: KEYFRAME_MS }
    );
    const watched = await page.evaluate(() => (globalThis as { __a20?: Watch }).__a20!);
    // Posed within two frames of the change, before any request made after it was answered.
    expect(watched.up).toBeGreaterThanOrEqual(0);
    expect(watched.card - watched.up).toBeLessThanOrEqual(2);
    expect(watched.story - watched.up).toBeLessThanOrEqual(2);
    expect(answeredAfter).toBe(0);
    // Faded out and risen by its exit, reading the before frame all along.
    expect(watched.underlaid).toBe(true);
    expect(watched.lowest).toBeLessThan(0.15);
    expect(watched.rise).toBeLessThanOrEqual(card.exitY * 0.85);
    expect(watched.rise).toBeGreaterThanOrEqual(card.exitY - 0.5);

    // At its end the before frame stands under its own key, the old rest gone.
    const ended = (await stats(page))!;
    const heldKeys = new Set(
      await page.evaluate(() =>
        (globalThis as { __rtd?: { heldKeys: () => string[] } }).__rtd!.heldKeys()
      )
    );
    expect(ended.presence.pinned).toEqual([]);
    expect(ended.presence.promoted.length).toBeGreaterThan(0);
    for (const key of ended.presence.promoted) {
      expect(key).toContain(':b=');
      expect(heldKeys.has(key)).toBe(true);
      expect(heldKeys.has(restOf(key))).toBe(false);
    }
    // The card as it was, moved with its desk, within the desk as it is now, below the dock.
    const deskOf = (plan: Stats['plan']) =>
      plan.filter(({ key }) => key.startsWith('locality-desk#'));
    const desk = deskOf(ended.plan);
    const deskTop = Math.min(...desk.map(({ top }) => top));
    const deskBottom = Math.max(...desk.map(({ bottom }) => bottom));
    const shift = deskTop - Math.min(...deskOf(rtd.plan).map(({ top }) => top));
    const viewport = page.viewportSize()!;
    const toCss = (y: number) => (y - ended.scrollY) * ended.scale;
    const inset = 4;
    const clip = {
      x: Math.ceil(card.left * ended.scale) + inset,
      y:
        Math.ceil(Math.max(toCss(Math.max(card.top + shift, deskTop)), viewport.height * 0.2)) +
        inset,
      right: Math.floor(card.right * ended.scale) - inset,
      bottom:
        Math.floor(Math.min(toCss(Math.min(card.bottom + shift, deskBottom)), viewport.height)) -
        inset,
    };
    expect(clip.right - clip.x).toBeGreaterThan(40);
    expect(clip.bottom - clip.y).toBeGreaterThan(40);
    const shoot = async () =>
      read(
        helper,
        await page.screenshot({
          clip: { x: clip.x, y: clip.y, width: clip.right - clip.x, height: clip.bottom - clip.y },
        }),
        [BEFORE_MARKER, FACE_MARKER]
      );
    const standing = await shoot();
    expect(standing.spread).toBeLessThan(8);
    expect(standing.reach).toBeLessThan(0.1);
    // While the new frames are held, the new face's choices answer nothing.
    const change = ended.choices.find(({ id }) => id === 'locality:change')!;
    const changeAt = centreOf(change, ended);
    expect(changeAt.y).toBeGreaterThan(0);
    expect(changeAt.y).toBeLessThan(viewport.height);
    await page.mouse.move(changeAt.x, changeAt.y);
    // Past the dwell, which is the snap (MOTION.hoverDwellMs): a reachable choice would be hovered.
    await page.waitForTimeout(PRESS_SNAP_MS * 2);
    expect(await page.evaluate(() => document.querySelector('canvas')?.style.cursor)).toBe(
      'default'
    );
    expect((await stats(page))!.hover).toBeNull();

    // Released: the new face crossfades in over the before frame and ends on it.
    release();
    const mixes: Reading[] = [];
    await expect
      .poll(
        async () => {
          const reading = await shoot();
          mixes.push(reading);
          return reading.reach > 0.9 && reading.spread < 8;
        },
        { timeout: KEYFRAME_MS, intervals: [40] }
      )
      .toBe(true);
    for (const reading of mixes) expect(reading.offMix).toBeLessThan(12);
    // The new rests asked for first; each new before frame after its rest.
    const later = requests.slice(mark).filter(isDesk);
    expect(later.length).toBeGreaterThan(0);
    expect(isBefore(later[0]!)).toBe(false);
    for (const [index, request] of later.entries()) {
      if (!isBefore(request)) continue;
      expect(later.slice(0, index).some(({ scene }) => scene === restOf(request.scene))).toBe(true);
    }

    // Reduced motion: nothing posed, no before frame asked for the desk.
    await page.waitForFunction(
      () => ((globalThis as { __rtd?: Stats }).__rtd?.presence.arriving.length ?? 1) === 0,
      undefined,
      { timeout: KEYFRAME_MS }
    );
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(() => {
      const quiet = { posed: false };
      (globalThis as { __quiet?: typeof quiet }).__quiet = quiet;
      const look = () => {
        const at = (globalThis as { __rtd?: Stats }).__rtd!;
        if (at.poses.some(({ id }) => id.startsWith('locality:story') || id === 'locality:face'))
          quiet.posed = true;
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    const quietMark = requests.length;
    const settled = (await stats(page))!;
    const again = centreOf(settled.choices.find(({ id }) => id === 'locality:change')!, settled);
    await page.mouse.click(again.x, again.y);
    await page.waitForFunction(
      () =>
        (globalThis as { __rtd?: Stats }).__rtd?.presence.faces.find(
          ({ id }) => id === 'locality:face'
        )?.face === 'ask',
      undefined,
      { timeout: KEYFRAME_MS }
    );
    await page.waitForFunction(
      () => {
        const at = (globalThis as { __rtd?: Stats & { heldKeys: () => string[] } }).__rtd;
        if (!at) return false;
        const held = new Set(at.heldKeys());
        const bottom = at.scrollY + at.gridHeight;
        return at.plan
          .filter(
            ({ key, top, bottom: b }) =>
              key.startsWith('locality-desk#') && b > at.scrollY && top < bottom
          )
          .every(({ key }) => held.has(key));
      },
      undefined,
      { timeout: KEYFRAME_MS }
    );
    await page.waitForTimeout(RUNTIME.present.crossfadeMs * 4);
    expect((await stats(page))!.presence.leaving).toEqual([]);
    expect(
      await page.evaluate(() => (globalThis as { __quiet?: { posed: boolean } }).__quiet!.posed)
    ).toBe(false);
    expect(requests.slice(quietMark).filter((r) => isDesk(r) && isBefore(r))).toEqual([]);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    service.close();
  });

  test("A21: the washes - a pulse spreads from each pin head as the site's does at the same time, over the paper and never under the head, each head behind the one before; idle loops ask for nothing; reduced motion holds the halo and shows no pulse", async ({
    page,
    context,
  }) => {
    test.setTimeout(KEYFRAME_MS * 4);
    const helper = await context.newPage();
    // The stand-in paints every frame the paper, which each wash maps toward its tint.
    const paper = hexRgb(PRESS_INKS.paper);
    const service = await standIn(page, (header) => paint(helper, paper, header.size));
    type Loops = Stats['loops'];
    const pin = (ms: number | null) =>
      page.evaluate((at) => {
        (globalThis as { __rtd?: { pinLoops: (ms: number | null) => void } }).__rtd!.pinLoops(at);
      }, ms);
    const pulsesOf = (loops: Loops) => loops.filter(({ id }) => id.startsWith('field:'));
    const loopsAt = async (ms: number | null) => {
      await pin(ms);
      await framesPass(page, 3);
      return (await stats(page))!;
    };

    // The top, every frame held, the pointer never over the page.
    await page.goto('/zero');
    await dataRead(page);
    await allFrames(page);
    const opening = (await stats(page))!;
    expect(opening.dock).toBe('hidden');
    expect(opening.loops.some(({ id }) => id.startsWith('dock:'))).toBe(false);

    // Idle, the loops running: no request, the same layers.
    const sent = service.sent();
    const seen = new Set<string>();
    const idleUntil = Date.now() + 5_000;
    while (Date.now() < idleUntil) {
      for (const { id } of pulsesOf((await stats(page))!.loops)) seen.add(id);
      await page.waitForTimeout(250);
    }
    expect(seen.size).toBeGreaterThan(0);
    expect((await stats(page))!.loopsDropped).toBe(0);
    expect(service.sent()).toBe(sent);
    expect((await stats(page))!.layers).toBe(opening.layers);

    // The site's pulses, paused at a time: where each head is, how far its
    // spread has gone and at what alpha, and its delay.
    const site = await context.newPage();
    await site.goto('/', { waitUntil: 'networkidle' });
    const sitePulses = (ms: number) =>
      site.evaluate((at) => {
        const pulses: {
          box: { left: number; top: number; right: number; bottom: number };
          scale: number;
          spread: number;
          alpha: number;
          delay: number;
        }[] = [];
        for (const animation of document.getAnimations()) {
          if (!(animation instanceof CSSAnimation)) continue;
          if (!animation.animationName.includes('thesis-metric-pulse')) continue;
          const effect = animation.effect;
          if (!(effect instanceof KeyframeEffect) || !(effect.target instanceof HTMLElement))
            continue;
          animation.pause();
          animation.currentTime = at;
          const target = effect.target;
          const shadow = getComputedStyle(target, effect.pseudoElement).boxShadow;
          const channels = (/rgba?\(([^)]*)\)/.exec(shadow)?.[1] ?? '').split(/[\s,/]+/);
          const lengths = shadow.replace(/rgba?\([^)]*\)/, '').match(/-?[\d.]+px/g) ?? [];
          const rect = target.getBoundingClientRect();
          pulses.push({
            box: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom },
            scale: target.offsetWidth > 0 ? rect.width / target.offsetWidth : 1,
            spread: parseFloat(lengths[3] ?? '0'),
            alpha: Number(channels[3] ?? 1),
            delay: Number(effect.getTiming().delay),
          });
        }
        return pulses;
      }, ms);
    await site.waitForFunction(() =>
      document
        .getAnimations()
        .some((a) => a instanceof CSSAnimation && a.animationName.includes('thesis-metric-pulse'))
    );

    // Pinned where every spread is nought, the washes draw nothing: the screen without them.
    const shoot = async () => pixelsOf(helper, await page.screenshot());
    expect(pulsesOf((await loopsAt(0)).loops)).toEqual([]);
    const off = await shoot();
    const level = (shot: { width: number; data: number[] }, x: number, y: number) =>
      [0, 1, 2].map((c) => shot.data[(y * shot.width + x) * 4 + c] ?? 0);
    const predicted = (under: number[], map: Loops[number]['map'], weight: number) =>
      [0, 1, 2].map((row) => {
        const c = under[row]! / 255;
        const mapped = Math.min(
          1,
          Math.max(
            0,
            [0, 1, 2].reduce((sum, k) => sum + (map.m[k * 3 + row]! * under[k]!) / 255, map.b[row]!)
          )
        );
        return (c + (mapped - c) * weight) * 255;
      });
    const within = (a: readonly number[], b: readonly number[], tolerance: number) =>
      a.every((v, i) => Math.abs(v - b[i]!) <= tolerance);

    const readings = new Map<
      number,
      { loops: Loops; site: Awaited<ReturnType<typeof sitePulses>> }
    >();
    let visible = 0;
    const misses: {
      ms: number;
      id: string;
      ray: string;
      d: number;
      inner: number;
      outer: number;
      shown: number[];
      expected: number[];
    }[] = [];
    for (const ms of [700, 830, 1300, 1900]) {
      const at = await loopsAt(ms);
      const pulses = pulsesOf(at.loops);
      expect(pulses.length).toBeGreaterThan(0);
      const onSite = await sitePulses(ms);
      readings.set(ms, { loops: pulses, site: onSite });
      const on = await shoot();
      const s = at.scale;
      for (const pulse of pulses) {
        const cx = pulse.x * s;
        const cy = (pulse.y - at.scrollY) * s;
        // The site's pulse whose element holds the head, at the same time.
        const distance = ({ box }: (typeof onSite)[number]) =>
          Math.hypot(
            Math.max(box.left - cx, 0, cx - box.right),
            Math.max(box.top - cy, 0, cy - box.bottom)
          );
        const twin = [...onSite].sort((a, b) => distance(a) - distance(b))[0];
        expect(twin).toBeDefined();
        expect(distance(twin!)).toBeLessThan(4);
        expect(twin!.delay % 130).toBe(0);
        expect(Math.abs(pulse.values.alpha - twin!.alpha)).toBeLessThanOrEqual(0.01);
        expect(Math.abs(pulse.values.spread * s - twin!.spread * twin!.scale)).toBeLessThanOrEqual(
          0.5
        );

        // Along four rays from the head: the head as it was, the spread mapped, past it as it was.
        const inner = pulse.inner * s;
        const outer = pulse.outer * s;
        const reach = Math.ceil(outer + 4);
        for (const [dx, dy] of [
          [0, -1],
          [0, 1],
          [-1, 0],
          [1, 0],
        ] as const) {
          for (let step = 0; step <= reach; step += 1) {
            const x = Math.floor(cx) + dx * step;
            const y = Math.floor(cy) + dy * step;
            const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
            if (
              pulses.some(
                (other) =>
                  other !== pulse &&
                  Math.hypot(x + 0.5 - other.x * s, y + 0.5 - (other.y - at.scrollY) * s) <=
                    other.outer * s + 1
              )
            )
              continue;
            const under = level(off, x, y);
            const shown = level(on, x, y);
            const band = d > inner + 1 && d < outer - 1;
            if (!band && d >= inner - 1 && d <= outer + 1) continue;
            // Under a sheer, the wash's weight takes its share at the pixel.
            const share = sheerShare(
              at.fades,
              pulse.sheer,
              (x + 0.5) / s,
              (y + 0.5) / s + at.scrollY
            );
            const expected = band ? predicted(under, pulse.map, pulse.weight * share) : under;
            if (!within(shown, expected, 2))
              misses.push({
                ms,
                id: pulse.id,
                ray: `${dx},${dy}`,
                d,
                inner,
                outer,
                shown,
                expected,
              });
            if (band && !within(expected, under, 4)) visible += 1;
          }
        }
      }
    }
    expect(
      misses.map(
        ({ id, ms, ray, d, inner, outer }) =>
          `${id} ${ms} ${ray} d=${d.toFixed(1)} in=${inner.toFixed(1)} out=${outer.toFixed(1)}`
      )
    ).toEqual([]);
    // The washes showed somewhere, or the ray proved nothing.
    expect(visible).toBeGreaterThan(0);
    // Each head 130 ms behind the one before: a head at 830 is where the one before it was at 700.
    const early = readings.get(700)!;
    const late = readings.get(830)!;
    const delayOf = (
      reading: typeof early,
      pulse: Loops[number],
      scale: number,
      scrollY: number
    ) => {
      const cx = pulse.x * scale;
      const cy = (pulse.y - scrollY) * scale;
      return [...reading.site].sort(
        (a, b) =>
          Math.hypot((a.box.left + a.box.right) / 2 - cx, (a.box.top + a.box.bottom) / 2 - cy) -
          Math.hypot((b.box.left + b.box.right) / 2 - cx, (b.box.top + b.box.bottom) / 2 - cy)
      )[0]!.delay;
    };
    let lagged = 0;
    for (const later of late.loops) {
      const delay = delayOf(late, later, opening.scale, opening.scrollY);
      const before = early.loops.find(
        (pulse) => delayOf(early, pulse, opening.scale, opening.scrollY) === delay - 130
      );
      if (!before) continue;
      lagged += 1;
      expect(Math.abs(later.values.alpha - before.values.alpha)).toBeLessThan(1e-6);
    }
    expect(lagged).toBeGreaterThan(0);
    await site.close();

    // Reduced motion: no pulse within two frames of the change.
    await pin(null);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await framesPass(page, 2);
    expect(pulsesOf((await stats(page))!.loops)).toEqual([]);
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    // The map desk: its chosen pin's halo runs, and the dock's live dot pulses only while the dock stands.
    const mapPin = opening.choices.find(({ id }) => id.startsWith('map-desk:pin:'));
    expect(mapPin).toBeDefined();
    await page.mouse.move(4, 4);
    await wheelTo(page, Math.max(0, mapPin!.rect.y - opening.gridHeight / 2));
    const atDesk = await loopsAt(500);
    const haloOf = (loops: Loops) => loops.find(({ id }) => id.endsWith(':halo'));
    const running = haloOf(atDesk.loops);
    expect(running).toBeDefined();
    expect(running!.values.scale).toBeGreaterThan(0.7);
    expect(running!.values.scale).toBeLessThan(1.8);
    expect(running!.values.alpha).toBeGreaterThan(0);
    expect(running!.values.alpha).toBeLessThan(0.7);
    expect(atDesk.loops.some(({ id }) => id === 'dock:live:pulse')).toBe(atDesk.dock === 'shown');
    await pin(null);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await framesPass(page, 2);
    const held = (await stats(page))!.loops;
    expect(held.map(({ id }) => id)).toEqual([running!.id]);
    expect(held[0]!.values).toEqual({ spread: 0, scale: 1.3, alpha: 0.5 });
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    service.close();
  });

  test("A21: the fades - each veil's and fade's share given back over the model's full ink, as the drawn cells predict, the field's heads at the ledger's opacity times their reading's", async ({
    page,
    context,
  }) => {
    test.setTimeout(KEYFRAME_MS * 4);
    const helper = await context.newPage();
    // Every frame one flat marker, far off every paper: a fade acts on all of it.
    const marker = MARKERS[1];
    const service = await standIn(page, (header) => paint(helper, marker, header.size));
    await page.goto('/zero');
    await dataRead(page);
    await allFrames(page);
    interface Hook {
      pinLoops: (ms: number | null) => void;
      showFades: (on: boolean) => void;
      showWashes: (on: boolean) => void;
    }
    await page.evaluate(() => {
      (globalThis as { __rtd?: Hook }).__rtd!.pinLoops(0);
    });
    const rtd = (await stats(page))!;
    const fades = rtd.fades!;
    expect(rtd.fadesDropped).toBe(0);
    expect(fades.cells.some(({ alpha }) => alpha < 1)).toBe(true);
    const shoot = async (on: boolean) => {
      await page.evaluate((show) => {
        (globalThis as { __rtd?: Hook }).__rtd!.showFades(show);
      }, on);
      await framesPass(page, 3);
      return pixelsOf(helper, await page.screenshot());
    };
    const off = await shoot(false);
    const on = await shoot(true);

    // What the map holds at a document point: the last rect over its cell, each grown out to whole cells.
    const { cell } = fades;
    const cellAt = (x: number, y: number) => {
      const cx = Math.floor(x / cell);
      const cy = Math.floor(y / cell);
      let found: { alpha: number; entry: number; sheer: number } = {
        alpha: 1,
        entry: 0,
        sheer: 0,
      };
      for (const { rect, alpha, entry, sheer } of fades.cells) {
        if (
          cx >= Math.floor(rect.x / cell) &&
          cx < Math.ceil((rect.x + rect.width) / cell) &&
          cy >= Math.floor(rect.y / cell) &&
          cy < Math.ceil((rect.y + rect.height) / cell)
        )
          found = { alpha, entry, sheer };
      }
      return found;
    };
    // A sheer's share at a document point: 1 - alpha h v, each ramp from its edge over its share of the axis.
    const shareAt = (sheer: number, x: number, y: number) => sheerShare(fades, sheer, x, y);
    const level = (shot: { width: number; data: number[] }, x: number, y: number) =>
      [0, 1, 2].map((c) => shot.data[(y * shot.width + x) * 4 + c] ?? 0);
    const smooth = (from: number, to: number, v: number) => {
      const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
      return t * t * (3 - 2 * t);
    };
    const expected = (under: number[], alpha: number, entry: number) => {
      if (alpha >= 1 && entry === 0) return under;
      alpha *= pulse[entry] ?? 1;
      const { map, paper } = fades.entries[entry]!;
      const c = under.map((v) => v / 255);
      const p = paper.map((v) => v / 255);
      const inked = [0, 1, 2].map((row) =>
        Math.min(
          1,
          Math.max(
            0,
            [0, 1, 2].reduce((sum, k) => sum + map.m[k * 3 + row]! * c[k]!, map.b[row]!)
          )
        )
      );
      const gate = smooth(
        fades.gate.from / 255,
        fades.gate.to / 255,
        Math.max(...c.map((v, i) => Math.abs(v - p[i]!)))
      );
      return c.map((v, i) => (v + (p[i]! + (inked[i]! - p[i]!) * alpha - v) * gate) * 255);
    };

    // A lattice of points down the first viewport, clear of the overlays at its foot and of cell edges.
    const s = rtd.scale;
    // Each entry's factor in the shots the lattice reads.
    let pulse: readonly number[] = (await stats(page))!.fadePulse;
    // Screen points, clear of the overlays at the viewport's foot and of cell edges.
    const edge = (v: number) => Math.min(v % cell, cell - (v % cell));
    const clear = (x: number, y: number) =>
      y >= 24 &&
      y < 780 &&
      x >= 0 &&
      x < 1440 &&
      edge((x + 0.5) / s) >= 0.75 &&
      edge((y + 0.5) / s + rtd.scrollY) >= 0.75;
    // A lattice of them down the first viewport.
    const grid: [number, number][] = [];
    for (let y = 24; y < 780; y += 13) for (let x = 7; x < 1440; x += 17) grid.push([x, y]);
    const lattice = (
      off: { width: number; data: number[] },
      on: { width: number; data: number[] },
      points: readonly (readonly [number, number])[] = grid
    ) => {
      const misses: string[] = [];
      let faded = 0;
      let pulsed = 0;
      let sheered = 0;
      for (const [x, y] of points) {
        if (!clear(x, y)) continue;
        const mx = (x + 0.5) / s;
        const my = (y + 0.5) / s + rtd.scrollY;
        const { alpha, entry, sheer } = cellAt(mx, my);
        const under = level(off, x, y);
        const want = expected(under, alpha * shareAt(sheer, mx, my), entry);
        if (sheer > 0) sheered += 1;
        const got = level(on, x, y);
        if (alpha < 1 || entry > 0) faded += 1;
        if ((pulse[entry] ?? 1) < 1) pulsed += 1;
        if (got.some((v, i) => Math.abs(v - want[i]!) > 3))
          misses.push(
            `${x},${y} a=${alpha.toFixed(2)} e=${entry} got=${got.join(',')} want=${want.map(Math.round).join(',')}`
          );
      }
      return { misses, faded, pulsed, sheered };
    };
    // At nought every animated fade stands at its base.
    expect(pulse.every((factor) => factor === 1)).toBe(true);
    const still = lattice(off, on);
    expect(still.misses.slice(0, 8)).toEqual([]);
    expect(still.faded).toBeGreaterThan(20);
    // The claim's sheer paper: the field under it shows at its share, per pixel.
    expect(fades.sheers).toHaveLength(1);
    expect(still.sheered).toBeGreaterThan(20);

    // The gauges pulse as the site's do: each factor is the site's
    // animation paused at the same time (Web Animations), and at the trough
    // the lattice reads each gauge's cells at its share times its factor.
    const moving = await context.newPage();
    await moving.goto('/', { waitUntil: 'networkidle' });
    const siteGauge = (at: number) =>
      moving.evaluate((time) => {
        const pulses = document
          .getAnimations()
          .filter(
            (animation): animation is CSSAnimation =>
              animation instanceof CSSAnimation &&
              animation.animationName.includes('ledger-gauge-pulse')
          );
        return pulses.map((animation) => {
          animation.pause();
          animation.currentTime = time;
          const target = (animation.effect as KeyframeEffect).target!;
          return Number(getComputedStyle(target).opacity);
        });
      }, at);
    const gaugeAt = async (at: number) => {
      await page.evaluate((ms) => {
        (globalThis as { __rtd?: Hook }).__rtd!.pinLoops(ms);
      }, at);
      await framesPass(page, 2);
      // The animated entries: those whose factor moves off 1.
      return (await stats(page))!.fadePulse.filter((factor, entry) => entry > 0 && factor !== 1);
    };
    const trough = 0.55 * 3100;
    for (const at of [0, 700, trough, 2400]) {
      const site = await siteGauge(at);
      expect(site.length).toBeGreaterThan(0);
      const canvas = await gaugeAt(at);
      if (at === 0) {
        expect(canvas).toEqual([]);
        continue;
      }
      expect(canvas.length).toBeGreaterThan(0);
      for (const factor of canvas)
        for (const opacity of site) expect(Math.abs(factor - opacity)).toBeLessThanOrEqual(0.01);
    }
    // The shimmer: each labelled glyph's strokes at the site's own, its
    // animations paused at the same time - the shimmer's value from each
    // stroke's delay on, its own opacity before it.
    expect(fades.labels.length).toBeGreaterThan(0);
    for (const [i, id] of rtd.labelIds.entries()) {
      const key = id.replace(/^field:/, '').replace(/:mark$/, '');
      const metric = LEDGER_METRICS.find((one) => one.key === key);
      expect(metric).toBeDefined();
      // The site's glyph of the same kind, as many of that kind before it.
      const kind = metric!.kind;
      const nth = LEDGER_METRICS.filter((one) => one.kind === kind).indexOf(metric!);
      const { strokes } = fades.labels[i]!.glyph;
      // The site counts its figure up once its stats land (1.5 s, easing
      // out), its instrument drawn at each value on the way - an instrument
      // reads a value over its decade, so its strokes come and go as the
      // figure rises. The count has landed once the figure holds still.
      await moving.waitForFunction(
        ({ kind, nth, count, still }) => {
          const glyph = document.querySelectorAll(`[data-thesis-metric] svg[data-mark="${kind}"]`)[
            nth
          ];
          const figure = glyph?.closest('[data-thesis-metric]')?.querySelector('dd')?.textContent;
          const held = globalThis as { __figures?: Map<string, { text: string; since: number }> };
          const figures = (held.__figures ??= new Map());
          const key = `${kind}:${nth}`;
          const seen = figures.get(key);
          const now = performance.now();
          if (!seen || seen.text !== figure) {
            figures.set(key, { text: figure ?? '', since: now });
            return false;
          }
          return now - seen.since >= still && glyph?.querySelector('g')?.children.length === count;
        },
        { kind, nth, count: strokes.length, still: 800 },
        { timeout: KEYFRAME_MS, polling: 100 }
      );
      for (const at of [0, 900, 1600, 2400, 3200]) {
        const site = await moving.evaluate(
          ({ kind, nth, time }) => {
            const glyph = document
              .querySelectorAll(`[data-thesis-metric] svg[data-mark="${kind}"]`)
              [nth]?.querySelector('g');
            return [...(glyph?.children ?? [])].map((stroke) => {
              for (const animation of stroke.getAnimations()) {
                animation.pause();
                animation.currentTime = time;
              }
              return Number(getComputedStyle(stroke).opacity);
            });
          },
          { kind, nth, time: at }
        );
        await page.evaluate((ms) => {
          (globalThis as { __rtd?: Hook }).__rtd!.pinLoops(ms);
        }, at);
        await framesPass(page, 2);
        const phases = (await stats(page))!.labelPhase[i]!;
        expect(site.length).toBe(strokes.length);
        strokes.forEach(({ group, opacity }, stroke) => {
          const phase = phases[group] ?? -1;
          const canvas = phase >= 0 ? phase : opacity;
          expect(
            Math.abs(canvas - site[stroke]!),
            `${id} ${at} ms, stroke ${stroke}`
          ).toBeLessThanOrEqual(0.01);
        });
      }
    }
    await moving.close();
    await page.evaluate((ms) => {
      const hook = (globalThis as { __rtd?: Hook }).__rtd!;
      hook.pinLoops(ms);
      // The washes add over the fades, as CSS composites them: off, so the
      // screen without the fades is all that lies under them.
      hook.showWashes(false);
    }, trough);
    const bare = await shoot(false);
    const pulsing = await shoot(true);
    pulse = (await stats(page))!.fadePulse;
    // Every cell a gauge's region shows in - the last rect over it is the
    // gauge's - read at its centre on screen.
    const shown = fades.cells.flatMap(({ rect, entry }) => {
      if ((pulse[entry] ?? 1) >= 1) return [];
      const centres: [number, number][] = [];
      for (let cy = Math.floor(rect.y / cell); cy < Math.ceil((rect.y + rect.height) / cell); cy++)
        for (
          let cx = Math.floor(rect.x / cell);
          cx < Math.ceil((rect.x + rect.width) / cell);
          cx++
        ) {
          const x = (cx + 0.5) * cell;
          const y = (cy + 0.5) * cell;
          if (cellAt(x, y).entry === entry)
            centres.push([Math.floor(x * s), Math.floor((y - rtd.scrollY) * s)]);
        }
      return centres;
    });
    const troughed = lattice(bare, pulsing, shown);
    expect(troughed.misses.slice(0, 8)).toEqual([]);
    expect(troughed.pulsed).toBeGreaterThan(0);
    await page.evaluate(() => {
      const hook = (globalThis as { __rtd?: Hook }).__rtd!;
      hook.showWashes(true);
      hook.pinLoops(0);
    });

    // The field's heads: each at the ledger's opacity times its reading's, as the site composes them.
    // The site at rest: under reduced motion its opening neither enters nor runs its story on.
    const site = await context.newPage();
    await site.emulateMedia({ reducedMotion: 'reduce' });
    await site.goto('/', { waitUntil: 'networkidle' });
    const siteHeads = await site.evaluate(() => {
      const opacity = (element: Element | null): number =>
        element ? Number(getComputedStyle(element).opacity) * opacity(element.parentElement) : 1;
      return [...document.querySelectorAll<HTMLElement>('[class]')]
        .filter((element) => [...element.classList].some((name) => name.endsWith('__ledgerMetric')))
        .map((target) => {
          const r = target.getBoundingClientRect();
          return { box: [r.left, r.top, r.right, r.bottom], alpha: opacity(target) };
        });
    });
    // The heads are where the pulses spread from.
    await page.evaluate(() => {
      (globalThis as { __rtd?: Hook }).__rtd!.pinLoops(1300);
    });
    await framesPass(page, 3);
    const heads = (await stats(page))!.loops.filter(({ id }) => id.startsWith('field:'));
    expect(heads.length).toBeGreaterThan(0);
    for (const head of heads) {
      const cx = head.x * s;
      const cy = (head.y - rtd.scrollY) * s;
      const distance = ({ box }: (typeof siteHeads)[number]) =>
        Math.hypot(
          Math.max(box[0]! - cx, 0, cx - box[2]!),
          Math.max(box[1]! - cy, 0, cy - box[3]!)
        );
      const twin = [...siteHeads].sort((a, b) => distance(a) - distance(b))[0]!;
      expect(distance(twin)).toBeLessThan(4);
      // The head's own rect, centred where its pulse is (what paints later may cover it).
      const own = fades.cells.find(
        ({ rect, alpha }) =>
          alpha < 1 &&
          Math.abs(rect.x + rect.width / 2 - head.x) < 0.5 &&
          Math.abs(rect.y + rect.height / 2 - head.y) < 0.5
      );
      expect(own).toBeDefined();
      expect(Math.abs(own!.alpha - twin.alpha)).toBeLessThanOrEqual(0.01);
    }
    await site.close();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    service.close();
  });

  test('A6: the choices sit where the box tree says, and the smallest hit target is 44 px', async ({
    page,
  }) => {
    await page.goto('/zero');
    await settled(page);
    const rtd = (await stats(page))!;
    expect(rtd.choices.length).toBeGreaterThan(3);
    const smallest = Math.min(...rtd.choices.flatMap(({ hit }) => [hit.width, hit.height]));
    expect(smallest * rtd.scale).toBeGreaterThanOrEqual(RUNTIME.input.hitMinCss - 0.5);
    // Pointing at a choice's centre is pointing at it.
    const first = rtd.choices.find(({ rect }) => rect.y + rect.height < 900 / rtd.scale)!;
    const centre = centreOf(first, rtd);
    await page.mouse.move(centre.x, centre.y);
    await page.waitForTimeout(50);
    expect(await page.evaluate(() => document.querySelector('canvas')?.style.cursor)).toBe(
      'pointer'
    );
    // Beside every choice the pointer is a pointer no longer.
    await page.mouse.move(2, 898);
    await page.waitForTimeout(50);
    expect(await page.evaluate(() => document.querySelector('canvas')?.style.cursor)).toBe(
      'default'
    );
    await expectCensus(page);
  });

  test("A7: the census - the site's sections in its order, each as tall on the canvas within the parity token", async ({
    page,
  }) => {
    test.setTimeout(KEYFRAME_MS * 3);
    // The fixture town named on both faces, so both print its desk.
    const town = `?m=${encodeURIComponent(TOWN.name)}`;
    await page.goto(`/${town}`, { waitUntil: 'networkidle' });
    const site = await siteCensus(page);
    await page.goto(`/zero${town}`);
    await settled(page);
    await page.waitForFunction(
      () => {
        const rtd = (globalThis as { __rtd?: Stats }).__rtd;
        return rtd?.reading === 0 && rtd.planned > 0;
      },
      undefined,
      { timeout: KEYFRAME_MS }
    );
    const canvas = canvasCensus((await stats(page))!);
    // The site's tab block is the canvas sheet of the tab the site has active; the other tab folds away.
    const matched = site.sections.map((section) =>
      section.id === DESK_TABS.block ? { ...section, id: site.activeDesk } : section
    );
    const folded = Object.values(DESK_TABS.panels).filter((panel) => panel !== site.activeDesk);
    const compared = canvas.filter(({ id }) => !folded.includes(id as (typeof folded)[number]));
    expect(compared.map(({ id }) => id)).toEqual(matched.map(({ id }) => id));
    for (const [index, section] of matched.entries()) {
      const twin = compared[index]!;
      expect
        .soft(
          Math.abs(twin.height - section.height),
          `${section.id}: site ${Math.round(section.height)}, canvas ${Math.round(twin.height)}`
        )
        .toBeLessThanOrEqual(PARITY.sectionPx);
    }
    await expectCensus(page);
  });

  test.describe('with the model', () => {
    // One resident at a time: the service renders one frame at a time on one GPU.
    test.describe.configure({ mode: 'serial' });

    test.beforeAll(async () => {
      test.skip(!(await serviceUp()), 'the diffusion service is not up');
    });

    test('A7: the section goldens - each section shot on both faces at the same place, beside each other for the review', async ({
      page,
    }, testInfo) => {
      test.setTimeout(KEYFRAME_MS * 6);
      const town = `?m=${encodeURIComponent(TOWN.name)}`;
      const shot = (name: string) => testInfo.outputPath('parity', name);
      // The readable page, section by section, scrolled to each root's top.
      await page.goto(`/${town}`, { waitUntil: 'networkidle' });
      const site = await siteCensus(page);
      for (const section of site.sections) {
        await page.evaluate((y) => {
          scrollTo(0, y);
        }, section.top);
        await page.waitForTimeout(MOTION_REVEAL_MS * 3);
        await page.screenshot({ path: shot(`${section.id}.site.png`) });
      }
      // The canvas, section by section, wheeled to each band's top and held until its frames land.
      await page.goto(`/zero${town}`);
      await allFrames(page);
      const rtd = (await stats(page))!;
      const canvas = canvasCensus(rtd);
      await page.mouse.move(720, 450);
      for (const section of canvas) {
        await wheelTo(page, section.top / rtd.scale);
        await rested(page);
        await allFrames(page);
        await page.waitForTimeout(RUNTIME.present.crossfadeMs * 2);
        await page.screenshot({ path: shot(`${section.id}.canvas.png`) });
      }
      await fs.writeFile(
        shot('census.json'),
        JSON.stringify({ viewport: PARITY.viewport, town: TOWN.name, site, canvas }, null, 2)
      );
      // Every section of either face has its shot; the pairs are the review's.
      const written = (await fs.readdir(shot(''))).filter((name) => name.endsWith('.png'));
      expect(written.length).toBe(site.sections.length + canvas.length);
      await expectCensus(page);
    });

    test("A7: the colour arm - the opening's paper, ink and red painted at the plain look sit on the press tokens", async ({
      page,
      context,
    }, testInfo) => {
      test.setTimeout(KEYFRAME_MS * 3);
      await page.goto('/zero');
      await allFrames(page);
      await page.waitForTimeout(RUNTIME.present.crossfadeMs * 2);
      const helper = await context.newPage();
      const tokens = [PRESS_INKS.paper, PRESS_INKS.ink, PRESS_INKS.red].map(hexRgb);
      const [paper, ink, red] = await inksOf(helper, await page.screenshot(), tokens);
      const distance = (p: Rgb, q: Rgb) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      const readings = { paper, ink, red };
      // The readings ride the report whether the arm passes or fails (docs §13.10).
      await testInfo.attach('inks', {
        body: JSON.stringify({ tokens: PRESS_INKS, readings }, null, 2),
        contentType: 'application/json',
      });
      console.log('[a7] inks', JSON.stringify(readings));
      for (const [name, reading] of Object.entries(readings) as [
        keyof typeof PARITY.inkLevels,
        (typeof readings)[keyof typeof readings],
      ][]) {
        const token = tokens[['paper', 'ink', 'red'].indexOf(name)]!;
        expect
          .soft(
            distance(reading!.median, token),
            `${name}: painted ${reading!.median.join(',')} against ${token.join(',')} (${(reading!.share * 100).toFixed(1)}% of the frame)`
          )
          .toBeLessThanOrEqual(PARITY.inkLevels[name]);
      }
      // The opening is mostly paper, its glyphs the ink, its period and pins the red.
      expect(paper!.share).toBeGreaterThan(0.5);
      expect(ink!.share).toBeGreaterThan(0.005);
      expect(red!.share).toBeGreaterThan(0.0005);
      await helper.close();
      await expectCensus(page);
    });

    test('A4: wheel, keys, a choice, Back, Forward and reload return to the same place', async ({
      page,
    }) => {
      test.setTimeout(KEYFRAME_MS * 6);
      await page.goto('/zero');
      await keyframes(page, 1);
      await page.mouse.move(720, 450);
      await page.mouse.wheel(0, 600);
      await rested(page);
      const scrolled = (await stats(page))!.scrollY;
      expect(scrolled).toBeGreaterThan(0);
      const url = new URL(page.url());
      expect(url.hash.length).toBeGreaterThan(1);
      await expectCensus(page);

      await page.keyboard.press('End');
      await rested(page);
      const end = (await stats(page))!;
      expect(end.scrollY).toBeGreaterThan(scrolled);
      // End rests at the document's foot - the viewport on the latent grid
      // under it; the URL names the section at the viewport's top.
      expect(Math.abs(end.scrollY - (end.documentHeight - end.gridHeight))).toBeLessThan(1);
      expect(new URL(page.url()).hash).not.toBe(url.hash);

      // Reload lands at the same place.
      await page.reload();
      await settled(page);
      await page.waitForTimeout(RUNTIME.input.scrollMs * 4);
      expect(Math.abs((await stats(page))!.scrollY - end.scrollY)).toBeLessThan(2);

      // A choice leaves for the readable site, on the same origin; Back returns to the place.
      await page.keyboard.press('Home');
      await rested(page);
      await page.keyboard.press('Tab');
      await page.keyboard.press('Enter');
      await page.waitForURL((next) => !next.pathname.endsWith('/zero'), { timeout: KEYFRAME_MS });
      expect(await page.evaluate(() => document.querySelectorAll('a').length)).toBeGreaterThan(0);
      await page.goBack();
      await page.waitForURL(/\/zero/);
      await settled(page);
      await expectCensus(page);
    });

    test('A8: the look is in the URL and in every key; the style control chooses it and folds', async ({
      page,
    }) => {
      test.setTimeout(KEYFRAME_MS * 4);
      await page.goto('/zero?look=riso');
      await settled(page);
      // The catalogue lands and the control shows: an overlay root beside the
      // dock's, its choices in viewport space.
      await page.waitForFunction(
        () =>
          (globalThis as { __rtd?: Stats }).__rtd?.choices.some(({ id }) =>
            id.startsWith('look:')
          ) ?? false,
        undefined,
        { timeout: KEYFRAME_MS }
      );
      await allFrames(page);
      const riso = (await stats(page))!;
      expect(riso.look).toBe('riso');
      expect(riso.plan.every(({ key }) => key.endsWith(':riso'))).toBe(true);
      const chips = riso.choices.filter(({ id }) => id.startsWith('look:'));
      expect(chips.map(({ id, space }) => `${id}@${space}`)).toEqual(
        ['plain', 'riso', 'press', 'clay', 'woodcut'].map((look) => `look:${look}@viewport`)
      );
      const onScreen = (choice: Choice) => ({
        x: (choice.rect.x + choice.rect.width / 2) * riso.scale,
        y: (choice.rect.y + choice.rect.height / 2) * riso.scale,
      });
      // The plain chip: the URL loses its look, every frame re-keys, the page repaints.
      const plain = onScreen(chips.find(({ id }) => id === 'look:plain')!);
      await page.mouse.move(plain.x, plain.y);
      await page.waitForTimeout(50);
      expect(await page.evaluate(() => document.querySelector('canvas')?.style.cursor)).toBe(
        'pointer'
      );
      await page.mouse.click(plain.x, plain.y);
      await page.waitForURL((url) => !url.searchParams.has('look'));
      await page.waitForFunction(() => {
        const rtd = (globalThis as { __rtd?: Stats }).__rtd;
        return rtd?.look === 'plain' && rtd.plan.every(({ key }) => key.endsWith(':plain'));
      });
      await allFrames(page);
      // The toggle folds the chips away and keeps the place.
      const toggle = (await stats(page))!.choices.find(({ id }) => id === 'style-toggle')!;
      const fold = onScreen(toggle);
      await page.mouse.click(fold.x, fold.y);
      await page.waitForFunction((count) => {
        const rtd = (globalThis as { __rtd?: Stats }).__rtd;
        return rtd?.overlays === count && !rtd.choices.some(({ id }) => id.startsWith('look:'));
      }, riso.overlays);
      expect(new URL(page.url()).hash).toBe('');
      await expectCensus(page);
    });

    test('A10: a choice pointed at past the dwell has its hover painted beside the rest frame, and leaving shows the rest at once', async ({
      page,
    }) => {
      test.setTimeout(KEYFRAME_MS * 4);
      await page.goto('/zero');
      await settled(page);
      await allFrames(page);
      const rtd = (await stats(page))!;
      expect(rtd.hover).toBeNull();
      expect(rtd.variants).toBe(0);
      // The locality desk's quiet link: the site paints its hover in the red.
      const link = rtd.choices.find(
        ({ id, space, states }) =>
          id === 'locality:all' && space === 'document' && states?.hover !== undefined
      )!;
      expect(link).toBeDefined();
      // The desk sits under the full-height opening: brought to the viewport's middle.
      const viewportHeight = (page.viewportSize()?.height ?? 0) / rtd.scale;
      await wheelTo(page, link.rect.y + link.rect.height / 2 - viewportHeight / 2);
      const scrolled = (await stats(page))!;
      const at = {
        x: (link.rect.x + link.rect.width / 2) * rtd.scale,
        y: (link.rect.y + link.rect.height / 2 - scrolled.scrollY) * rtd.scale,
      };
      await page.mouse.move(at.x, at.y);
      // Past the dwell the hover is painted: a variant keyframe of each frame the link crosses lands.
      await page.waitForFunction(
        (id) => {
          const now = (globalThis as { __rtd?: Stats }).__rtd;
          return now?.hover === id && now.variants >= 1;
        },
        link.id,
        { timeout: KEYFRAME_MS }
      );
      const painted = (await stats(page))!;
      expect(painted.planned).toBe(rtd.planned);
      // Held beside the rest frames, not in their place: every frame the link
      // crosses is still held under its own key.
      const crossed = painted.plan
        .filter(
          ({ left, right, top, bottom }) =>
            left < link.rect.x + link.rect.width &&
            right > link.rect.x &&
            top < link.rect.y + link.rect.height &&
            bottom > link.rect.y
        )
        .map(({ key }) => key);
      expect(crossed.length).toBeGreaterThan(0);
      const heldKeys = await page.evaluate(() =>
        (globalThis as { __rtd?: { heldKeys: () => readonly string[] } }).__rtd!.heldKeys()
      );
      expect(crossed.filter((key) => !heldKeys.includes(key))).toEqual([]);
      // Leaving shows the rest frames at once; the variant stays held for the next dwell.
      await page.mouse.move(at.x, Math.min(880, at.y + link.rect.height * rtd.scale + 60));
      await page.waitForFunction(() => (globalThis as { __rtd?: Stats }).__rtd?.hover === null);
      expect((await stats(page))!.variants).toBe(painted.variants);
      await expectCensus(page);
    });

    test("A13: the keyboard focus is painted under the site's ring as its own keyframe; a pointer press focuses without the ring", async ({
      page,
    }) => {
      test.setTimeout(KEYFRAME_MS * 4);
      await page.goto('/zero');
      await settled(page);
      await allFrames(page);
      const rest = (await stats(page))!;
      expect(rest.painted).toBeNull();
      expect(rest.focusVisible).toBe(false);
      // Tab from the top: the first choice in document order takes the focus
      // by the keyboard, so its focus variant - the ring - lands beside its rest frame.
      await page.keyboard.press('Tab');
      await page.waitForFunction(
        () => {
          const now = (globalThis as { __rtd?: Stats }).__rtd;
          return now?.painted?.state === 'focus' && now.focusVisible && now.variants >= 1;
        },
        undefined,
        { timeout: KEYFRAME_MS }
      );
      const focused = (await stats(page))!;
      const first = rest.choices.find(({ space }) => space === 'document')!;
      expect(focused.focus).toBe(first.id);
      expect(focused.painted).toEqual({ id: first.id, state: 'focus' });
      expect(focused.planned).toBe(rest.planned);
      expect(focused.keyframes).toBeGreaterThan(rest.keyframes);
      // A pointer's press on a choice that opens a section: the focus
      // arrives without the ring, and no focus variant is asked for.
      const opener = rest.choices.find(
        ({ target, space }) => target.kind === 'opens' && space === 'document'
      )!;
      expect(opener).toBeDefined();
      const viewportHeight = (page.viewportSize()?.height ?? 0) / rest.scale;
      await wheelTo(page, opener.rect.y + opener.rect.height / 2 - viewportHeight / 2);
      const scrolled = (await stats(page))!;
      await page.mouse.click(
        (opener.rect.x + opener.rect.width / 2) * rest.scale,
        (opener.rect.y + opener.rect.height / 2 - scrolled.scrollY) * rest.scale
      );
      await page.waitForFunction(
        (id) => (globalThis as { __rtd?: Stats }).__rtd?.focus === id,
        opener.id
      );
      await rested(page);
      const pressed = (await stats(page))!;
      expect(pressed.focusVisible).toBe(false);
      expect(pressed.painted?.state).not.toBe('focus');
      expect(pressed.variants).toBe(focused.variants);
      // Tab again: the focus moves on by the keyboard, painted under the ring once more.
      await page.keyboard.press('Tab');
      await page.waitForFunction((id) => {
        const now = (globalThis as { __rtd?: Stats }).__rtd;
        return now?.painted?.state === 'focus' && now.focusVisible && now.focus !== id;
      }, opener.id);
      await expectCensus(page);
    });

    test("A16: a choice answers the pointer within a frame - pointed at, the site's hover prints before its painted variant lands; pressed, it drops a rule; left, it returns; reduced motion lands at once", async ({
      page,
      context,
    }) => {
      test.setTimeout(KEYFRAME_MS * 4);
      await page.goto('/zero');
      await settled(page);
      await allFrames(page);
      const rtd = (await stats(page))!;
      // The join door: the site's red button, hovering to ink and pressing down a hair rule.
      const door = rtd.choices.find(({ id }) => id === 'join:door')!;
      expect(door).toBeDefined();
      const viewportHeight = (page.viewportSize()?.height ?? 0) / rtd.scale;
      await page.mouse.move(1, 1);
      await wheelTo(page, door.rect.y + door.rect.height / 2 - viewportHeight / 2);
      await allFrames(page);
      await page.mouse.move(1, (page.viewportSize()?.height ?? 0) - 1);
      await page.waitForTimeout(RUNTIME.present.crossfadeMs * 2);
      const scrolled = (await stats(page))!;
      const clip = {
        x: door.rect.x * rtd.scale,
        y: (door.rect.y - scrolled.scrollY) * rtd.scale,
        width: door.rect.width * rtd.scale,
        height: door.rect.height * rtd.scale,
      };
      const helper = await context.newPage();
      const tokens = [PRESS_INKS.paper, PRESS_INKS.ink, PRESS_INKS.red].map(hexRgb);
      const shares = async () => {
        const [paper, ink, red] = await inksOf(helper, await page.screenshot({ clip }), tokens);
        return { paper: paper!.share, ink: ink!.share, red: red!.share };
      };
      const frames = (count: number) =>
        page.evaluate(
          (n) =>
            new Promise<void>((resolve) => {
              const step = (left: number) => {
                if (left === 0) resolve();
                else
                  requestAnimationFrame(() => {
                    step(left - 1);
                  });
              };
              step(n);
            }),
          count
        );
      const atRest = await shares();
      expect(atRest.red).toBeGreaterThan(atRest.ink);
      const pose = async () => (await stats(page))!.poses.find(({ id }) => id === door.id);
      // Pointed at: its pose is aimed at once, and over the snap transition the
      // red prints as the ink - before the model's hover variant can land.
      await page.mouse.move(clip.x + clip.width / 2, clip.y + clip.height / 2);
      await frames(2);
      expect(await pose()).toBeDefined();
      await page.waitForTimeout(PRESS_SNAP_MS);
      await frames(2);
      const hovered = await shares();
      expect(hovered.ink).toBeGreaterThan(hovered.red);
      expect(hovered.ink).toBeGreaterThan(atRest.ink);
      // Pressed: down by the hair rule, whole texels.
      await page.mouse.down();
      await page.waitForTimeout(PRESS_SNAP_MS);
      await frames(2);
      expect((await pose())?.y).toBeCloseTo(Math.round(1 / rtd.scale), 0);
      // Left while held (no activation): it returns to rest within the snap, and its pose is dropped.
      await page.mouse.move(1, (page.viewportSize()?.height ?? 0) - 1);
      await page.waitForTimeout(PRESS_SNAP_MS);
      await frames(2);
      await page.mouse.up();
      expect(await pose()).toBeUndefined();
      const left = await shares();
      expect(left.red).toBeGreaterThan(left.ink);
      // Reduced motion: the pose is the hover's at once, with no transition.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.mouse.move(clip.x + clip.width / 2, clip.y + clip.height / 2);
      await frames(2);
      const instant = await pose();
      hexRgb(PRESS_INKS.ink).forEach((channel, i) => {
        expect(instant?.back[i]).toBeCloseTo(channel, 0);
      });
      await helper.close();
      await expectCensus(page);
    });

    test("A17: a section entering the view the first time reveals its rows over the model's painting of it without them, each after its delay; scrolled back, it does not again; reduced motion shows every row at once", async ({
      page,
      context,
    }) => {
      test.setTimeout(KEYFRAME_MS * 4);
      await page.goto('/zero');
      await settled(page);
      await allFrames(page);
      const rtd = (await stats(page))!;
      const host = rtd.entrances.hosts.find(({ id }) => id === 'join')!;
      expect(host).toBeDefined();
      expect(rtd.entrances.seen[host.id]).toBeUndefined();
      const ids = host.rows.map(({ id }) => id);
      const height = host.bottom - host.top;
      // The share it plays at: its threshold, or the most of it the view holds.
      const due = Math.min(host.threshold, rtd.gridHeight / height);
      await page.mouse.move(1, 1);
      // A sliver on screen, under the share it plays at: once the model has
      // painted the section without its rows, every row is held back over
      // that painting, lowered.
      // Most of the share it plays at, so its first rows show.
      const ARMED_SHARE = 0.9;
      await wheelTo(page, host.top - rtd.gridHeight + height * due * ARMED_SHARE);
      await page.waitForFunction(
        (rows) => {
          const under = (globalThis as { __rtd?: Stats }).__rtd?.entrances.underlaid ?? [];
          return rows.every((id) => under.includes(id));
        },
        ids,
        { timeout: KEYFRAME_MS * 2 }
      );
      await page.waitForTimeout(RUNTIME.present.crossfadeMs * 2);
      const armed = (await stats(page))!;
      expect(armed.entrances.seen[host.id]).toBeUndefined();
      for (const row of host.rows) {
        const pose = armed.poses.find(({ id }) => id === row.id);
        expect(pose?.opacity).toBe(0);
        expect(pose?.y).toBeCloseTo(row.fades ? 0 : host.rise, 3);
      }
      // Held back, the row that shows most is the model's paper: many colours,
      // not a flat fill, and less of the ink than it prints once in.
      const viewBottom = armed.scrollY + rtd.gridHeight;
      const shownOf = (row: EntranceHost['rows'][number]) =>
        (row.right - row.left) * Math.max(0, Math.min(row.bottom, viewBottom) - row.top);
      const measured = host.rows
        .filter(({ fades }) => !fades)
        .reduce((most, row) => (shownOf(row) > shownOf(most) ? row : most));
      expect(shownOf(measured)).toBeGreaterThan(0);
      const measuredBottom = Math.min(measured.bottom, viewBottom);
      const clipOf = (scrollY: number) => ({
        x: measured.left * rtd.scale,
        y: (measured.top - scrollY) * rtd.scale,
        width: (measured.right - measured.left) * rtd.scale,
        height: (measuredBottom - measured.top) * rtd.scale,
      });
      const helper = await context.newPage();
      const tokens = [PRESS_INKS.paper, PRESS_INKS.ink, PRESS_INKS.red].map(hexRgb);
      const heldBack = await page.screenshot({ clip: clipOf(armed.scrollY) });
      expect(await coloursOf(helper, heldBack)).toBeGreaterThan(1);
      const [, heldInk] = await inksOf(helper, heldBack, tokens);
      // Wheeled in: it plays once, each row starting after its own delay and
      // within half its tween of it, all at rest and dropped when the last is done.
      const watch = (hostId: string, rowIds: readonly string[]) =>
        page.evaluate(
          ([id, rows, limit]) =>
            new Promise<{
              seenAt: number | undefined;
              first: Record<string, number>;
              doneAt: number;
            }>((resolve) => {
              const first: Record<string, number> = {};
              const start = performance.now();
              const step = (at: number) => {
                const now = (globalThis as { __rtd?: Stats }).__rtd!;
                for (const pose of now.poses) {
                  if (rows.includes(pose.id) && pose.opacity > 0 && first[pose.id] === undefined)
                    first[pose.id] = at;
                }
                const seenAt = now.entrances.seen[id];
                const posed = now.poses.some((pose) => rows.includes(pose.id));
                if ((seenAt !== undefined && !posed) || at - start > limit) {
                  resolve({ seenAt, first, doneAt: at });
                  return;
                }
                requestAnimationFrame(step);
              };
              requestAnimationFrame(step);
            }),
          [hostId, rowIds, KEYFRAME_MS] as const
        );
      const playing = watch(host.id, ids);
      await wheelTo(page, host.top);
      const played = await playing;
      expect(played.seenAt).toBeDefined();
      const seenAt = played.seenAt!;
      const frame = 1000 / MIN_FPS;
      for (const row of host.rows) {
        const started = played.first[row.id];
        expect(started, row.id).toBeDefined();
        expect(started! - seenAt, row.id).toBeGreaterThanOrEqual(row.delayMs - frame);
        expect(started! - seenAt, row.id).toBeLessThanOrEqual(row.delayMs + host.ms / 2);
      }
      const last = Math.max(...host.rows.map(({ delayMs }) => delayMs));
      expect(played.doneAt - seenAt).toBeLessThanOrEqual(last + host.ms + 4 * frame);
      const [, inInk] = await inksOf(
        helper,
        await page.screenshot({ clip: clipOf((await stats(page))!.scrollY) }),
        tokens
      );
      expect(inInk!.share).toBeGreaterThan(heldInk!.share);
      await helper.close();
      // Scrolled away and back: nothing is held back or played again.
      await wheelTo(page, host.top - rtd.gridHeight * 2);
      const again = watch(host.id, ids);
      await wheelTo(page, host.top);
      const replay = await again;
      expect(Object.keys(replay.first)).toEqual([]);
      expect(replay.seenAt).toBe(seenAt);
      // Reduced motion: every host is seen at once, and no row is ever held back.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.waitForFunction(
        (all) => {
          const seen = (globalThis as { __rtd?: Stats }).__rtd?.entrances.seen ?? {};
          return all.every((id) => seen[id] !== undefined);
        },
        rtd.entrances.hosts.map(({ id }) => id),
        { timeout: RUNTIME.present.crossfadeMs * 4 }
      );
      const farther = rtd.entrances.hosts.find(
        ({ id }) => id !== host.id && !(id in rtd.entrances.seen)
      )!;
      expect(farther).toBeDefined();
      const shown = watch(
        farther.id,
        farther.rows.map(({ id }) => id)
      );
      await wheelTo(page, farther.top);
      expect(Object.keys((await shown).first)).toEqual([]);
      await expectCensus(page);
    });

    test("A18: the site layer rises over the opening as the site's does - the stage lags the scroll by the scrub and settles, the layer scales from its declared scale about its top centre and shades the stage by its shadow, the pointer hits what the transform puts there; reduced motion draws none of it", async ({
      page,
      context,
    }) => {
      test.setTimeout(KEYFRAME_MS * 6);
      await page.goto('/zero');
      await settled(page);
      await dataRead(page);
      const rtd = (await stats(page))!;
      const stage = rtd.stage!;
      expect(stage).not.toBeNull();
      const { spec } = stage;
      const height = rtd.gridHeight;
      const width = page.viewportSize()!.width / rtd.scale;
      const handoffOf = async () => (await stats(page))!.handoff;
      const reduced = async (on: boolean) => {
        await page.emulateMedia({ reducedMotion: on ? 'reduce' : 'no-preference' });
        await page.waitForFunction(
          (none) => ((globalThis as { __rtd?: Stats }).__rtd?.handoff === null) === none,
          on
        );
        await page.evaluate(
          () =>
            new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        );
      };
      /** Every frame of the plan above `bottom` held: the stage's rows and the site layer's first. */
      const heldAbove = (bottom: number) =>
        page.waitForFunction(
          (below) => {
            const now = (globalThis as { __rtd?: Stats & { heldKeys(): string[] } }).__rtd!;
            const keys = new Set(now.heldKeys());
            return (
              now.reading === 0 &&
              now.plan.filter((f) => f.top < below).every((f) => keys.has(f.key))
            );
          },
          bottom,
          { timeout: KEYFRAME_MS * 3, polling: 250 }
        );
      await page.mouse.move(1, 1);

      // At the top: the layer's declared start, its shadow over the stage's
      // last rows - each row mixed toward the shade by the Gaussian's share,
      // measured against the same keyframes without it.
      await heldAbove(height);
      const start = (await handoffOf())!;
      expect(start.progress).toBe(0);
      expect(start.shown).toBe(0);
      expect(start.scale).toBeCloseTo(spec.scaleFrom, 9);
      expect(start.shadow.alpha).toBeCloseTo(spec.shadowFrom.alpha, 9);
      const scene: HandoffScene = {
        siteTop: stage.siteTop,
        width,
        height,
        zoom: 1,
        bare: stage.bare,
      };
      const pose: HandoffPose = {
        lag: start.lag,
        scale: start.scale,
        pivot: { x: width / 2, y: start.pivotY },
        shadow: start.shadow,
      };
      const viewport = page.viewportSize()!;
      const band = { x: viewport.width / 4, width: viewport.width / 2, height: 24 };
      const bottomBand = { ...band, y: Math.floor(start.pivotY * rtd.scale) - band.height };
      const topBand = { ...band, y: 0 };
      const helper = await context.newPage();
      const shade = hexRgb(PRESS_INKS[spec.shade as keyof typeof PRESS_INKS]);
      const shoot = async () => ({
        bottom: await page.screenshot({ clip: bottomBand }),
        top: await page.screenshot({ clip: topBand }),
      });
      const withIt = await shoot();
      await reduced(true);
      const without = await shoot();
      await reduced(false);
      const rows = await shareToward(helper, without.bottom, withIt.bottom, shade);
      rows.forEach((share, row) => {
        const y = (bottomBand.y + row + 0.5) / rtd.scale;
        expect(share, `row ${row}`).toBeCloseTo(shadowAt(pose, scene, { x: width / 2, y }), 1);
      });
      expect(rows[rows.length - 1]).toBeGreaterThan(spec.shadowFrom.alpha / 2);
      for (const share of await shareToward(helper, without.top, withIt.top, shade))
        expect(Math.abs(share)).toBeLessThan(0.01);

      // Wheeled down half a viewport: the stage lags the scroll by the scrub,
      // never leads it, and settles as GSAP's expo scrub does; the layer's scale
      // and shadow run with the scrub.
      const trace = page.evaluate(
        (limit) =>
          new Promise<NonNullable<Stats['handoff']>[]>((resolve) => {
            const samples: NonNullable<Stats['handoff']>[] = [];
            const begun = performance.now();
            const step = (at: number) => {
              const now = (globalThis as { __rtd?: Stats }).__rtd!.handoff;
              if (now) samples.push(now);
              if (at - begun > limit) resolve(samples);
              else requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
          }),
        RUNTIME.input.scrollMs + spec.scrubMs * 3
      );
      await page.mouse.move(viewport.width / 2, viewport.height / 2);
      await page.mouse.wheel(0, (height * rtd.scale) / 4);
      const samples = await trace;
      expect(samples.length).toBeGreaterThan(10);
      expect(Math.max(...samples.map(({ lag }) => lag))).toBeGreaterThan(height / 20);
      for (const sample of samples) {
        expect(sample.lag).toBeGreaterThan(-1);
        expect(sample.lag).toBeCloseTo((sample.progress - sample.shown) * height, 6);
        expect(sample.scale).toBeCloseTo(spec.scaleFrom + (1 - spec.scaleFrom) * sample.shown, 9);
        expect(sample.shadow.alpha).toBeCloseTo(
          spec.shadowFrom.alpha + (spec.shadowTo.alpha - spec.shadowFrom.alpha) * sample.shown,
          9
        );
      }
      const last = samples[samples.length - 1]!;
      expect(Math.abs(last.lag)).toBeLessThan(1);
      expect(last.progress).toBeGreaterThan(0);
      expect(last.progress).toBeLessThan(1);

      // At rest partway: the pointer hits what the scaled layer puts under it.
      // A choice on the site layer left of the centre is drawn right of its box;
      // just left of where it is drawn - inside its box as laid - is not it.
      await wheelTo(page, stage.siteTop - height / 2);
      await page.waitForFunction(
        () => {
          const now = (globalThis as { __rtd?: Stats }).__rtd?.handoff;
          return now !== null && now !== undefined && Math.abs(now.progress - now.shown) < 1e-4;
        },
        undefined,
        { timeout: spec.scrubMs * 4 }
      );
      const partway = (await stats(page))!;
      const at = partway.handoff!;
      const onScreen = (x: number, y: number) => ({
        x: width / 2 + (x - width / 2) * at.scale,
        y: at.pivotY + (y - stage.siteTop) * at.scale,
      });
      const within = (choice: Choice, x: number, y: number) =>
        x >= choice.hit.x &&
        x <= choice.hit.x + choice.hit.width &&
        y >= choice.hit.y &&
        y <= choice.hit.y + choice.hit.height;
      const toDocument = (x: number, y: number) => ({
        x: width / 2 + (x - width / 2) / at.scale,
        y: stage.siteTop + (y - at.pivotY) / at.scale,
      });
      const margin = 2 / rtd.scale;
      const aimed = partway.choices
        .filter(({ space, hit }) => space === 'document' && hit.y >= stage.siteTop)
        .map((choice) => {
          const drawn = onScreen(choice.hit.x, choice.hit.y + choice.hit.height / 2);
          return {
            choice,
            outside: { x: drawn.x - margin, y: drawn.y },
            inside: { x: drawn.x + margin, y: drawn.y },
          };
        })
        .find(({ choice, outside }) => {
          const drawnOver = toDocument(outside.x, outside.y);
          return (
            outside.y > at.pivotY &&
            outside.y < height &&
            within(choice, outside.x, outside.y + partway.scrollY) &&
            !partway.choices.some((other) => within(other, drawnOver.x, drawnOver.y))
          );
        });
      expect(aimed).toBeDefined();
      const cursorAt = async (point: { x: number; y: number }) => {
        await page.mouse.move(point.x * rtd.scale, point.y * rtd.scale);
        await page.evaluate(
          () =>
            new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        );
        return page.evaluate(() => document.querySelector('canvas')!.style.cursor);
      };
      expect(await cursorAt(aimed!.outside)).toBe('default');
      expect(await cursorAt(aimed!.inside)).toBe('pointer');

      // Past the end, none of it: the page as reduced motion shows it.
      await page.mouse.move(1, 1);
      await wheelTo(page, stage.siteTop + height / 4);
      await page.waitForFunction(
        () => (globalThis as { __rtd?: Stats }).__rtd?.handoff === null,
        undefined,
        {
          timeout: spec.scrubMs * 4,
        }
      );
      await heldAbove(stage.siteTop + height * 1.25);
      const past = await page.screenshot();
      await reduced(true);
      const plainPast = await page.screenshot();
      for (const share of await shareToward(helper, plainPast, past, shade))
        expect(Math.abs(share)).toBeLessThan(0.01);
      await helper.close();

      // Reduced motion: wheeled back through it, nothing of it is drawn.
      const quiet = page.evaluate(
        (limit) =>
          new Promise<number>((resolve) => {
            let drawn = 0;
            const begun = performance.now();
            const step = (now: number) => {
              if ((globalThis as { __rtd?: Stats }).__rtd?.handoff) drawn += 1;
              if (now - begun > limit) resolve(drawn);
              else requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
          }),
        RUNTIME.input.scrollMs * 4
      );
      await page.mouse.wheel(0, -(height * rtd.scale) / 2);
      expect(await quiet).toBe(0);
      await expectCensus(page);
    });

    test('A14: the wall clock reprints the time left - a day on, the sections that print time re-key and the rest keep their keys', async ({
      page,
    }) => {
      test.setTimeout(KEYFRAME_MS * 4);
      // A town whose desk prints time: an open question closing past two days,
      // so a day on its "closes in" still counts and reprints.
      const active = (await (
        await page.request.get('/api/votes?status=active&include=options')
      ).json()) as { votes?: readonly { municipality?: string | null; endDate?: string | null }[] };
      const soon = Date.now() + 2 * DAY_MS;
      const towns = [
        ...new Set(
          (active.votes ?? []).flatMap(({ municipality, endDate }) =>
            municipality && endDate && Date.parse(endDate) > soon ? [municipality] : []
          )
        ),
      ];
      test.skip(towns.length === 0, 'no open question closes past two days: nothing prints time');
      // The page's clocks, faked from the start and flowing; stepped a day below.
      await page.clock.install();
      let town: string | null = null;
      for (const candidate of towns) {
        await page.goto(`/zero?m=${encodeURIComponent(candidate)}`);
        await dataRead(page);
        if ((await stats(page))!.plan.some(({ key }) => key.startsWith('consensus-desk#'))) {
          town = candidate;
          break;
        }
      }
      test.skip(town === null, 'no town with a timed question is in the geo table');
      await allFrames(page);
      const before = (await stats(page))!;
      const sectionOf = (key: string) => key.slice(0, key.indexOf('#'));
      const keysBySection = (plan: Stats['plan']) =>
        plan.reduce<Map<string, string[]>>((acc, { key }) => {
          const section = sectionOf(key);
          return acc.set(section, [...(acc.get(section) ?? []), key]);
        }, new Map());
      await page.clock.fastForward(DAY_MS);
      await page.waitForFunction(
        (clock) => ((globalThis as { __rtd?: Stats }).__rtd?.clock ?? 0) > clock,
        before.clock,
        { timeout: KEYFRAME_MS }
      );
      await dataRead(page);
      const after = (await stats(page))!;
      expect(after.clock - before.clock).toBeGreaterThanOrEqual(DAY_MS);
      const was = keysBySection(before.plan);
      const now = keysBySection(after.plan);
      const rekeyed = [...now.keys()].filter(
        (section) => JSON.stringify(now.get(section)) !== JSON.stringify(was.get(section))
      );
      // The town's desk prints "closes in N days" on its open questions: a day on, it reprints.
      expect(rekeyed).toContain('consensus-desk');
      // The sections that print no time keep every key: nothing re-orders for them.
      for (const section of ['opening', 'join']) {
        expect(now.get(section), section).toEqual(was.get(section));
      }
      await allFrames(page);
      await expectCensus(page);
    });

    test('A12: the colophon prints on the ink paper at the foot, darker than the paper above it, its doors and address choices', async ({
      page,
      context,
    }) => {
      test.setTimeout(KEYFRAME_MS * 6);
      const helper = await context.newPage();
      await page.goto('/zero');
      await settled(page);
      await allFrames(page);
      await page.mouse.move(720, 450);
      await page.keyboard.press('End');
      await rested(page);
      const rtd = (await stats(page))!;
      const colophon = rtd.plan.filter(({ key }) => key.startsWith('colophon#'));
      expect(colophon.length).toBeGreaterThan(0);
      // The colophon's band on screen, under the paper section above it, over the control.
      const viewport = page.viewportSize()!;
      const top = Math.ceil((colophon[0]!.top - rtd.scrollY) * rtd.scale);
      const band = { x: 0, y: top + 8, width: viewport.width, height: viewport.height - top - 96 };
      const above = { x: 0, y: 0, width: viewport.width, height: Math.max(8, top - 8) };
      const luma = ([r, g, b]: Rgb) => (r + g + b) / 3;
      // Both columns land in their own time: the band reads as ink once they have.
      await expect
        .poll(
          async () =>
            luma((await read(helper, await page.screenshot({ clip: band }), MARKERS)).median),
          { timeout: KEYFRAME_MS * 3, intervals: [500] }
        )
        .toBeLessThan(64);
      const paper = luma(
        (await read(helper, await page.screenshot({ clip: above }), MARKERS)).median
      );
      expect(paper).toBeGreaterThan(160);
      // The founders' door and the subscribe door fill on hover; the address turns red; the field leaves for the form.
      const ids = new Map(rtd.choices.map((choice) => [choice.id, choice]));
      expect(ids.get('colophon:founders')?.states?.hover).toMatchObject({ fill: { ink: 'ink' } });
      expect(ids.get('colophon:subscribe')?.states?.hover).toMatchObject({ fill: { ink: 'ink' } });
      expect(ids.get('colophon:mail')?.states?.hover).toMatchObject({ ink: 'red' });
      expect(ids.has('colophon:field')).toBe(true);
      expect(ids.has('colophon:home')).toBe(true);
      await expectCensus(page);
    });

    test('A11: the nav dock stands over the locality desk and not over the opening, its choices there only while it stands', async ({
      page,
    }) => {
      test.setTimeout(KEYFRAME_MS * 4);
      await page.goto('/zero');
      await settled(page);
      await allFrames(page);
      const opening = (await stats(page))!;
      // The dock is an overlay root with the control; over the opening it is parked.
      expect(opening.overlays).toBe(2);
      expect(opening.dock).toBe('hidden');
      const dockLink = opening.choices.find(({ id }) => id === 'dock:nav:feed')!;
      expect(dockLink.space).toBe('viewport');
      const at = {
        x: (dockLink.rect.x + dockLink.rect.width / 2) * opening.scale,
        y: (dockLink.rect.y + dockLink.rect.height / 2) * opening.scale,
      };
      await page.mouse.move(at.x, at.y);
      await page.waitForTimeout(RUNTIME.input.scrollMs);
      expect(await page.evaluate(() => document.querySelector('canvas')?.style.cursor)).toBe(
        'default'
      );
      // Over the locality desk (a hold section) the dock stands, and its links are there to point at.
      const desk = opening.plan.find(({ key }) => key.startsWith('locality-desk#'))!;
      await wheelTo(page, desk.top);
      await page.waitForFunction(() => (globalThis as { __rtd?: Stats }).__rtd?.dock === 'shown');
      await page.waitForTimeout(MOTION_REVEAL_MS * 2);
      await page.mouse.move(at.x + 1, at.y);
      await page.waitForTimeout(RUNTIME.input.scrollMs);
      expect(await page.evaluate(() => document.querySelector('canvas')?.style.cursor)).toBe(
        'pointer'
      );
      // Back at the opening it parks again.
      await page.keyboard.press('Home');
      await page.waitForFunction(() => (globalThis as { __rtd?: Stats }).__rtd?.dock === 'hidden');
      await expectCensus(page);
    });

    test('A9: a look drifts once the plan is held; plain, hidden and reduced motion do not', async ({
      page,
    }) => {
      test.setTimeout(KEYFRAME_MS * 6);
      await page.goto('/zero?look=riso');
      await settled(page);
      await allFrames(page);
      const heldAll = (await stats(page))!;
      expect(heldAll.dropped).toBe(0);
      // With the whole plan held, the visible frames repaint at the next phase step
      // (the first may already have landed as the plan filled).
      await page.evaluate(() => {
        const rtd = (globalThis as { __rtd?: { worstGapMs: number } }).__rtd;
        if (rtd) rtd.worstGapMs = 0;
      });
      await page.waitForFunction(
        (step) => {
          const rtd = (globalThis as { __rtd?: Stats }).__rtd;
          return rtd !== undefined && rtd.drifted >= 2 && rtd.phase >= step;
        },
        RUNTIME.drift.phaseStep,
        { timeout: KEYFRAME_MS }
      );
      const drifting = (await stats(page))!;
      expect(drifting.phase).toBeGreaterThanOrEqual(RUNTIME.drift.phaseStep);
      // Every successor found a layer beside its predecessor.
      expect(drifting.dropped).toBe(0);
      // A successor is the same key: the plan does not grow, and the held count
      // grows only by the predecessors still leaving under their successors.
      expect(drifting.planned).toBe(heldAll.planned);
      expect(drifting.keyframes).toBeLessThanOrEqual(heldAll.keyframes + drifting.drifted);
      expect(drifting.worstGapMs, 'worst frame gap while successors land').toBeLessThanOrEqual(
        MAX_GAP_MS
      );
      // Reduced motion stops the drift where it is: past the order in flight, no successor lands.
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.waitForTimeout(KEYFRAME_MS / 8);
      const paused = (await stats(page))!;
      await page.waitForTimeout(KEYFRAME_MS / 8);
      expect((await stats(page))!.drifted).toBe(paused.drifted);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await expectCensus(page);

      // The plain look holds its phase: nothing drifts.
      await page.goto('/zero');
      await settled(page);
      await allFrames(page);
      await page.waitForTimeout(KEYFRAME_MS / 8);
      const plain = (await stats(page))!;
      expect(plain.look).toBe('plain');
      expect(plain.drifted).toBe(0);
      expect(plain.phase).toBe(0);
    });

    test('A3: the rate holds while the resident scrolls and points and keyframes arrive', async ({
      page,
    }) => {
      test.setTimeout(KEYFRAME_MS + WORKLOAD_MS * 3);
      await page.goto('/zero');
      await keyframes(page, 1);
      // The rate is measured from the first keyframe on screen: the browser
      // presents a canvas's first content frame at its own cost, once, so
      // the count starts once that keyframe has crossfaded in (the suite's
      // "on screen", as A10 and A4 wait for it).
      await page.waitForTimeout(RUNTIME.present.crossfadeMs * 2);
      const before = (await stats(page))!;
      await page.evaluate(() => {
        const rtd = (globalThis as { __rtd?: { worstGapMs: number } }).__rtd;
        if (rtd) rtd.worstGapMs = 0;
      });
      const started = Date.now();
      for (let sweep = 0; Date.now() - started < WORKLOAD_MS; sweep += 1) {
        for (let x = 80; x < 1360; x += 160) await page.mouse.move(x, 300 + (sweep % 3) * 150);
        await page.mouse.wheel(0, sweep % 6 < 3 ? 400 : -400);
      }
      const after = (await stats(page))!;
      const seconds = (Date.now() - started) / 1000;
      const fps = (after.frames - before.frames) / seconds;
      expect(fps, 'presented frames per second').toBeGreaterThanOrEqual(MIN_FPS);
      expect(after.worstGapMs, `worst frame gap, at ${after.gapAt}`).toBeLessThanOrEqual(
        MAX_GAP_MS
      );
      expect(after.keyframes, 'keyframes arrived during the workload').toBeGreaterThan(
        before.keyframes
      );
      await expectCensus(page);
    });

    test.describe('a town from the device', () => {
      const town = TOWN;
      test.use({
        geolocation: { latitude: town.lat, longitude: town.lng },
        permissions: ['geolocation'],
      });

      /** Scrolls a choice into the viewport's upper third and presses it. */
      const press = async (page: Page, id: string) => {
        const before = (await stats(page))!;
        const choice = before.choices.find((candidate) => candidate.id === id)!;
        const viewportHeight = (page.viewportSize()?.height ?? 0) / before.scale;
        await wheelTo(page, Math.max(0, choice.rect.y - viewportHeight / 3));
        const rtd = (await stats(page))!;
        const centre = centreOf(choice, rtd);
        await page.mouse.click(centre.x, centre.y);
      };

      test('A4: locate asks before it counts; yes names the town, opens its desk, and it keeps', async ({
        page,
      }) => {
        test.setTimeout(KEYFRAME_MS * 8);
        await page.goto('/zero');
        await allFrames(page);
        const asked = (await stats(page))!;
        // No town: no town desk, and the locality desk asks.
        expect(asked.choices.some(({ id }) => id === 'local:ballot:title')).toBe(false);
        expect(asked.choices.some(({ id }) => id === 'locality:locate')).toBe(true);

        await page.mouse.move(720, 450);
        await press(page, 'locality:locate');
        // The match waits for the reader: a confirm appears, nothing is named yet.
        await page.waitForFunction(
          () =>
            (globalThis as { __rtd?: Stats }).__rtd?.choices.some(
              ({ id }) => id === 'locality:confirm'
            ) ?? false,
          undefined,
          { timeout: KEYFRAME_MS }
        );
        expect(await page.evaluate(() => new URL(location.href).searchParams.get('m'))).toBeNull();

        await press(page, 'locality:confirm');
        // The URL names the town (Playwright learns of a replaceState a beat later).
        await page.waitForURL((url) => url.searchParams.get('m') === town.name, {
          timeout: RUNTIME.input.urlIdleMs * 4,
        });
        // The town's desk is read, then its face enters as the asking one leaves.
        await dataRead(page);
        await page.waitForFunction(
          () =>
            (globalThis as { __rtd?: Stats }).__rtd?.choices.some(
              ({ id }) => id === 'local:ballot:title'
            ) ?? false,
          undefined,
          { timeout: KEYFRAME_MS }
        );
        await allFrames(page);
        const settled = (await stats(page))!;
        expect(settled.choices.some(({ id }) => id === 'local:ballot:title')).toBe(true);
        expect(settled.choices.some(({ id }) => id === 'locality:confirm')).toBe(false);
        await expectCensus(page);

        // The choice keeps on the device: a fresh visit without the URL's town opens its desk.
        await page.goto('/zero');
        await dataRead(page);
        await allFrames(page);
        expect((await stats(page))!.choices.some(({ id }) => id === 'local:ballot:title')).toBe(
          true
        );
      });
    });
  });
});
