/**
 * The zero-DOM surface's browser acceptance (docs/ZERO_DOM.md §1, §10): A1 the
 * DOM census after boot and after every step, A3 the frame rate while a
 * resident steps and points with the model rendering, A4 keys, wheel, Back,
 * Forward and reload returning to the same screen, in both locales.
 *
 * Runs against a dev or preview server with the surface enabled
 * (ZERO_DOM_ENABLED=true). A1 needs nothing else; A3 and A4 need keyframes, so
 * they run only where the diffusion service the server names
 * (ZERO_DOM_DIFFUSION_URL) answers its health check - a missing service
 * measures the environment, not the surface.
 */

import { test, expect, type Page } from '@playwright/test';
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
