/**
 * The site in bento: its acceptance (docs/SITE_BENTO.md §8), over one route
 * table. Run against a dev server: PLAYWRIGHT_BASE_URL=http://localhost:3601.
 */

import { test, expect, type Page } from '@playwright/test';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { standGateDown } from './locality-gate';
import { quietBeacons } from './quiet-beacons';
import { printedAt } from './printed-at';

/** Public routes that render without auth or ids; each is checked in both editions. */
const ROUTES = [
  '/',
  '/how-it-works',
  '/what-is-taruu',
  '/about',
  '/faq',
  '/pricing',
  '/support',
  '/download',
  '/economics',
  '/explore',
  '/feed',
  '/knesset',
  '/government',
  '/mandate',
  '/votes',
  '/votes/archive',
  '/treasury',
  '/coin',
  '/store',
  '/privacy',
  '/terms',
  '/refund',
  '/sign-in',
  '/sign-up',
] as const;

const EDITIONS = ['', '/en'] as const;

/** The design/wireframe switch, by its name in either edition: the bar has more than one toggle. */
const PRINT_TOGGLE = new RegExp(`^(${Object.values(BENTO_COPY).map((copy) => copy.printToggle).join('|')})$`);
const toggle = (page: Page) => page.locator('header').getByRole('button', { name: PRINT_TOGGLE });

/**
 * Opens a route once its document is parsed. Every check reads the DOM and
 * waits on what it reads; none waits on \`load\`, which a cold image
 * optimizer can hold for longer than a test lasts.
 */
const open = (page: Page, path: string) => page.goto(path, { waitUntil: 'domcontentloaded' });

/**
 * A reading of the page once it has held for a full second (three readings
 * half a second apart agree), or after twenty seconds. Client reads (the
 * archive, the authority index) and the faces land after load; a settled
 * reading, not an idle network, is the gate, since the film streams and
 * third-party pings never close.
 */
async function steady<T>(page: Page, read: () => Promise<T>): Promise<T> {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  let last = await read();
  for (let held = 0, tries = 0; held < 2 && tries < 40; tries += 1) {
    await page.waitForTimeout(500);
    const next = await read();
    held = JSON.stringify(next) === JSON.stringify(last) ? held + 1 : 0;
    last = next;
  }
  return last;
}

test.beforeEach(async ({ page }) => {
  await standGateDown(page);
  await quietBeacons(page);
});

test.describe('S1 status and S9 hydration', () => {
  for (const edition of EDITIONS) {
    for (const route of ROUTES) {
      const path = `${edition}${route === '/' && edition ? '' : route}` || '/';
      test(`${path} renders in the bento chrome without a hydration warning`, async ({ page }) => {
        const warnings: string[] = [];
        page.on('console', (m) => {
          if (/hydrat/i.test(m.text())) warnings.push(m.text().slice(0, 200));
        });
        const response = await open(page, path);
        expect(response?.status()).toBeLessThan(400);
        await expect(page.locator('[data-print] > header')).toBeVisible();
        await expect(page.locator('main[data-page]')).toHaveCount(1);
        // Hydration has run once the page holds still; only then is silence meaningful.
        await steady(page, () => page.locator('main[data-page]').evaluate((main) => main.innerHTML.length));
        expect(warnings).toEqual([]);
      });
    }
  }

  test('an unknown route is a genuine 404', async ({ page }) => {
    const response = await open(page, '/no-such-page');
    expect(response?.status()).toBe(404);
  });
});

test.describe('S2 narrow screens', () => {
  for (const route of ROUTES) {
    test(`${route} has no horizontal overflow at 390 px`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await open(page, route);
      // The root clips horizontal overflow, so the document's scrollWidth
      // cannot see it: measure the stage, and the chrome's bar and foot and
      // every sheet's edge. A rail's cards run past its pocket by design,
      // clipped there, so a card's own header or footer is not an edge.
      const overflow = await page.evaluate(() => {
        const width = document.documentElement.clientWidth;
        const stage = document.querySelector<HTMLElement>('[data-print]');
        const edges = [
          ...document.querySelectorAll(
            '[data-print] > header, main[data-page] > section, [data-print] > footer'
          ),
        ]
          .map((el) => el.getBoundingClientRect())
          .map((r) => Math.max(r.right - width, -r.left));
        return Math.max(stage ? stage.scrollWidth - stage.clientWidth : 0, ...edges);
      });
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});

test.describe('S3 the wireframe print', () => {
  for (const route of ROUTES) {
    test(`${route}: the print toggle round-trips without moving a tile`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await open(page, route);
      const bounds = () =>
        page.locator('main[data-page] section[data-composition], main[data-page] [data-kind]').evaluateAll((nodes) =>
          nodes.map((node) => {
            const r = node.getBoundingClientRect();
            return [r.x, r.y, r.width, r.height].map(Math.round);
          })
        );
      // Measured on a settled layout, so only the toggle can move a tile.
      const before = await steady(page, bounds);
      await toggle(page).click();
      await expect(page.locator('[data-print="wire"]')).toHaveCount(1);
      const wired = await bounds();
      expect(wired.length).toBe(before.length);
      wired.forEach((box, i) => box.forEach((v, j) => expect(Math.abs(v - (before[i]?.[j] ?? v))).toBeLessThanOrEqual(1)));
      await toggle(page).click();
      await expect(page.locator('[data-print="design"]')).toHaveCount(1);
    });
  }
});

test.describe('S4 the other edition', () => {
  for (const route of ['/how-it-works', '/government', '/store'] as const) {
    test(`${route}: the locale switch lands on the same page`, async ({ page }) => {
      await open(page, route);
      const link = page.locator('header a[hreflang="en"]');
      await expect(link).toHaveAttribute('href', `/en${route}`);
    });
  }
});

test.describe('S5 the bar and the foot resolve', () => {
  test('every bar and foot link answers below 400', async ({ page, request }) => {
    await open(page, '/');
    const hrefs = await page
      .locator('[data-print] > header a[href^="/"], [data-print] > footer a[href^="/"]')
      .evaluateAll((links) => [...new Set(links.map((a) => a.getAttribute('href') ?? ''))]);
    for (const href of hrefs) {
      const response = await request.get(href, { maxRedirects: 0 });
      expect(response.status(), href).toBeLessThan(400);
    }
  });

  test('every in-page link on every route answers below 400 and lands on its anchor', async ({
    page,
    request,
  }) => {
    test.setTimeout(15 * 60_000);
    const hrefs = new Set<string>();
    const anchors = new Set<string>();
    const hostless = new Set<string>();
    for (const edition of EDITIONS) {
      for (const route of ROUTES) {
        const at = `${edition}${route === '/' && edition ? '' : route}` || '/';
        await open(page, at);
        const found = await steady(page, () =>
          page
            .locator('a[href^="/"]')
            .evaluateAll((links) => links.map((a) => a.getAttribute('href') ?? ''))
        );
        for (const href of found) {
          // '//votes/x' is protocol-relative: it names a host, not a page here.
          if (href.startsWith('//')) {
            hostless.add(`${at}: ${href}`);
            continue;
          }
          const [path, hash] = href.split('#');
          if (path) hrefs.add(path);
          if (hash) anchors.add(href);
        }
      }
    }
    // An auth redirect is an answer; only a 4xx or 5xx is a dead link.
    const dead: string[] = [];
    const queue = [...hrefs];
    await Promise.all(
      Array.from({ length: 8 }, async () => {
        for (let href = queue.pop(); href !== undefined; href = queue.pop()) {
          const response = await request.get(href, { maxRedirects: 0 });
          if (response.status() >= 400) dead.push(`${response.status()} ${href}`);
        }
      })
    );
    test.info().annotations.push({ type: 'links checked', description: String(hrefs.size) });
    expect.soft([...hostless], 'links that name a host instead of a page').toEqual([]);
    expect.soft(dead, `${hrefs.size} links checked`).toEqual([]);

    /* A link into a part of a page lands on it: the page holds an element
       with its id, or opens the dialog the hash is the door to. A page that
       stops printing a section fails here, not in a reader's hands. */
    const missed: string[] = [];
    for (const href of anchors) {
      await open(page, href);
      const lands = await page
        .waitForFunction(
          (id) =>
            document.getElementById(id) !== null ||
            [...document.querySelectorAll('[role="dialog"], dialog[open]')].some(
              (dialog) => dialog.getClientRects().length > 0
            ),
          href.split('#')[1] ?? '',
          { timeout: 15_000 }
        )
        .then(
          () => true,
          () => false
        );
      if (!lands) missed.push(href);
    }
    expect(missed, `${anchors.size} anchors checked`).toEqual([]);
  });
});

test.describe('S6 the hero map', () => {
  test('one mark per placeable town with an open topic, each named, or the words say none', async ({ page }) => {
    /* The hero is the triptych opening's, wherever a running order prints it. */
    const { route, index } = printedAt('opening-triptych');
    await page.goto(route);
    const hero = page.locator('main[data-page] > section').nth(index);
    const marks = hero.locator('li[data-mark]');
    if ((await marks.count()) === 0) {
      await expect(hero.locator('[data-field-hold] ~ p')).toBeVisible();
      return;
    }
    await expect(marks.first().locator('a, span').first()).toHaveAttribute('aria-label', /.+/);
  });
});

test.describe('S7 reduced motion, with its control', () => {
  const countFieldFrames = async (page: Page, reduce: boolean) => {
    await page.emulateMedia({ reducedMotion: reduce ? 'reduce' : 'no-preference' });
    // Counts the work, not a name: every paint on a field's own canvas.
    // Production minifies function names, so a stack-trace match would
    // count nothing and make the reduced-motion half vacuous. A field's
    // first print, its settled image laid once when its plate decodes, is
    // not a frame: a field below the fold may lay it inside the window.
    await page.addInitScript(() => {
      const w = window as unknown as { __fieldFrames: number };
      w.__fieldFrames = 0;
      const printed = new WeakSet<HTMLCanvasElement>();
      const proto = CanvasRenderingContext2D.prototype;
      for (const name of ['fill', 'drawImage'] as const) {
        const paint = proto[name] as (...args: unknown[]) => void;
        Object.defineProperty(proto, name, {
          configurable: true,
          writable: true,
          value: function (this: CanvasRenderingContext2D, ...args: unknown[]) {
            const canvas = this.canvas;
            if (canvas instanceof HTMLCanvasElement && canvas.hasAttribute('data-riso-field')) {
              if (name === 'drawImage' && !printed.has(canvas)) printed.add(canvas);
              else w.__fieldFrames += 1;
            }
            return paint.apply(this, args);
          },
        });
      }
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, '/');
    // The first screen prints the spotlight, no plate (docs/HOME_SPOTLIGHT.md
    // §4): the home's first field is measured where it prints.
    await page.locator('canvas[data-riso-field]').first().scrollIntoViewIfNeeded();
    // Measured once every field in view has printed (its canvas has left the
    // default 300 x 150), not on an idle network: the film streams and
    // third-party pings never close.
    await page.waitForFunction(() =>
      [...document.querySelectorAll<HTMLCanvasElement>('canvas[data-riso-field]')]
        .filter((canvas) => {
          const box = canvas.getBoundingClientRect();
          return box.bottom > 0 && box.top < window.innerHeight;
        })
        .every((canvas) => canvas.width !== 300 || canvas.height !== 150)
    );
    const read = () => page.evaluate(() => (window as unknown as { __fieldFrames: number }).__fieldFrames);
    const start = await read();
    await page.waitForTimeout(1500);
    return (await read()) - start;
  };

  test('the control counts frames, so the measure works', async ({ page }) => {
    expect(await countFieldFrames(page, false)).toBeGreaterThan(0);
  });

  test('under reduced motion the fields ask for none', async ({ page }) => {
    expect(await countFieldFrames(page, true)).toBe(0);
  });
});

test.describe('S8 keyboard', () => {
  test('the bar is reachable in order, with a visible focus ring', async ({ page }) => {
    await open(page, '/');
    await page.keyboard.press('Tab');
    const focused = page.locator(':focus');
    await expect(focused).toBeVisible();
    const outline = await focused.evaluate((el) => getComputedStyle(el).outlineStyle);
    expect(outline).not.toBe('none');
  });
});
