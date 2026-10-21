/**
 * The home's sheets answer to their wireframe table (docs/HOME_SHEETS.md §6).
 * The table, docs/home-bento/sheet-wires/sheets.json, is the one the
 * wireframe is drawn from. Run against a dev server:
 * PLAYWRIGHT_BASE_URL=http://localhost:3601.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';

interface Region {
  readonly area: string;
  readonly kind: string;
  readonly mark?: number;
  readonly corner?: string;
}

interface SheetRow {
  readonly section: string;
  readonly composition: string;
  readonly unchanged?: boolean;
  /** Drawn for review before the kit has it; the page does not print it yet. */
  readonly proposed?: boolean;
  readonly regions: readonly Region[];
}

const repo = path.join(__dirname, '..', '..', '..', '..');
const table = JSON.parse(
  readFileSync(path.join(repo, 'docs/home-bento/sheet-wires/sheets.json'), 'utf8')
) as { readonly sheets: readonly SheetRow[] };

/** The sheets the home prints, in order: every row but the proposed ones. */
const onPage = table.sheets.filter((sheet) => !sheet.proposed);

/** The stamp a demonstration score carries, in both editions, from its copy module. */
const demoStamps = [
  ...readFileSync(path.join(repo, 'packages/civic/src/press/BeatStages.copy.ts'), 'utf8').matchAll(
    /demoStamp: '([^']+)'/g
  ),
].map((match) => match[1] as string);

const recomposed = onPage
  .map((sheet, index) => ({ sheet, index }))
  .filter(({ sheet }) => !sheet.unchanged);

const sheetAt = (page: Page, index: number): Locator =>
  page.locator('main[data-page] > section').nth(index);

const open = (page: Page, route: string) => page.goto(route, { waitUntil: 'domcontentloaded' });

/**
 * The consensus sheet, once its tabs answer: the tablist is `aria-busy`
 * until the island hydrates, and a press before then is lost.
 */
const consensusDesk = async (page: Page): Promise<Locator> => {
  const sheet = page.locator('[data-section="consensus-desk"]').first();
  await expect(sheet.getByRole('tablist')).toHaveAttribute('aria-busy', 'false', {
    timeout: 20_000,
  });
  return sheet;
};

/** A sheet's tiles and notches as the page prints them, in DOM order. */
const printed = (sheet: Locator) =>
  sheet.evaluate((root) => {
    const markOf = (node: Element) => {
      const mark = [...node.children].find((child) => child.hasAttribute('data-mark'));
      return mark ? Number(mark.getAttribute('data-mark')) : undefined;
    };
    const tiles = [...root.children].filter((child) => child.hasAttribute('data-area'));
    return {
      tiles: tiles.map((tile) => ({
        area: tile.getAttribute('data-area'),
        kind: tile.getAttribute('data-kind'),
        mark: markOf(tile),
      })),
      notches: tiles.flatMap((tile) =>
        [...tile.querySelectorAll(':scope > [data-corner]')].map((notch) => ({
          area: tile.getAttribute('data-area'),
          corner: notch.getAttribute('data-corner'),
          mark: markOf(notch),
        }))
      ),
    };
  });

/** What the table says a sheet prints: its tiles in reading order, its notches by host. */
const expected = (sheet: SheetRow) => {
  const inOrder = [...sheet.regions].sort((a, b) => (a.mark ?? 0) - (b.mark ?? 0));
  return {
    tiles: inOrder
      .filter((region) => region.kind !== 'notch')
      .map(({ area, kind, mark }) => ({ area, kind, mark })),
    notches: inOrder
      .filter((region) => region.kind === 'notch')
      .map(({ area, corner, mark }) => ({ area, corner, mark })),
  };
};

test.describe('H1 the running order', () => {
  for (const edition of ['/', '/en']) {
    test(`${edition}: the sheets follow the table's order and compositions`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await open(page, edition);
      const compositions = await page
        .locator('main[data-page] > section')
        .evaluateAll((sections) =>
          sections.map((section) => section.getAttribute('data-composition'))
        );
      expect(compositions).toEqual(onPage.map((sheet) => sheet.composition));
    });
  }
});

test.describe('H2 each sheet prints its table', () => {
  for (const { sheet, index } of recomposed) {
    test(`${sheet.section}: ${sheet.composition}, its tiles and notches as wireframed`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await open(page, '/');
      const node = sheetAt(page, index);
      await node.scrollIntoViewIfNeeded();
      await expect(node).toHaveAttribute('data-composition', sheet.composition);
      expect(await printed(node)).toEqual(expected(sheet));
    });
  }
});

test.describe('H3 the narrow screen', () => {
  for (const { sheet, index } of recomposed) {
    test(`${sheet.section}: at 390 px nothing overflows or clips`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await open(page, '/');
      const node = sheetAt(page, index);
      await node.scrollIntoViewIfNeeded();
      await page.waitForTimeout(800);
      const faults = await node.evaluate((root) => {
        const width = document.documentElement.clientWidth;
        const box = root.getBoundingClientRect();
        const found: string[] = [];
        if (box.right > width + 0.5 || box.left < -0.5) found.push('sheet');
        for (const tile of root.querySelectorAll<HTMLElement>(':scope > [data-area]')) {
          if (tile.dataset.kind === 'media') continue;
          if (
            tile.scrollWidth > tile.clientWidth + 1 ||
            tile.scrollHeight > tile.clientHeight + 1
          ) {
            found.push(tile.dataset.area ?? '?');
          }
        }
        return found;
      });
      expect(faults).toEqual([]);
    });
  }
});

test.describe('H4 no sample value', () => {
  for (const edition of ['/', '/en']) {
    test(`${edition}: no figure is stamped as a demonstration`, async ({ page }) => {
      await open(page, edition);
      await page.locator('main[data-page] > section').last().scrollIntoViewIfNeeded();
      const text = await page.locator('main[data-page]').innerText();
      for (const stamp of demoStamps) expect(text).not.toContain(stamp);
    });
  }
});

test.describe('H5 the runtime hooks', () => {
  test('the sections analytics and the canvas census read are on the page', async ({ page }) => {
    await open(page, '/');
    for (const section of [
      'consensus-desk',
      'knesset-desk',
      'locality-desk',
      'join',
      'claim',
      'map-desk',
    ]) {
      await expect(page.locator(`[data-section="${section}"]`).first()).toBeAttached();
    }
  });

  test('#knesset-desk opens the national scope', async ({ page }) => {
    await open(page, '/#knesset-desk');
    const sheet = await consensusDesk(page);
    await expect(sheet.getByRole('tab', { selected: true })).toHaveAttribute('aria-controls', /.+/);
    const selected = sheet.getByRole('tab', { selected: true });
    const panel = page.locator(`#${await selected.getAttribute('aria-controls')}`);
    await expect(panel).toHaveAttribute('data-section', 'knesset-desk');
    await expect(panel).toBeVisible();
    await expect(panel).not.toHaveAttribute('inert', /.*/);
  });

  test('the editions answer the keyboard, and the hidden one holds no focus', async ({ page }) => {
    await open(page, '/');
    const sheet = await consensusDesk(page);
    const first = sheet.getByRole('tab', { selected: true });
    const local = await first.getAttribute('aria-controls');
    await first.focus();
    // Hebrew reads right to left, so the next tab is the one to the left.
    await page.keyboard.press('ArrowLeft');
    const next = sheet.getByRole('tab', { selected: true });
    await expect(next).toBeFocused();
    await expect(next).not.toHaveAttribute('aria-controls', local ?? '');
    await expect(page.locator(`#${local}`)).toHaveAttribute('inert', /.*/);
    await page.keyboard.press('Home');
    await expect(sheet.getByRole('tab', { selected: true })).toHaveAttribute(
      'aria-controls',
      local ?? ''
    );
  });

  test('the locality desk stands the gate down', async ({ page }) => {
    await open(page, '/');
    await expect(page.locator('[data-locality-gate]').first()).toBeAttached();
  });
});
