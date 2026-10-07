/**
 * The home bento study's acceptance (docs/HOME_BENTO_STUDY.md §5): what is
 * the study's own. The print toggle, reduced motion and overflow are the
 * site's checks (site-bento.spec.ts, SITE_BENTO.md §8 S2, S3, S7), which
 * run on the same kit.
 * Run against a dev server: PLAYWRIGHT_BASE_URL=http://localhost:3601.
 */

import { test, expect, type Page } from '@playwright/test';

const VARIANTS = ['triptych', 'notch'] as const;

const main = (page: Page) => page.locator('main[data-page]');
const opening = (page: Page) => main(page).locator(':scope > section').first();

test.describe('B1 routes', () => {
  for (const prefix of ['', '/en']) {
    for (const variant of VARIANTS) {
      test(`${prefix || '/he'} ${variant} renders and is never indexed`, async ({ page }) => {
        const response = await page.goto(`${prefix}/bento/${variant}`);
        expect(response?.status()).toBe(200);
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
        await expect(main(page)).toHaveAttribute('data-page', `bento-${variant}`);
      });
    }
  }

  test('an unknown variant is a 404', async ({ page }) => {
    const response = await page.goto('/bento/broadsheet');
    expect(response?.status()).toBe(404);
  });
});

test.describe('B2 fit', () => {
  for (const variant of VARIANTS) {
    test(`${variant}: the opening ends within the first viewport at 1440 × 900`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/bento/${variant}`);
      const box = await opening(page).boundingBox();
      expect(box).not.toBeNull();
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(900);
    });
  }
});

test.describe('B5 direction', () => {
  for (const [prefix, side] of [
    ['', 'right'],
    ['/en', 'left'],
  ] as const) {
    test(`triptych ${prefix || '/he'}: the headline column sits on the ${side}`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`${prefix}/bento/triptych`);
      const headline = await opening(page).locator('h1').boundingBox();
      const hero = await opening(page).locator('canvas').first().boundingBox();
      expect(headline && hero).toBeTruthy();
      if (!headline || !hero) return;
      if (side === 'right') expect(headline.x).toBeGreaterThan(hero.x + hero.width);
      else expect(headline.x + headline.width).toBeLessThan(hero.x);
    });
  }
});
