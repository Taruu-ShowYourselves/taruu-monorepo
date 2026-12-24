/**
 * The live tally's acceptance on the booth (docs/LIVE_TALLY.md §8, L6 to
 * L8), on the bento study that prints it (`/bento/notch`; the home opens on
 * the spotlight, docs/HOME_SPOTLIGHT.md). The record's booth prints only
 * while votes are open; the demo booth (`?demo=1`, demo-booth.ts) is the
 * same booth on invented topics, fed by its own stream, so the booth's
 * layout and motion are held at any time, and the record is held to
 * whichever of its two prints the ledger calls for.
 * Run against a production build, as the site acceptance is:
 * PLAYWRIGHT_BASE_URL=http://localhost:3602.
 */

import { expect, test, type Locator, type Page } from '@playwright/test';
import { DEMO_BOOTH, DEMO_BOOTH_PACE } from '@sync/civic/living-consensus/demo-booth';
import { PAGE_PATHS } from '@sync/civic/press/home-running-order';
import { durations } from '@sync/design-tokens/animations';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { LIVE_TALLY_COPY } from '@sync/civic/press/LiveTally.copy';
import { RECORD_COPY } from '@sync/civic/press/Record.copy';
import { BENTO_LIMITS } from '../../src/lib/home-bento';
import { standGateDown } from './locality-gate';
import { quietBeacons } from './quiet-beacons';

const t = LIVE_TALLY_COPY.he;
const WIDE = { width: 1440, height: 900 } as const;
const NARROW = { width: 390, height: 844 } as const;
/** The page that prints the booth. */
const STUDY = PAGE_PATHS['bento-notch'];

const boothOf = (page: Page): Locator => page.getByRole('list', { name: t.boothLabel });
const sheetOf = (booth: Locator): Locator => booth.locator('xpath=ancestor::section[1]');

/** The demo booth, once it has taken the record's place after hydration. */
const openDemo = async (page: Page, screen: { width: number; height: number }) => {
  await page.setViewportSize(screen);
  await page.goto(`${STUDY}?demo=1`, { waitUntil: 'domcontentloaded' });
  const booth = boothOf(page);
  // The record's booth prints first while votes are open; the stamp says the demo took its place.
  await expect(sheetOf(booth).getByText(t.demoStamp)).toBeVisible({ timeout: 20_000 });
  return booth;
};

/** The booth's tile and sheet as the screen prints them. */
const fitOf = (sheet: Locator) =>
  sheet.evaluate((root) => {
    const tile = root.querySelector<HTMLElement>(':scope > [data-area="a"]');
    const box = root.getBoundingClientRect();
    return {
      bottom: box.bottom,
      overflows: box.right > document.documentElement.clientWidth + 0.5 || box.left < -0.5,
      clipped:
        !tile ||
        tile.scrollWidth > tile.clientWidth + 1 ||
        tile.scrollHeight > tile.clientHeight + 1,
    };
  });

/**
 * How a box's first boundary moved while ballots landed: the widths its
 * segment was written, and the tallies its bar was labelled with.
 */
const movesOf = (booth: Locator, waitMs: number) =>
  booth.evaluate(async (list, wait) => {
    const track = list.querySelector<HTMLElement>('[role="img"]');
    const first = track?.firstElementChild;
    if (!track || !(first instanceof HTMLElement)) return { writes: 0, ballots: 0 };
    // Seeded with what printed before any ballot, so each set counts changes.
    const widths = new Set<string>([first.style.width]);
    const tallies = new Set<string>([track.getAttribute('aria-label') ?? '']);
    const observer = new MutationObserver(() => {
      widths.add(first.style.width);
      tallies.add(track.getAttribute('aria-label') ?? '');
    });
    observer.observe(first, { attributes: true, attributeFilter: ['style'] });
    observer.observe(track, { attributes: true, attributeFilter: ['aria-label'] });
    await new Promise((resolve) => setTimeout(resolve, wait));
    observer.disconnect();
    return { writes: widths.size, ballots: tallies.size };
  }, waitMs);

/** Long enough for each box to take several ballots. */
const SEVERAL_BALLOTS_MS = DEMO_BOOTH_PACE.tickMs * DEMO_BOOTH.length * 4;

test.beforeEach(async ({ page }) => {
  await standGateDown(page);
  await quietBeacons(page);
});

test.describe('L6 the opening prints its boxes', () => {
  test('1440: every box with its bar, stamped, in the first screen, nothing clipped', async ({
    page,
  }) => {
    const booth = await openDemo(page, WIDE);
    const boxes = booth.getByRole('listitem');
    await expect(boxes).toHaveCount(BENTO_LIMITS.booth);
    for (const box of await boxes.all()) {
      await expect(box.getByRole('img')).toHaveAttribute('aria-label', /\d+%/);
    }
    const sheet = sheetOf(booth);
    await expect(sheet.getByText(t.demoStamp)).toBeVisible();
    await expect(sheet.getByRole('link', { name: t.demoExit })).toHaveAttribute('href', STUDY);
    // The rail's plate gives way while the booth prints boxes (§5).
    await expect(sheet.locator(':scope > [data-area="b"]')).toBeHidden();
    const fit = await fitOf(sheet);
    expect(fit.clipped).toBe(false);
    expect(fit.bottom).toBeLessThanOrEqual(WIDE.height);
  });

  test('390: the first box, nothing overflowing the screen or clipping its tile', async ({
    page,
  }) => {
    const booth = await openDemo(page, NARROW);
    await expect(booth.getByRole('listitem')).toHaveCount(1);
    await expect(booth.getByRole('img')).toHaveAttribute('aria-label', /\d+%/);
    const fit = await fitOf(sheetOf(booth));
    expect(fit).toMatchObject({ overflows: false, clipped: false });
  });

  test('the record: its open votes as boxes linked to their pages, or the open count', async ({
    page,
  }) => {
    await page.setViewportSize(WIDE);
    await page.goto(STUDY, { waitUntil: 'domcontentloaded' });
    const tile = page.locator('[data-section="opening"] > [data-area="a"]');
    await expect(tile).toBeVisible();
    const booth = boothOf(page);
    if ((await booth.count()) === 0) {
      // No vote open, or none readable: the tile prints the open count (§5).
      await expect(tile).toContainText(BENTO_COPY.he.orbitOpenVotes);
      return;
    }
    for (const box of await booth.getByRole('listitem').all()) {
      await expect(box.getByRole('link')).toHaveAttribute('href', /\/votes\/[^/]+$/);
      await expect(box.getByRole('img')).toHaveAttribute('aria-label', /.+/);
    }
    expect((await fitOf(sheetOf(booth))).clipped).toBe(false);
  });
});

/** The first vote page a region links to, if it links to one. */
const firstVoteIn = (region: Locator): Promise<string | null> =>
  region.evaluate(
    (root) =>
      [...root.querySelectorAll('a[href*="/votes/"]')]
        .map((link) => link.getAttribute('href') ?? '')
        .find((href) => /\/votes\/[0-9a-f-]{36}$/.test(href)) ?? null
  );

/** A vote page's count tile: its bar, and the bar's words. */
const countBarOf = (page: Page): Locator =>
  page.locator('main section').first().locator('[data-area="a"] figure [role="img"]');

test.describe("L6 the vote's page prints its bar", () => {
  test('an open vote: the live bar beside the ballot, for a reader who has not answered', async ({
    page,
  }) => {
    await page.setViewportSize(WIDE);
    await page.goto(STUDY, { waitUntil: 'domcontentloaded' });
    // The booth links only open votes, and prints only while some are open.
    const booth = boothOf(page);
    const href = (await booth.count()) > 0 ? await firstVoteIn(booth) : null;
    test.skip(!href, 'no vote is open in this environment');
    await page.goto(href ?? '/', { waitUntil: 'domcontentloaded' });
    await expect(countBarOf(page)).toHaveAttribute('aria-label', /.+/, { timeout: 20_000 });
    // The ballot is offered beside it: the reader has not answered.
    await expect(page.locator('[data-ga="ballot-option"]')).toBeVisible();
  });

  test('a closed vote: its final bar, said as the record says it', async ({ page }) => {
    await page.setViewportSize(WIDE);
    await page.goto('/votes/archive', { waitUntil: 'domcontentloaded' });
    const href = await firstVoteIn(page.locator('main').first());
    test.skip(!href, 'no vote has closed in this environment');
    await page.goto(href ?? '/', { waitUntil: 'domcontentloaded' });
    const bar = countBarOf(page);
    await expect(bar).toHaveAttribute('aria-label', /.+/, { timeout: 20_000 });
    const words = (await bar.getAttribute('aria-label')) ?? '';
    // Answers print their split; none print the record's words, never "none yet".
    expect(words === RECORD_COPY.he.states.unanswered || /\d+%/.test(words)).toBe(true);
    expect(words).not.toBe(t.noVotes);
  });
});

test.describe('L7 the bar moves only on a ballot', () => {
  test('first paint prints every bar at its share: no grow-in', async ({ page }) => {
    // Each bar is read in the task that inserts it, before any frame could
    // tween it: the parser's for the record's boxes, React's for the demo's.
    await page.addInitScript((label: string) => {
      const read = new WeakSet<Element>();
      const drift: number[] = [];
      new MutationObserver(() => {
        for (const track of document.querySelectorAll(`ol[aria-label="${label}"] [role="img"]`)) {
          const first = track.firstElementChild;
          const percent = /(\d+)%/.exec(track.getAttribute('aria-label') ?? '')?.[1];
          if (read.has(track) || !(first instanceof HTMLElement) || !percent) continue;
          read.add(track);
          const share = first.getBoundingClientRect().width / track.clientWidth;
          drift.push(Math.abs(share * 100 - Number(percent)));
        }
        document.documentElement.dataset.firstPaintDrift = JSON.stringify(drift);
      }).observe(document, { childList: true, subtree: true });
    }, t.boothLabel);
    await openDemo(page, WIDE);
    const drift = JSON.parse(
      (await page.locator('html').getAttribute('data-first-paint-drift')) ?? '[]'
    ) as number[];
    expect(drift.length).toBeGreaterThanOrEqual(BENTO_LIMITS.booth);
    // Whole percents against an exact share: within a point of rounding.
    for (const off of drift) expect(off).toBeLessThan(1);
  });

  test('with motion allowed, a ballot eases its boundary to the new share', async ({ page }) => {
    const booth = await openDemo(page, WIDE);
    const { writes, ballots } = await movesOf(booth, SEVERAL_BALLOTS_MS);
    expect(ballots).toBeGreaterThan(0);
    expect(writes).toBeGreaterThan(ballots);
  });

  test('with reduced motion, a ballot moves its boundary in one step', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const booth = await openDemo(page, WIDE);
    const { writes, ballots } = await movesOf(booth, SEVERAL_BALLOTS_MS);
    expect(ballots).toBeGreaterThan(0);
    expect(writes).toBeLessThanOrEqual(ballots);
  });
});

/** The switch that holds everything live (`useLivePause`): the bar's, or on the home its hero's. */
const pauseOf = (page: Page): Locator =>
  page.getByRole('button', { name: BENTO_COPY.he.liveToggle });

/** How the stage's running parts play: the pulse dots and the ticker's lines. */
const runningOf = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[class*="pulseDot"], [class*="tickerTrack"]')].map(
      (part) => getComputedStyle(part).animationPlayState
    )
  );

/**
 * What the first box printed from now on: how long after now its first
 * segment was last written (0 if never), and how many tallies its bar was
 * labelled with, counting the one it had.
 */
const printedFrom = (booth: Locator, waitMs: number) =>
  booth.evaluate(async (list, wait) => {
    const track = list.querySelector<HTMLElement>('[role="img"]');
    const first = track?.firstElementChild;
    if (!track || !(first instanceof HTMLElement)) return { lastWriteMs: -1, tallies: 0 };
    const start = performance.now();
    let lastWriteMs = 0;
    const tallies = new Set<string>([track.getAttribute('aria-label') ?? '']);
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.target === first) lastWriteMs = performance.now() - start;
        else tallies.add(track.getAttribute('aria-label') ?? '');
      }
    });
    observer.observe(first, { attributes: true, attributeFilter: ['style'] });
    observer.observe(track, { attributes: true, attributeFilter: ['aria-label'] });
    await new Promise((resolve) => setTimeout(resolve, wait));
    observer.disconnect();
    return { lastWriteMs, tallies: tallies.size };
  }, waitMs);

/** One travel, and a few frames for the click to reach the page. */
const TRAVEL_ENDS_MS = durations.slowest + 250;

test.describe('L8 the reader pauses what is live', () => {
  test('paused, nothing new moves or recounts while ballots land; resumed, the latest prints', async ({
    page,
  }) => {
    const booth = await openDemo(page, WIDE);
    const pause = pauseOf(page);
    await expect(pause).toHaveAttribute('aria-pressed', 'false');

    await pause.click();
    // Read from the pause on: only a move already under way may end its travel.
    const held = await printedFrom(booth, SEVERAL_BALLOTS_MS);
    expect(held.tallies).toBe(1);
    expect(held.lastWriteMs).toBeLessThanOrEqual(TRAVEL_ENDS_MS);
    await expect(pause).toHaveAttribute('aria-pressed', 'true');

    const bar = booth.getByRole('img').first();
    const words = (await bar.getAttribute('aria-label')) ?? '';
    await pause.click();
    await expect(pause).toHaveAttribute('aria-pressed', 'false');
    // The ballots that landed meanwhile print at once, the count among them.
    await expect(bar).not.toHaveAttribute('aria-label', words);
  });

  test("paused, the home's running parts hold still; resumed, they run", async ({ page }) => {
    // The home's hero carries the day's pulse and the ticker (HeroLive), and its pause is the switch.
    await page.setViewportSize(WIDE);
    await page.goto('/?demo=1', { waitUntil: 'domcontentloaded' });
    const pause = pauseOf(page);
    await expect(pause).toHaveAttribute('aria-pressed', 'false', { timeout: 20_000 });
    await expect.poll(() => runningOf(page), { timeout: 20_000 }).toContain('running');

    await pause.click();
    await expect(pause).toHaveAttribute('aria-pressed', 'true');
    const still = await runningOf(page);
    expect(still.length).toBeGreaterThan(0);
    expect(still).not.toContain('running');

    await pause.click();
    await expect(pause).toHaveAttribute('aria-pressed', 'false');
    expect(await runningOf(page)).not.toContain('paused');
  });

  test('the pause holds across pages; a booth opened paused holds what it opened with', async ({
    page,
  }) => {
    await openDemo(page, WIDE);
    const pause = pauseOf(page);
    await pause.click();
    await expect(pause).toHaveAttribute('aria-pressed', 'true');
    // Away by the colophon's first page link and back (the bar holds no page links): the booth
    // mounts again, paused, under the bar's own switch on the page away.
    await page.getByRole('contentinfo').getByRole('navigation').getByRole('link').first().click();
    await expect(page).not.toHaveURL(/demo=1/);
    await expect(pause).toHaveAttribute('aria-pressed', 'true');
    await page.goBack();
    const booth = boothOf(page);
    await expect(booth).toBeVisible();
    await expect(pause).toHaveAttribute('aria-pressed', 'true');
    expect(await printedFrom(booth, SEVERAL_BALLOTS_MS)).toEqual({ lastWriteMs: 0, tallies: 1 });

    const bar = booth.getByRole('img').first();
    const words = (await bar.getAttribute('aria-label')) ?? '';
    await pause.click();
    await expect(bar).not.toHaveAttribute('aria-label', words);
  });

  test('390: the switch prints in the bar, the bar inside the screen', async ({ page }) => {
    await page.setViewportSize(NARROW);
    await page.goto('/votes/archive', { waitUntil: 'domcontentloaded' });
    await expect(pauseOf(page)).toBeVisible();
    // The root clips overflow, so the bar's own edges are measured (S2 holds the page's).
    const overflow = await page.locator('[data-print] > header').evaluate((bar) => {
      const box = bar.getBoundingClientRect();
      return Math.max(box.right - document.documentElement.clientWidth, -box.left);
    });
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
