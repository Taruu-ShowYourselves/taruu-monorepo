/**
 * The vote's breakdown on its page (docs/LIVE_TALLY.md §4.4, §6; L10). The
 * record holds no released breakdown yet, so the page's read is answered with
 * readings as the server sends them; what the server lets leave is held by
 * the API's own test (src/__tests__/api/vote-breakdown.test.ts). The vote is
 * a public one off the record, read through GET only.
 * Run against a production build, as the site acceptance is:
 * PLAYWRIGHT_BASE_URL=http://localhost:3602.
 */

import { expect, test, type Locator, type Page } from '@playwright/test';
import { countOf } from '@sync/civic/living-consensus/civic-format';
import { consentNotice } from '@sync/civic/living-consensus/consent';
import { RECORD_READ } from '@sync/civic/living-consensus/params';
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { BREAKDOWN_COPY, valueLabel } from '@sync/civic/press/Breakdown.copy';
import { standGateDown } from './locality-gate';

const t = BREAKDOWN_COPY.he;
const WIDE = { width: 1440, height: 900 } as const;
const NARROW = { width: 390, height: 844 } as const;
const BREAKDOWN = '**/api/votes/*/breakdown';

interface Reading {
  readonly floor: number;
  readonly ballots: number;
  readonly cells: readonly {
    dimension: string;
    value: string;
    optionId: string;
    released: number;
  }[];
}

/** A public vote off the record: its id and its options' ids. */
const aVote = async (page: Page): Promise<{ id: string; options: string[] }> => {
  const listed = await page.request.get('/api/votes?limit=1');
  expect(listed.ok()).toBe(true);
  const [vote] = (await listed.json()).votes as { id: string }[];
  const read = await page.request.get(`/api/votes/${vote.id}`);
  const options = ((await read.json()).vote.options as { id: string }[]).map((each) => each.id);
  expect(options.length).toBeGreaterThanOrEqual(2);
  return { id: vote.id, options };
};

/** Women print a split of fifty answers; men's row is withheld; ages 25 to 34 print. */
const readingOf = (options: string[], women: readonly [number, number] = [30, 20]): Reading => ({
  floor: 11,
  ballots: 120,
  cells: [
    { dimension: 'gender', value: 'woman', optionId: options[0], released: women[0] },
    { dimension: 'gender', value: 'woman', optionId: options[1], released: women[1] },
    { dimension: 'age', value: '25_34', optionId: options[0], released: 15 },
    { dimension: 'age', value: '25_34', optionId: options[1], released: 12 },
  ],
});

const answer = (body: unknown, status = 200) => ({
  status,
  contentType: 'application/json',
  body: JSON.stringify(body),
});

const sheetOf = (page: Page): Locator => page.getByRole('region', { name: t.title });
const tabOf = (sheet: Locator, name: string): Locator => sheet.getByRole('tab', { name });
const rowOf = (sheet: Locator, value: string): Locator =>
  sheet.getByRole('tabpanel').getByRole('listitem').filter({ hasText: value });

/** The vote's page, its breakdown read answered by `reply`. */
const openWith = async (
  page: Page,
  screen: { width: number; height: number },
  reply: (options: string[]) => { status: number; contentType: string; body: string }
) => {
  await standGateDown(page);
  await page.setViewportSize(screen);
  const vote = await aVote(page);
  await page.route(BREAKDOWN, (route) => route.fulfill(reply(vote.options)));
  await page.goto(`/he/votes/${vote.id}`, { waitUntil: 'domcontentloaded' });
  return vote;
};

test.describe('L10 the breakdown on the vote page', () => {
  test('prints each value with its split and counts, and a withheld row with no count', async ({
    page,
  }) => {
    await openWith(page, WIDE, (options) => answer(readingOf(options)));
    const sheet = sheetOf(page);
    await expect(sheet).toBeVisible({ timeout: 20_000 });

    await expect(tabOf(sheet, t.dimensions.gender)).toHaveAttribute('aria-selected', 'true');
    const women = rowOf(sheet, t.values.gender.woman);
    await expect(women).toContainText(t.rowTotal(countOf(50, 'he')));
    // The bar says each part aloud with its count.
    await expect(women.getByRole('img')).toHaveAttribute('aria-label', /60% \(30\)/);

    const men = rowOf(sheet, t.values.gender.man);
    await expect(men).toContainText(t.withheld);
    await expect(men).not.toContainText(/\d/);

    await expect(sheet.getByRole('tabpanel')).toContainText(t.unprinted(countOf(70, 'he')));
    await expect(sheet).toContainText(t.source);
    // The way to the questions prints only once consent can be given.
    await expect(sheet.getByRole('link', { name: t.answerCta })).toHaveCount(
      consentNotice() ? 1 : 0
    );
  });

  test('switches dimension by the keyboard, in the reading direction', async ({ page }) => {
    await openWith(page, WIDE, (options) => answer(readingOf(options)));
    const sheet = sheetOf(page);
    const gender = tabOf(sheet, t.dimensions.gender);
    await expect(gender).toBeVisible({ timeout: 20_000 });

    await gender.focus();
    await page.keyboard.press('End');
    await expect(tabOf(sheet, t.dimensions.age)).toHaveAttribute('aria-selected', 'true');
    await expect(rowOf(sheet, valueLabel(t, 'age', '25_34'))).toContainText(
      t.rowTotal(countOf(27, 'he'))
    );
    await page.keyboard.press('Home');
    await expect(gender).toHaveAttribute('aria-selected', 'true');
    // Right to left: the left arrow moves on to the next tab.
    await page.keyboard.press('ArrowLeft');
    await expect(tabOf(sheet, t.dimensions.community)).toHaveAttribute('aria-selected', 'true');
  });

  test('says from how many answers a group prints while none does', async ({ page }) => {
    await openWith(page, WIDE, () => answer({ floor: 11, ballots: 7, cells: [] }));
    const sheet = sheetOf(page);
    await expect(sheet).toContainText(t.empty(countOf(11, 'he')), { timeout: 20_000 });
    await expect(sheet.getByRole('tablist')).toHaveCount(0);
  });

  test('prints a failed read as one, a count below the floor among them', async ({ page }) => {
    await openWith(page, WIDE, (options) =>
      answer({
        floor: 11,
        ballots: 40,
        cells: [
          { dimension: 'gender', value: 'woman', optionId: options[0], released: 5 },
          { dimension: 'gender', value: 'woman', optionId: options[1], released: 30 },
        ],
      })
    );
    const sheet = sheetOf(page);
    await expect(sheet).toContainText(t.unreadable, { timeout: 20_000 });
    // Nothing of the refused reading prints: no dimension, no share, no count.
    await expect(sheet.getByRole('tablist')).toHaveCount(0);
    await expect(sheet).not.toContainText(/%|30|35/);

    await page.unroute(BREAKDOWN);
    await page.route(BREAKDOWN, (route) => route.fulfill(answer({ error: 'x' }, 500)));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(sheetOf(page)).toContainText(t.unreadable, { timeout: 20_000 });
  });

  test('prints nothing for a vote with no public breakdown', async ({ page }) => {
    const answered = page.waitForResponse(BREAKDOWN);
    await openWith(page, WIDE, () => answer({ error: 'vote not found' }, 404));
    await answered;
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(sheetOf(page)).toHaveCount(0);
  });

  test('holds what it printed while the visit is paused, and prints the latest on resume', async ({
    page,
  }) => {
    await page.clock.install();
    let reads = 0;
    await standGateDown(page);
    await page.setViewportSize(WIDE);
    const vote = await aVote(page);
    await page.route(BREAKDOWN, (route) => {
      reads += 1;
      return route.fulfill(answer(readingOf(vote.options, reads === 1 ? [30, 20] : [40, 25])));
    });
    await page.goto(`/he/votes/${vote.id}`, { waitUntil: 'domcontentloaded' });
    const women = rowOf(sheetOf(page), t.values.gender.woman);
    await expect(women).toContainText(t.rowTotal(countOf(50, 'he')), { timeout: 20_000 });

    const pause = page.getByRole('button', { name: BENTO_COPY.he.liveToggle });
    await pause.click();
    await expect(pause).toHaveAttribute('aria-pressed', 'true');
    await page.clock.fastForward(RECORD_READ.breakdownSeconds * 1000);
    await expect.poll(() => reads, { timeout: 20_000 }).toBeGreaterThan(1);
    // The new reading landed under the pause; the sheet still prints the old.
    await page.waitForTimeout(500);
    await expect(women).toContainText(t.rowTotal(countOf(50, 'he')));

    await pause.click();
    await expect(women).toContainText(t.rowTotal(countOf(65, 'he')));
  });

  test('fits the narrow screen', async ({ page }) => {
    await openWith(page, NARROW, (options) => answer(readingOf(options)));
    const sheet = sheetOf(page);
    await expect(sheet).toBeVisible({ timeout: 20_000 });
    const fit = await page.evaluate(() => {
      const stage = document.querySelector<HTMLElement>('[data-live]');
      return stage ? stage.scrollWidth - stage.clientWidth : Number.NaN;
    });
    expect(fit).toBe(0);
    const box = await sheet.boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= NARROW.width + 0.5).toBe(true);
  });
});
