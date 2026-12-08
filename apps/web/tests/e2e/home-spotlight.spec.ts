/**
 * The spotlight's acceptance (docs/HOME_SPOTLIGHT.md §7, S3 to S8): the open
 * votes at the centre of the home's first screen, standing on the notched
 * opening's plate. The record is checked as it stands; the demo (`?demo=1`,
 * demo-booth.ts) holds the motion, the cuts and the live signals at any
 * time. Run against a production build:
 * PLAYWRIGHT_BASE_URL=http://localhost:3602.
 */

import { expect, test, type Locator, type Page } from '@playwright/test';
import { press } from '@sync/design-tokens/press';
import { DEMO_BOOTH, DEMO_BOOTH_PACE } from '@sync/civic/living-consensus/demo-booth';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { BREAKDOWN_COPY } from '@sync/civic/press/Breakdown.copy';
import { LIVE_TALLY_COPY } from '@sync/civic/press/LiveTally.copy';
import { SPOTLIGHT_COPY } from '@sync/civic/press/Spotlight.copy';
import { standGateDown } from './locality-gate';
import { quietBeacons } from './quiet-beacons';

const WIDE = { width: 1440, height: 900 } as const;
const NARROW = { width: 390, height: 844 } as const;
const EDITIONS = [
  { locale: 'he', path: '/' },
  { locale: 'en', path: '/en' },
] as const;

/** A move's travel and a few frames: the spotlight has settled. */
const SETTLED_MS = press.motion.durationRevealMs + 400;
/** Long enough for every demo vote to take several ballots. */
const SEVERAL_BALLOTS_MS = DEMO_BOOTH_PACE.tickMs * DEMO_BOOTH.length * 2;

const sheetOf = (page: Page): Locator => page.locator('[data-composition="spotlight"]');
/** The carousel's region: the stage on the plate, named by the head (§3.7). */
const carouselOf = (page: Page): Locator =>
  sheetOf(page).locator('[role="region"][aria-roledescription]');
const slidesOf = (page: Page): Locator => sheetOf(page).locator('[data-vote]');
const leadOf = (page: Page): Locator => sheetOf(page).locator('[data-spot="lead"]');
const leadFaceOf = (page: Page): Locator => leadOf(page).locator('[class*="leadFace"]');

/**
 * What of the stage leaves its plate (§3.1): each shown face (the
 * spotlight's, and where the cascade stands beside it, the cascade's) that
 * is not wholly inside the slab, or that covers the slab's notch.
 */
const spillsOf = (page: Page, cascade: boolean): Promise<string[]> =>
  sheetOf(page).evaluate((sheet, withCascade) => {
    const slab = sheet.querySelector(':scope > [data-area="slab"]');
    const notch = slab?.querySelector(':scope > [data-corner]');
    if (!slab || !notch) return ['the sheet prints no slab with its notch'];
    const plate = slab.getBoundingClientRect();
    const cut = notch.getBoundingClientRect();
    const faces = [
      ...sheet.querySelectorAll('[data-spot="lead"] [class*="leadFace"]'),
      ...(withCascade
        ? sheet.querySelectorAll('[data-spot="cascade"] [class*="cascadeFace"]')
        : []),
    ];
    return faces.flatMap((face) => {
      const box = face.getBoundingClientRect();
      const vote = face.closest('[data-vote]')?.getAttribute('data-vote') ?? '?';
      const inside =
        box.left >= plate.left - 0.5 &&
        box.right <= plate.right + 0.5 &&
        box.top >= plate.top - 0.5 &&
        box.bottom <= plate.bottom + 0.5;
      const covers =
        box.left < cut.right &&
        box.right > cut.left &&
        box.top < cut.bottom &&
        box.bottom > cut.top;
      return [
        ...(inside ? [] : [`${vote} leaves the slab`]),
        ...(covers ? [`${vote} covers the notch`] : []),
      ];
    });
  }, cascade);

const idsOf = (page: Page): Promise<string[]> =>
  slidesOf(page).evaluateAll((slides) =>
    slides.map((slide) => slide.getAttribute('data-vote') ?? '')
  );

/** The spotlight's vote as the page prints it and as its link names it. */
const spotlightOf = async (page: Page) => ({
  lead: await leadOf(page).getAttribute('data-vote'),
  hash: await page.evaluate(() => window.location.hash),
});

/** Counts every layout shift the reader did not cause, from the first paint on. */
const watchShifts = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { __cls: number };
    w.__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as unknown as {
        value: number;
        hadRecentInput: boolean;
      }[]) {
        if (!entry.hadRecentInput) w.__cls += entry.value;
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });

const shiftsOf = (page: Page): Promise<number> =>
  page.evaluate(() => (window as unknown as { __cls: number }).__cls);

/** The demo spotlight, once it has taken the record's place after hydration. */
const openDemo = async (
  page: Page,
  path = '/',
  screen: { width: number; height: number } = WIDE
) => {
  await page.setViewportSize(screen);
  await page.goto(`${path}${path.includes('?') ? '&' : '?'}demo=1`, {
    waitUntil: 'domcontentloaded',
  });
  await expect(slidesOf(page)).toHaveCount(DEMO_BOOTH.length, { timeout: 20_000 });
  await expect(leadOf(page)).toHaveAttribute('data-vote', DEMO_BOOTH[0]?.id ?? '');
};

test.beforeEach(async ({ page }) => {
  await standGateDown(page);
  await quietBeacons(page);
});

/* ---- S3 the first screen -------------------------------------------------- */

test.describe('S3 the first screen prints the spotlight', () => {
  for (const screen of [WIDE, NARROW]) {
    test(`${screen.width}: the card wholly in view on its plate, its action above the fold, one h1, nothing clipped`, async ({
      page,
    }) => {
      const warnings: string[] = [];
      page.on('console', (message) => {
        if (/hydrat/i.test(message.text())) warnings.push(message.text().slice(0, 200));
      });
      await watchShifts(page);
      await page.setViewportSize(screen);
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('main[data-page] > section').first()).toHaveAttribute(
        'data-composition',
        'spotlight'
      );
      test.skip((await slidesOf(page).count()) === 0, 'no vote is open in this environment');
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.waitForTimeout(1500);

      const fit = await leadFaceOf(page).evaluate((face) => {
        const box = face.getBoundingClientRect();
        const act = [...face.querySelectorAll('a')].at(-1)?.getBoundingClientRect();
        return {
          top: box.top,
          bottom: box.bottom,
          left: box.left,
          right: box.right,
          act: act?.bottom ?? Infinity,
          width: document.documentElement.clientWidth,
        };
      });
      expect(fit.top).toBeGreaterThanOrEqual(0);
      expect(fit.bottom).toBeLessThanOrEqual(screen.height);
      expect(fit.left).toBeGreaterThanOrEqual(0);
      expect(fit.right).toBeLessThanOrEqual(fit.width);
      expect(fit.act).toBeLessThanOrEqual(screen.height);
      // Fitted in: on the plate, clear of its notch; the cascade stands beside it on a wide screen.
      expect(await spillsOf(page, screen === WIDE)).toEqual([]);

      // A plate clips by design (its field, the notch's display face), as the
      // sheets' oracle holds it (H3); what stands on it is held by spillsOf.
      const clipped = await sheetOf(page).evaluate((sheet) =>
        [...sheet.querySelectorAll<HTMLElement>(':scope > [data-area]')]
          .filter(
            (tile) =>
              tile.dataset.kind !== 'media' &&
              (tile.scrollWidth > tile.clientWidth + 1 || tile.scrollHeight > tile.clientHeight + 1)
          )
          .map((tile) => tile.dataset.area)
      );
      expect(clipped).toEqual([]);
      // The page's one h1 is the reminder's headline, outside the carousel;
      // the head is the h2 that names it, and its controls name its track.
      await expect(page.locator('h1')).toHaveCount(1);
      await expect(sheetOf(page).locator(':scope > [data-area="lede"] h1')).toHaveCount(1);
      await expect(carouselOf(page)).toHaveCount(1);
      await expect(carouselOf(page).locator('h1')).toHaveCount(0);
      const head = await carouselOf(page).getAttribute('aria-labelledby');
      expect(head).toBeTruthy();
      await expect(page.locator(`[id="${head}"]`)).toHaveJSProperty('tagName', 'H2');
      const moves = sheetOf(page).getByRole('button', { name: SPOTLIGHT_COPY.he.next });
      if ((await moves.count()) > 0) {
        const track = await moves.getAttribute('aria-controls');
        expect(track).toBeTruthy();
        await expect(carouselOf(page).locator(`[id="${track}"]`)).toHaveCount(1);
      }
      expect(warnings).toEqual([]);
      expect(await shiftsOf(page)).toBeLessThan(0.1);
    });
  }

  test('a hash-restored load opens on its vote and shifts nothing', async ({ page }) => {
    await page.setViewportSize(WIDE);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const ids = await idsOf(page);
    test.skip(ids.length < 3, 'fewer than three votes are open in this environment');
    const id = ids[2] ?? '';
    await watchShifts(page);
    // A load, not a move within the page: the link opens a fresh document.
    await page.goto('about:blank');
    await page.goto(`/#v=${id}`, { waitUntil: 'domcontentloaded' });
    await expect(leadOf(page)).toHaveAttribute('data-vote', id);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.waitForTimeout(1500);
    expect(await shiftsOf(page)).toBeLessThan(0.1);
  });
});

/* ---- S4 moving the spotlight ---------------------------------------------- */

test.describe('S4 moving the spotlight', () => {
  for (const { locale, path } of EDITIONS) {
    const t = SPOTLIGHT_COPY[locale];
    // The next vote stands on the inline end: left in Hebrew, right in English.
    const nextKey = locale === 'he' ? 'ArrowLeft' : 'ArrowRight';
    const backKey = locale === 'he' ? 'ArrowRight' : 'ArrowLeft';

    test(`${path}: the controls, the keys and a cascade card move it in the reading direction`, async ({
      page,
    }) => {
      await openDemo(page, path);
      const ids = await idsOf(page);
      const sheet = sheetOf(page);
      const length = await page.evaluate(() => window.history.length);
      const said = sheet.locator('[aria-live="polite"]');

      // The next card stands on the reading direction's side of the spotlight.
      const centreOf = (id: string) =>
        sheet
          .locator(`[data-vote="${id}"]`)
          .evaluate(
            (slide) => slide.getBoundingClientRect().left + slide.getBoundingClientRect().width / 2
          );
      const [leadX, nextX] = [await centreOf(ids[0] ?? ''), await centreOf(ids[1] ?? '')];
      expect(locale === 'he' ? nextX < leadX : nextX > leadX).toBe(true);

      const previous = sheet.getByRole('button', { name: t.previous });
      const next = sheet.getByRole('button', { name: t.next });
      // The set turns as a wheel: no control is ever spent.
      await expect(previous).not.toHaveAttribute('aria-disabled', 'true');

      await next.click();
      expect(await spotlightOf(page)).toEqual({ lead: ids[1], hash: `#v=${ids[1]}` });
      await expect(said).toHaveText(
        `${t.position({ value: 2, text: '2' }, { value: ids.length, text: String(ids.length) })}: ${DEMO_BOOTH[1]?.title}`
      );

      await next.focus();
      await page.keyboard.press(nextKey);
      expect(await spotlightOf(page)).toEqual({ lead: ids[2], hash: `#v=${ids[2]}` });
      await page.keyboard.press(backKey);
      await page.keyboard.press(backKey);
      expect(await spotlightOf(page)).toEqual({ lead: ids[0], hash: `#v=${ids[0]}` });
      // At the first vote the set comes round: a step back lands on the last.
      await page.keyboard.press(backKey);
      expect((await spotlightOf(page)).lead).toBe(ids[ids.length - 1]);
      await page.keyboard.press(nextKey);
      expect((await spotlightOf(page)).lead).toBe(ids[0]);

      // A cascade card is a button that brings its vote, and holds no link.
      // It is pressed where it shows: its outer edge, past the card before it.
      const card = sheet.getByRole('button', { name: t.bring(DEMO_BOOTH[2]?.title ?? '') });
      await expect(card.locator('a')).toHaveCount(0);
      // Measured once the last move has settled: a card still travelling stands elsewhere.
      await page.waitForTimeout(SETTLED_MS);
      const box = await card.boundingBox();
      if (!box) throw new Error('the cascade card prints no box');
      const edge = locale === 'he' ? box.x + 16 : box.x + box.width - 16;
      await page.mouse.click(edge, box.y + box.height / 4);
      expect(await spotlightOf(page)).toEqual({ lead: ids[2], hash: `#v=${ids[2]}` });

      expect(await page.evaluate(() => window.history.length)).toBe(length);
    });
  }

  test('a reload opens on the linked vote; an unknown one opens on the first', async ({ page }) => {
    const linked = DEMO_BOOTH[3]?.id ?? '';
    await openDemo(page);
    await sheetOf(page).getByRole('button', { name: SPOTLIGHT_COPY.he.next }).click();
    await page.goto(`/?demo=1#v=${linked}`, { waitUntil: 'domcontentloaded' });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(slidesOf(page)).toHaveCount(DEMO_BOOTH.length, { timeout: 20_000 });
    await expect(leadOf(page)).toHaveAttribute('data-vote', linked);
    await page.goto('/?demo=1#v=00000000-0000-4000-8000-000000000000', {
      waitUntil: 'domcontentloaded',
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(slidesOf(page)).toHaveCount(DEMO_BOOTH.length, { timeout: 20_000 });
    await expect(leadOf(page)).toHaveAttribute('data-vote', DEMO_BOOTH[0]?.id ?? '');
  });
});

/* ---- S5 what the card prints ---------------------------------------------- */

test.describe('S5 the card', () => {
  test('the record: a vote with no ballots prints the empty state, no bar, no cuts sentence', async ({
    page,
  }) => {
    const t = SPOTLIGHT_COPY.he;
    await page.setViewportSize(WIDE);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    test.skip((await slidesOf(page).count()) === 0, 'no vote is open in this environment');
    const empties = sheetOf(page).locator('[class*="leadFace"]', { hasText: t.emptyTitle });
    test.skip((await empties.count()) === 0, 'every open vote has ballots in this environment');
    const face = empties.first();
    await expect(face.getByRole('img')).toHaveCount(0);
    await expect(face.getByRole('link', { name: t.actFirst })).toHaveCount(1);
    // While the questions are closed the server passes no floor: no cuts sentence.
    await expect(face.locator('p', { hasText: t.emptyBody })).toHaveText(t.emptyBody);
  });

  test('the demo: the bar, its legend and the cuts, printed and withheld rows, stamped in view', async ({
    page,
  }) => {
    const b = BREAKDOWN_COPY.he;
    await openDemo(page);
    const face = leadFaceOf(page);
    await expect(face.getByRole('img').first()).toHaveAttribute('aria-label', /\d+%/);
    await expect(face.locator('figcaption').first()).toContainText('%');
    const tabs = face.getByRole('tablist', { name: b.dimensionsLabel });
    await expect(tabs).toBeVisible({ timeout: 10_000 });
    // Some dimension prints a row and some row is withheld: both states print.
    const counts = { printed: 0, withheld: 0 };
    for (const tab of await tabs.getByRole('tab').all()) {
      await tab.click();
      const panel = face.getByRole('tabpanel');
      counts.printed += await panel.locator('li:not([data-withheld])').count();
      counts.withheld += await panel.locator('li[data-withheld]').count();
    }
    expect(counts.printed).toBeGreaterThan(0);
    expect(counts.withheld).toBeGreaterThan(0);
    await expect(sheetOf(page).getByText(LIVE_TALLY_COPY.he.demoStamp)).toBeInViewport();
    // The tallest card, its cuts printed, still stands wholly on the plate: the slab grows to hold it.
    expect(await spillsOf(page, true)).toEqual([]);
  });
});

/* ---- S6 motion and the pause ---------------------------------------------- */

/**
 * Counts the pulses printed from now on, and when the first came. A card
 * prints its pulse on both its faces and shows one, so a pulse counts on the
 * shown face only: one per ballot the reader sees.
 */
const watchBeats = (page: Page) =>
  sheetOf(page).evaluate((sheet) => {
    const w = window as unknown as { __beats: number[] };
    w.__beats = [];
    new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (
            node instanceof HTMLElement &&
            /beat/.test(node.className) &&
            getComputedStyle(node).visibility === 'visible'
          ) {
            w.__beats.push(performance.now());
          }
        }
      }
    }).observe(sheet, { childList: true, subtree: true });
  });

const beatsOf = (page: Page): Promise<number[]> =>
  page.evaluate(() => (window as unknown as { __beats: number[] }).__beats);

test.describe('S6 motion and the pause', () => {
  test('with motion allowed a ballot pulses its card, one card at a time', async ({ page }) => {
    await openDemo(page);
    await watchBeats(page);
    await page.waitForTimeout(SEVERAL_BALLOTS_MS);
    expect((await beatsOf(page)).length).toBeGreaterThan(0);
  });

  test('under reduced motion no card travels and nothing pulses', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openDemo(page);
    await watchBeats(page);
    await sheetOf(page).getByRole('button', { name: SPOTLIGHT_COPY.he.next }).click();
    const durations = await slidesOf(page).evaluateAll((slides) =>
      slides.map((slide) => getComputedStyle(slide).transitionDuration)
    );
    // No travel: none set, or the site's reduced-motion floor (a hundredth of a millisecond).
    const longest = Math.max(
      ...durations.flatMap((duration) => duration.split(',').map(parseFloat))
    );
    expect(longest).toBeLessThanOrEqual(0.001);
    await page.waitForTimeout(SEVERAL_BALLOTS_MS);
    expect(await beatsOf(page)).toEqual([]);
  });

  test('paused, a ballot moves nothing; resumed, the latest prints with no pulse', async ({
    page,
  }) => {
    await openDemo(page);
    const pause = page.getByRole('button', { name: BENTO_COPY.he.liveToggle });
    const figure = leadFaceOf(page).locator('[class*="figure"]').first();
    await pause.click();
    await expect(pause).toHaveAttribute('aria-pressed', 'true');
    const held = await figure.textContent();
    await watchBeats(page);
    await page.waitForTimeout(SEVERAL_BALLOTS_MS);
    expect(await figure.textContent()).toBe(held);
    expect(await beatsOf(page)).toEqual([]);

    await pause.click();
    await expect(figure).not.toHaveText(held ?? '');
    // The released frame is not an event the reader saw: at most the next
    // ballot's one pulse follows it, never one per card that took ballots.
    await page.waitForTimeout(DEMO_BOOTH_PACE.tickMs / 2);
    expect((await beatsOf(page)).length).toBeLessThanOrEqual(1);
  });
});

/* ---- S7 the headlines ----------------------------------------------------- */

test.describe('S7 the headlines', () => {
  test('no headline prints a pill mark; their figures print in the figure role', async ({
    page,
  }) => {
    await page.setViewportSize(WIDE);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.locator('main[data-page] > section').last().scrollIntoViewIfNeeded();
    // The opening's h1, the spotlight's head (the h2 that names it) and the board's heads.
    const named = await carouselOf(page).getAttribute('aria-labelledby');
    expect(named).toBeTruthy();
    const heads = page.locator(
      `[data-composition="spotlight"] h1, [id="${named}"], [data-section="national-board"] h2`
    );
    await expect(heads.first()).toBeVisible();
    const faults = await heads.evaluateAll((nodes) =>
      nodes.flatMap((head) => {
        const chips = head.querySelectorAll('[class*="chip"]').length;
        // Every digit is inside a figure run; none sits loose among the words.
        const loose = [...head.childNodes].some(
          (node) => node.nodeType === Node.TEXT_NODE && /\d/.test(node.textContent ?? '')
        );
        return chips > 0 || loose ? [head.textContent ?? ''] : [];
      })
    );
    expect(faults).toEqual([]);
  });
});

/* ---- S8 the cuts' read ---------------------------------------------------- */

const BREAKDOWN_READ = /\/api\/votes\/[^/]+\/breakdown/;

test.describe("S8 the cuts' read", () => {
  test('while the questions are closed the home makes no breakdown request', async ({ page }) => {
    const reads: string[] = [];
    page.on('request', (request) => {
      if (BREAKDOWN_READ.test(request.url())) reads.push(request.url());
    });
    await page.setViewportSize(WIDE);
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const next = sheetOf(page).getByRole('button', { name: SPOTLIGHT_COPY.he.next });
    if ((await next.count()) > 0) {
      await next.click();
      await next.click();
    }
    await page.waitForTimeout(SETTLED_MS * 2);
    expect(reads).toEqual([]);
  });

  test('on the demo, arrowing reads nothing until the spotlight settles', async ({ page }) => {
    const reads: string[] = [];
    page.on('request', (request) => {
      if (BREAKDOWN_READ.test(request.url())) reads.push(request.url());
    });
    await openDemo(page);
    const tabs = () => leadFaceOf(page).getByRole('tablist');
    await expect(tabs()).toBeVisible({ timeout: 10_000 });
    const next = sheetOf(page).getByRole('button', { name: SPOTLIGHT_COPY.he.next });
    await next.click();
    await next.click();
    await expect(tabs()).toHaveCount(0);
    await expect(tabs()).toBeVisible({ timeout: SETTLED_MS * 4 });
    expect(reads).toEqual([]);
  });
});
