/**
 * The home composer answers to its spec (docs/HOME_COMPOSER.md §4): the
 * catalogue prints each piece once with its provenance, and the preview
 * window prints the selection, in order, following every change. Run on a
 * production build: PLAYWRIGHT_BASE_URL=http://localhost:3602.
 */

import { expect, test, type Page } from '@playwright/test';
import {
  appearancesOf,
  COMPOSE_SOURCES,
  composerCatalogue,
  PAGE_PATHS,
  SECTIONS_OF,
} from '@sync/civic/press/home-running-order';
import { quietBeacons } from './quiet-beacons';

/* Every piece once: what the compared pages print, then what neither prints. */
const catalogue = composerCatalogue(COMPOSE_SOURCES).flatMap((group) => group.pieces);

test.beforeEach(async ({ page }) => {
  await quietBeacons(page);
});

/** The composer, once it answers: the strip is `aria-busy` until it hydrates. */
const composer = async (page: Page, query = '') => {
  await page.goto(`/compose${query}`, { waitUntil: 'domcontentloaded' });
  const strip = page.locator('[data-compose-strip]');
  await expect(strip).toHaveAttribute('aria-busy', 'false', { timeout: 30_000 });
  return strip;
};

const frame = (page: Page, piece: string) => page.locator(`[role=group][data-piece="${piece}"]`);

const select = async (page: Page, pieces: readonly string[]) => {
  for (const piece of pieces) await frame(page, piece).locator('button[aria-pressed]').click();
};

/** The preview's sections, by census name. */
const printed = (preview: Page) =>
  preview
    .locator('main[data-page="compose-preview"] > section')
    .evaluateAll((sections) => sections.map((section) => section.getAttribute('data-section')));

const openPreview = async (page: Page) => {
  const [preview] = await Promise.all([
    page.waitForEvent('popup'),
    page.locator('[data-compose-open]').click(),
  ]);
  await preview.waitForLoadState('domcontentloaded');
  return preview;
};

test.describe('C1 the catalogue', () => {
  test('prints each piece once, with where each page prints it', async ({ page }) => {
    const warnings: string[] = [];
    page.on('console', (m) => {
      if (/hydrat/i.test(m.text())) warnings.push(m.text().slice(0, 200));
    });
    await composer(page);
    const frames = await page
      .locator('[role=group][data-piece]')
      .evaluateAll((els) => els.map((el) => el.getAttribute('data-piece')));
    expect(frames).toEqual(catalogue);

    for (const piece of catalogue) {
      const chips = await frame(page, piece)
        .locator('[data-compose-chips] li')
        .evaluateAll((items) => items.map((item) => item.textContent?.replace(/\s+/g, '')));
      expect(chips).toEqual(
        appearancesOf(piece, COMPOSE_SOURCES).map(
          ({ page: source, position }) => `${PAGE_PATHS[source]}·${position}`
        )
      );
      for (const section of SECTIONS_OF[piece]) {
        await expect(
          frame(page, piece).locator(`[data-section="${section}"]`).first()
        ).toBeAttached();
      }
    }

    const repeated = await page.evaluate(() => {
      const seen = new Map<string, number>();
      document
        .querySelectorAll('[id]')
        .forEach((el) => seen.set(el.id, (seen.get(el.id) ?? 0) + 1));
      return [...seen].filter(([, count]) => count > 1).map(([id]) => id);
    });
    expect(repeated).toEqual([]);
    expect(warnings).toEqual([]);
  });

  test('the gate stands down on a preview that does not print the locality desk', async ({
    page,
  }) => {
    await page.goto('/compose/preview?s=claim', { waitUntil: 'domcontentloaded' });
    await expect.poll(() => printed(page)).toEqual(['claim']);
    await expect(page.locator('[aria-labelledby="geogate-headline"]')).toHaveCount(0);
  });
});

test.describe('C2 and C3 the preview window', () => {
  test('prints the selection in order and follows every change', async ({ page }) => {
    await composer(page);
    await select(page, ['claim', 'join', 'consensus-desk']);
    const preview = await openPreview(page);
    await expect.poll(() => printed(preview)).toEqual(['claim', 'join', 'consensus-desk']);

    const strip = page.locator('[data-compose-strip]');
    const earlier = (piece: string) => strip.locator(`li[data-piece="${piece}"] button`).first();
    // Three moves in a row, faster than the preview prints: it converges on
    // the last order. claim join consensus -> claim consensus join ->
    // consensus claim join -> consensus join claim.
    await earlier('consensus-desk').click();
    await earlier('consensus-desk').click();
    await earlier('join').click();
    await expect
      .poll(() => printed(preview), { timeout: 20_000 })
      .toEqual(['consensus-desk', 'join', 'claim']);

    await strip.locator('li[data-piece="consensus-desk"] button').nth(2).click();
    await expect.poll(() => printed(preview), { timeout: 20_000 }).toEqual(['join', 'claim']);
  });

  test('a reload keeps the selection, and the preview catches up when opened late', async ({
    page,
  }) => {
    await composer(page);
    await select(page, ['map-desk', 'locality-desk']);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('[data-compose-strip]')).toHaveAttribute('aria-busy', 'false');
    await expect(frame(page, 'map-desk').locator('button[aria-pressed]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    const order = await page
      .locator('[data-compose-strip] li[data-piece]')
      .evaluateAll((items) => items.map((item) => item.getAttribute('data-piece')));
    expect(order).toEqual(['map-desk', 'locality-desk']);

    // A preview opened by hand with no order asks the composer and prints its order.
    const session = new URL(page.url()).searchParams.get('k');
    const preview = await page.context().newPage();
    await preview.goto(`/compose/preview?k=${session}`, { waitUntil: 'domcontentloaded' });
    await expect
      .poll(() => printed(preview), { timeout: 20_000 })
      .toEqual(['map-desk', 'locality-desk']);
  });
});
