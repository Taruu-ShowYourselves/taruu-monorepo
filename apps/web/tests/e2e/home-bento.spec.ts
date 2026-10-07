/**
 * The home bento study's acceptance (docs/HOME_BENTO_STUDY.md §5).
 * Run against a dev server: PLAYWRIGHT_BASE_URL=http://localhost:3601.
 */

import { test, expect, type Page } from '@playwright/test';

const VARIANTS = ['triptych', 'notch'] as const;
const stage = (page: Page) => page.locator('section[data-print]');
const sheet = (page: Page) => stage(page).locator(':scope > div').first();
const toggle = (page: Page) => stage(page).locator('button:has([class*="toggleGlyph"])');

test.describe('B1 routes', () => {
  for (const prefix of ['', '/en']) {
    for (const variant of VARIANTS) {
      test(`${prefix || '/he'} ${variant} renders and is never indexed`, async ({ page }) => {
        const response = await page.goto(`${prefix}/bento/${variant}`);
        expect(response?.status()).toBe(200);
        await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
        await expect(stage(page)).toHaveAttribute('data-variant', variant);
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
    test(`${variant}: the sheet fits the first viewport at 1440 × 900`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/bento/${variant}`);
      const box = await sheet(page).boundingBox();
      expect(box).not.toBeNull();
      expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(900);
    });

    test(`${variant}: no horizontal scroll at 390 px`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/bento/${variant}`);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(overflow).toBeLessThanOrEqual(0);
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
      const headline = await stage(page).locator('h1').boundingBox();
      const hero = await stage(page).locator('canvas').first().boundingBox();
      expect(headline && hero).toBeTruthy();
      if (!headline || !hero) return;
      if (side === 'right') expect(headline.x).toBeGreaterThan(hero.x + hero.width);
      else expect(headline.x + headline.width).toBeLessThan(hero.x);
    });
  }
});

test.describe('B6 reduced motion', () => {
  test('the riso field settles without an animation loop', async ({ page }) => {
    // Count only the frames the field asks for: the desks under the bento run
    // loops of their own, and the claim is the field's.
    await page.addInitScript(() => {
      const counter = window as unknown as { __fieldFrames: string[] };
      counter.__fieldFrames = [];
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (callback) => {
        const stack = new Error().stack ?? '';
        if (/RisoField/.test(stack)) counter.__fieldFrames.push(stack);
        return raf(callback);
      };
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/bento/triptych');
    await page.waitForLoadState('networkidle');
    expect(
      await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
    ).toBe(true);
    const frames = () =>
      page.evaluate(() => (window as unknown as { __fieldFrames: string[] }).__fieldFrames);
    const settled = (await frames()).length;
    await page.waitForTimeout(1500);
    const after = await frames();
    // A running field asks ~90 frames in 1.5 s; a settled one asks none.
    expect(after.length - settled, after.slice(settled, settled + 1).join('\n')).toBe(0);
  });
});

test.describe('B7 the wireframe print', () => {
  for (const variant of VARIANTS) {
    test(`${variant}: the toggle prints the same tree in greyscale and back`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`/bento/${variant}`);
      const boundsOf = () =>
        stage(page)
          .locator('h1, [class*="slab"], [class*="hero"], [class*="rail"]')
          .evaluateAll((nodes) =>
            nodes.map((node) => {
              const r = node.getBoundingClientRect();
              return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
            })
          );
      const before = await boundsOf();
      await toggle(page).click();
      await expect(stage(page)).toHaveAttribute('data-print', 'wire');
      await expect(stage(page).locator('i[class*="mark"]').first()).toBeVisible();
      expect(await boundsOf()).toEqual(before);
      await toggle(page).click();
      await expect(stage(page)).toHaveAttribute('data-print', 'design');
      await expect(stage(page).locator('i[class*="mark"]').first()).toBeHidden();
    });
  }
});
