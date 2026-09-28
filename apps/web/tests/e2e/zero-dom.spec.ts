/**
 * The zero-DOM surface's browser acceptance (docs/ZERO_DOM.md §1, §10): A1 the
 * DOM census after boot and after every step, A2 model pixels only (marker
 * keyframes from a stand-in service), A3 the frame rate while a resident steps
 * and points with the model rendering, A4 keys, wheel, Back, Forward and reload
 * returning to the same screen, in both locales, and the locality desk.
 *
 * Runs against a dev or preview server with the surface enabled
 * (ZERO_DOM_ENABLED=true). A1 and A2 need nothing else; A3 and A4 need the
 * model's keyframes, so they run only where the diffusion service the server
 * names (ZERO_DOM_DIFFUSION_URL) answers its health check - a missing service
 * measures the environment, not the surface.
 */

import { test, expect, type Page } from '@playwright/test';
import { packMessage } from '../../src/lib/living-consensus/frame-protocol';
import { VERSIONS, ZERO_DOM_LIMITS } from '../../src/lib/zero-dom/limits';

const SERVICE = process.env.ZERO_DOM_DIFFUSION_URL ?? '';
/** A3: at least 25 presented frames per second, no gap over 40 ms. */
const MIN_FPS = 25;
const MAX_GAP_MS = 40;
/** A keyframe's arrival: the service's deadline many times over, cold start included. */
const KEYFRAME_MS = 30_000;
/** The rate workload: steps and pointer sweeps, sampled over this long. */
const WORKLOAD_MS = 8_000;
/** A position inside one town (its centroid in the geo table). */
const RAANANA = { town: 'רעננה', latitude: 32.1848, longitude: 34.8713 };

interface Stats {
  readonly frames: number;
  readonly worstGapMs: number;
  readonly keyframes: number;
  readonly shown: string;
}

const stats = (page: Page) =>
  page.evaluate(() => (globalThis as { __zero?: Stats }).__zero ?? null);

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

/** The screen on show once it differs from `from`. */
async function shownAfter(page: Page, from: string): Promise<string> {
  await page.waitForFunction(
    (previous) => {
      const shown = (globalThis as { __zero?: Stats }).__zero?.shown;
      return Boolean(shown) && shown !== previous;
    },
    from,
    { timeout: KEYFRAME_MS }
  );
  return (await stats(page))?.shown ?? '';
}

/**
 * Activate the screen's first answer once the step into it has settled - an
 * answer is only live on a settled screen - the slide's length twice over.
 */
async function activateFirst(page: Page): Promise<void> {
  await page.waitForTimeout(ZERO_DOM_LIMITS.present.slideMs * 2);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
}

type Rgb = readonly [number, number, number];

/** A2's marker keyframes: the opening painted flat in one colour, every other screen in another. */
const MARKERS: { readonly opening: Rgb; readonly rest: Rgb } = {
  opening: [214, 48, 40],
  rest: [36, 72, 212],
};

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

interface Reading {
  /** Each channel's median over every pixel. */
  readonly median: Rgb;
  /** The farthest any pixel strays from the median, in 8-bit levels. */
  readonly spread: number;
  /** The farthest any pixel strays from the mixes of `between`'s two colours. */
  readonly offMix: number;
}

/**
 * Every pixel of a screenshot, read in a blank page - not in the surface's
 * document, and with no image library.
 */
const read = (helper: Page, png: Buffer, between: readonly [Rgb, Rgb] | null) =>
  helper.evaluate(
    async ({ b64, between: mixes }): Promise<Reading> => {
      const bitmap = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${b64}`)).blob()
      );
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('2D canvas is unavailable');
      context.drawImage(bitmap, 0, 0);
      const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
      const histograms = [0, 1, 2].map(() => new Array<number>(256).fill(0));
      for (let i = 0; i < data.length; i += 4) {
        for (let c = 0; c < 3; c += 1) histograms[c][data[i + c]] += 1;
      }
      const half = data.length / 8;
      const median = histograms.map((histogram) => {
        let seen = 0;
        return histogram.findIndex((count) => (seen += count) >= half);
      }) as unknown as Rgb;
      const distance = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      const offSegment = (p: Rgb, [a, b]: readonly [Rgb, Rgb]) => {
        const ab = [0, 1, 2].map((c) => b[c] - a[c]);
        const length = ab.reduce((sum, v) => sum + v * v, 0);
        const along = [0, 1, 2].reduce((sum, c) => sum + (p[c] - a[c]) * ab[c], 0);
        // A segment of one colour is that colour: the nearest mix is itself.
        const t = length ? Math.min(1, Math.max(0, along / length)) : 0;
        return distance(p, [0, 1, 2].map((c) => a[c] + t * ab[c]) as unknown as Rgb);
      };
      let spread = 0;
      let offMix = 0;
      for (let i = 0; i < data.length; i += 4) {
        const pixel: Rgb = [data[i], data[i + 1], data[i + 2]];
        spread = Math.max(spread, distance(pixel, median));
        if (mixes) offMix = Math.max(offMix, offSegment(pixel, mixes));
      }
      return { median, spread, offMix };
    },
    { b64: png.toString('base64'), between }
  );

/**
 * Counts every texture upload the page makes, by its source: A2 allows only
 * keyframes, decoded to ImageBitmaps; any other upload path counts as other.
 */
const countUploads = () => {
  const record = { sources: [] as string[], other: 0 };
  (globalThis as { __uploads?: typeof record }).__uploads = record;
  const proto = WebGL2RenderingContext.prototype as unknown as Record<
    string,
    (...args: unknown[]) => unknown
  >;
  const texImage2D = proto.texImage2D;
  proto.texImage2D = function (this: unknown, ...args: unknown[]) {
    const source = args.at(-1);
    record.sources.push(
      typeof source === 'object' && source !== null ? source.constructor.name : typeof source
    );
    return texImage2D.apply(this, args);
  };
  for (const name of [
    'texSubImage2D',
    'texImage3D',
    'texSubImage3D',
    'copyTexImage2D',
    'copyTexSubImage2D',
    'compressedTexImage2D',
    'compressedTexSubImage2D',
  ]) {
    const original = proto[name];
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

// Stable Chrome, headed, on the device's GPU, as residents run it (§10): headless
// Chrome takes another compositing path, which measures the environment.
test.use({
  channel: 'chrome',
  headless: false,
  viewport: { width: 1440, height: 900 },
  launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist'] },
});

test.describe('zero-DOM surface', () => {
  test.beforeEach(async ({ request }) => {
    const response = await request.get('/zero');
    test.skip(response.status() === 404, 'the surface is not enabled (ZERO_DOM_ENABLED)');
  });

  test('A1: the document is html, an empty head and a body holding one canvas', async ({
    page,
  }) => {
    const response = await page.goto('/zero');
    expect(response?.headers()['content-security-policy']).toContain("default-src 'none'");
    expect(response?.headers()['x-robots-tag']).toContain('noindex');
    await page.waitForFunction(() => document.querySelector('canvas') !== null);
    await expectCensus(page);
  });

  test('A2: nothing before the first keyframe, then only keyframes resampled', async ({
    page,
    context,
  }) => {
    test.setTimeout(KEYFRAME_MS * 4);
    const { slideMs } = ZERO_DOM_LIMITS.present;
    const helper = await context.newPage();
    await page.addInitScript(countUploads);
    // A stand-in for the service: the first answer waits until the canvas has
    // been read with nothing painted; every answer is a flat marker keyframe.
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    let sent = 0;
    await page.routeWebSocket(/\/ws$/, (socket) => {
      socket.onMessage(async (message) => {
        if (typeof message === 'string') return;
        const length = message.readUInt32BE(0);
        const header = JSON.parse(message.subarray(4, 4 + length).toString('utf8')) as {
          type: string;
          revision: number;
          scene: string;
          size: [number, number];
        };
        if (header.type !== 'render') return;
        await held;
        const marker = header.scene.startsWith('opening.') ? MARKERS.opening : MARKERS.rest;
        const jpeg = await paint(helper, marker, header.size);
        sent += 1;
        socket.send(
          Buffer.from(packMessage({ type: 'frame', revision: header.revision, latencyMs: 0 }, jpeg))
        );
      });
    });

    await page.goto('/zero?s=opening.0');
    await page.waitForFunction(() => document.querySelector('canvas') !== null);
    await page.waitForTimeout(slideMs * 2);
    // Before the first keyframe the canvas presents nothing: the page is one flat colour.
    expect((await read(helper, await page.screenshot(), null)).spread).toBe(0);

    release();
    expect(await shownAfter(page, '')).toBe('opening.0');
    await page.waitForTimeout(slideMs * 2);
    const opening = await read(helper, await page.screenshot(), null);

    await page.keyboard.press('ArrowDown');
    const moving: Buffer[] = [];
    for (const started = Date.now(); Date.now() - started < slideMs * 2; ) {
      moving.push(await page.screenshot());
    }
    await shownAfter(page, 'opening.0');
    await page.waitForTimeout(slideMs * 2);
    const rest = await read(helper, await page.screenshot(), null);

    // The markers arrive distinguishable, and every pixel between them - still,
    // sliding or lifted - is a mix of the two: no colour of the canvas's own.
    expect(Math.hypot(...opening.median.map((c, i) => c - rest.median[i]))).toBeGreaterThan(
      opening.spread + rest.spread
    );
    // A mix strays no further than the markers' own pixels do, give one level of
    // rounding per channel.
    const tolerance = Math.max(opening.spread, rest.spread) + Math.sqrt(3);
    let reachedRest = 0;
    for (const shot of moving) {
      const { offMix } = await read(helper, shot, [opening.median, rest.median]);
      expect(offMix).toBeLessThanOrEqual(tolerance);
      const fromOpening = await read(helper, shot, [opening.median, opening.median]);
      reachedRest = Math.max(reachedRest, fromOpening.offMix);
    }
    // The shots saw the step: some pixel left the opening's colour.
    expect(reachedRest).toBeGreaterThan(tolerance);

    const uploads = await page.evaluate(
      () => (globalThis as { __uploads?: { sources: string[]; other: number } }).__uploads
    );
    expect(uploads?.other).toBe(0);
    expect(uploads?.sources.length).toBeGreaterThan(0);
    expect(uploads?.sources.length).toBeLessThanOrEqual(sent);
    expect(new Set(uploads?.sources)).toEqual(new Set(['ImageBitmap']));
    await expectCensus(page);
  });

  test.describe('with the model', () => {
    // One resident at a time: the service renders one scene at a time (its
    // latest-wins slot) on one GPU, so windows side by side measure each other.
    test.describe.configure({ mode: 'serial' });

    test.beforeAll(async () => {
      test.skip(!(await serviceUp()), 'the diffusion service is not up');
    });

    for (const locale of ['', '/en']) {
      test(`A4 and A1: steps, history and reload return the same screen (${locale || 'he'})`, async ({
        page,
      }) => {
        test.setTimeout(KEYFRAME_MS * 8);
        await page.goto(`${locale}/zero`);
        const first = await shownAfter(page, '');
        await page.keyboard.press('ArrowDown');
        const second = await shownAfter(page, first);
        expect(new URL(page.url()).searchParams.get('s')).toBe(second);
        await expectCensus(page);

        await page.mouse.move(720, 450);
        await page.mouse.wheel(0, 240);
        const third = await shownAfter(page, second);
        await expectCensus(page);

        await page.goBack();
        expect(await shownAfter(page, third)).toBe(second);
        await page.goForward();
        expect(await shownAfter(page, second)).toBe(third);
        await page.reload();
        expect(await shownAfter(page, '')).toBe(third);
        await expectCensus(page);
      });
    }

    test("A4: the device's position is asked about, then the reader's town is read", async ({
      page,
      context,
    }) => {
      test.setTimeout(KEYFRAME_MS * 6);
      await context.grantPermissions(['geolocation']);
      await context.setGeolocation(RAANANA);
      await page.goto('/zero?s=locality.0');
      expect(await shownAfter(page, '')).toBe('locality.0');
      // The first choice is the device's position; Tab focuses it, Enter asks.
      await activateFirst(page);
      expect(await shownAfter(page, 'locality.0')).toBe('locality-confirm.0');
      await expectCensus(page);

      // Yes: the town is the reader's own, and its day opens.
      await activateFirst(page);
      const start = await shownAfter(page, 'locality-confirm.0');
      expect(start.startsWith('opening.')).toBe(false);
      expect(new URL(page.url()).searchParams.get('m')).toBe(RAANANA.town);
      expect(await page.evaluate(() => localStorage.getItem('taruu.municipality'))).toBe(
        RAANANA.town
      );
      await expectCensus(page);

      // The link carries the town: a reload opens the same screen of the same day.
      await page.reload();
      expect(await shownAfter(page, '')).toBe(start);
    });

    test('A3: every version holds the rate while stepped through and pointed at', async ({
      page,
    }) => {
      test.setTimeout(VERSIONS.length * (KEYFRAME_MS + WORKLOAD_MS * 2));
      for (const version of VERSIONS) {
        await page.goto(`/zero?v=${version.id}`);
        let shown = await shownAfter(page, '');
        const before = await stats(page);
        const started = Date.now();
        await page.evaluate(() => {
          const zero = (globalThis as { __zero?: { worstGapMs: number } }).__zero;
          if (zero) zero.worstGapMs = 0;
        });
        for (let sweep = 0; Date.now() - started < WORKLOAD_MS; sweep += 1) {
          for (let x = 80; x < 1360; x += 160) await page.mouse.move(x, 300 + (sweep % 3) * 150);
          // Down, then back up: a step always lands, however short the day.
          if (sweep % 4 === 3) {
            await page.keyboard.press(sweep % 8 === 3 ? 'ArrowDown' : 'ArrowUp');
            shown = await shownAfter(page, shown);
          }
        }
        const after = await stats(page);
        const seconds = (Date.now() - started) / 1000;
        const fps = ((after?.frames ?? 0) - (before?.frames ?? 0)) / seconds;
        expect(fps, `${version.id} presented frames per second`).toBeGreaterThanOrEqual(MIN_FPS);
        expect(after?.worstGapMs, `${version.id} worst frame gap`).toBeLessThanOrEqual(MAX_GAP_MS);
        await expectCensus(page);
      }
    });
  });
});
