/**
 * The home's sheets answer to their wireframe table (docs/HOME_SHEETS.md §6).
 * The table, docs/home-bento/sheet-wires/sheets.json, is the one the
 * wireframe is drawn from. Run against a dev server:
 * PLAYWRIGHT_BASE_URL=http://localhost:3601.
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  isHomePiece,
  PAGE_PATHS,
  RUNNING_ORDERS,
  sectionsOf,
  type HomePiece,
} from '@sync/civic/press/home-running-order';
import { LIVE_TALLY_COPY } from '@sync/civic/press/LiveTally.copy';
import { standGateDown } from './locality-gate';
import { quietBeacons } from './quiet-beacons';
import { PAGES, printedAt } from './printed-at';

interface Region {
  readonly area: string;
  readonly kind: string;
  readonly mark?: number;
  readonly corner?: string;
  /** A pocket: the track of its host it fills. */
  readonly fill?: string;
}

/** A row of the table: every piece a running order prints has exactly one. */
interface Row {
  readonly section: string;
  /** The running order's piece, where its id is not the census name. */
  readonly piece?: string;
  /**
   * `false`: the piece prints no bento sheet (the vote desk, the four
   * claims), one plain section of the page; its row names it and carries
   * no composition or regions, and no sheet check reads it.
   */
  readonly sheet?: boolean;
}

interface SheetRow extends Row {
  readonly composition: string;
  readonly unchanged?: boolean;
  /** Drawn for review before the kit has it; no page prints it yet. */
  readonly proposed?: boolean;
  readonly regions: readonly Region[];
}

const isSheet = (row: Row): row is SheetRow => row.sheet !== false;

const repo = path.join(__dirname, '..', '..', '..', '..');
const table = JSON.parse(
  readFileSync(path.join(repo, 'docs/home-bento/sheet-wires/sheets.json'), 'utf8')
) as { readonly sheets: readonly Row[] };
const kitCss = readFileSync(
  path.join(repo, 'apps/web/src/components/press/bento/Bento.module.css'),
  'utf8'
);

const pieceOf = (row: Row): string => row.piece ?? row.section;

/** The one row that draws a piece; none, or two, is the table's fault and fails loudly. */
const rowOf = (piece: string): Row => {
  const rows = table.sheets.filter((row) => pieceOf(row) === piece);
  if (rows.length !== 1) throw new Error(`sheets.json: ${rows.length} rows draw ${piece}`);
  return rows[0] as Row;
};

/** The pieces the home prints, in its running order, each one section of its page. */
const onPage = RUNNING_ORDERS.home.map(rowOf);

/** A row's piece as the running orders name it; a stranger is the table's fault and fails loudly. */
const pieceIn = (row: Row): HomePiece => {
  const piece = pieceOf(row);
  if (!isHomePiece(piece)) throw new Error(`sheets.json: no running order knows ${piece}`);
  return piece;
};

/**
 * Where a sheet is checked: the first page that prints it, the home first,
 * at its place there; or the composer's preview of it alone when no page does.
 */
interface Placed {
  readonly sheet: SheetRow;
  readonly route: string;
  readonly index: number;
}

const placed: readonly Placed[] = table.sheets
  .filter(isSheet)
  .filter((sheet) => !sheet.proposed)
  .map((sheet) => ({ sheet, ...printedAt(pieceIn(sheet)) }));

/**
 * The stamps a demonstration carries, in both editions, from their copy
 * modules: a demonstration score's, and the demo booth's (docs/LIVE_TALLY.md §5).
 */
const demoStamps = [
  ...[
    ...readFileSync(
      path.join(repo, 'packages/civic/src/press/BeatStages.copy.ts'),
      'utf8'
    ).matchAll(/demoStamp: '([^']+)'/g),
  ].map((match) => match[1] as string),
  ...Object.values(LIVE_TALLY_COPY).map((copy) => copy.demoStamp),
];

const recomposed = placed.filter(({ sheet }) => !sheet.unchanged);

const sheetAt = (page: Page, index: number): Locator =>
  page.locator('main[data-page] > section').nth(index);

const open = (page: Page, route: string) => page.goto(route, { waitUntil: 'domcontentloaded' });

test.beforeEach(async ({ page }) => {
  await standGateDown(page);
  await quietBeacons(page);
});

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

/**
 * What the table says a sheet prints: its tiles in reading order, its
 * notches by host, as `printed` reads them: each host in its reading order,
 * and its notches in theirs. A notch with no number of its own (a round
 * action) sits with its host.
 */
const expected = (sheet: SheetRow) => {
  const byMark = (a: Region, b: Region) => (a.mark ?? 0) - (b.mark ?? 0);
  const tiles = sheet.regions.filter((region) => region.kind !== 'notch').sort(byMark);
  const hostAt = (notch: Region) => tiles.findIndex((tile) => tile.area === notch.area);
  return {
    tiles: tiles.map(({ area, kind, mark }) => ({ area, kind, mark })),
    notches: sheet.regions
      .filter((region) => region.kind === 'notch')
      .sort((a, b) => hostAt(a) - hostAt(b) || byMark(a, b))
      .map(({ area, corner, mark }) => ({ area, corner, mark })),
  };
};

test.describe('H1 the running order', () => {
  for (const edition of ['/', '/en']) {
    test(`${edition}: the sheets follow the table's order and compositions`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await open(page, edition);
      /* One section per piece: a sheet's place on the page (printedAt) counts on it. */
      await expect(page.locator('main[data-page] > section')).toHaveCount(onPage.length);
      const compositions = await page
        .locator('main[data-page] > section[data-composition]')
        .evaluateAll((sections) =>
          sections.map((section) => section.getAttribute('data-composition'))
        );
      expect(compositions).toEqual(onPage.filter(isSheet).map((sheet) => sheet.composition));
    });
  }
});

test.describe('H2 each sheet prints its table', () => {
  for (const { sheet, route, index } of recomposed) {
    test(`${pieceOf(sheet)}: ${sheet.composition}, its tiles and notches as wireframed`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await open(page, route);
      const node = sheetAt(page, index);
      await node.scrollIntoViewIfNeeded();
      await expect(node).toHaveAttribute('data-composition', sheet.composition);
      expect(await printed(node)).toEqual(expected(sheet));
    });
  }
});

test.describe('H3 the narrow screen', () => {
  for (const { sheet, route, index } of recomposed) {
    test(`${pieceOf(sheet)}: at 390 px nothing overflows or clips`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await open(page, route);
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
  for (const name of PAGES) {
    test(`${PAGE_PATHS[name]}: the census analytics and the canvas read is its running order's`, async ({
      page,
    }) => {
      await open(page, PAGE_PATHS[name]);
      const census = await page
        .locator('main[data-page] [data-section]')
        .evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-section')));
      expect(census).toEqual(sectionsOf(RUNNING_ORDERS[name]));
    });
  }

  test('#knesset-desk opens the national scope', async ({ page }) => {
    await open(page, `${printedAt('consensus-desk').route}#knesset-desk`);
    const sheet = await consensusDesk(page);
    await expect(sheet.getByRole('tab', { selected: true })).toHaveAttribute('aria-controls', /.+/);
    const selected = sheet.getByRole('tab', { selected: true });
    const panel = page.locator(`#${await selected.getAttribute('aria-controls')}`);
    await expect(panel).toHaveAttribute('data-section', 'knesset-desk');
    await expect(panel).toBeVisible();
    await expect(panel).not.toHaveAttribute('inert', /.*/);
  });

  test('the editions answer the keyboard, and the hidden one holds no focus', async ({ page }) => {
    await open(page, printedAt('consensus-desk').route);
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
    await open(page, printedAt('locality-desk').route);
    await expect(page.locator('[data-locality-gate]').first()).toBeAttached();
  });
});

/* ---- H7 the board's pockets and rails (docs/HOME_SHEETS.md §3.6) -------- */

/** The width, in rem, under which the kit's sheets release their areas. */
const collapseRem = Number(
  kitCss.match(/---- narrow screens[^\n]*\*\/\s*@media \(max-width: ([\d.]+)rem\)/)?.[1]
);

const boards = placed.filter(({ sheet }) => sheet.regions.some((region) => region.fill));

test.describe('H7 the pockets and rails', () => {
  for (const { sheet, route, index } of boards) {
    const fills = sheet.regions
      .filter((region) => region.fill)
      .map(({ area, corner }) => ({ area, corner }));

    test(`${pieceOf(sheet)}: at 1440 each pocket sits inside its slab, on its track's line`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await open(page, route);
      const node = sheetAt(page, index);
      await node.scrollIntoViewIfNeeded();
      const pockets = await node.evaluate((root) => {
        const style = getComputedStyle(root);
        const tracks = style.gridTemplateColumns.split(' ').map(parseFloat);
        const gap = parseFloat(style.columnGap);
        const box = root.getBoundingClientRect();
        const rtl = style.direction === 'rtl';
        const start = rtl
          ? box.right - parseFloat(style.paddingRight) - parseFloat(style.borderRightWidth)
          : box.left + parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth);
        /* Each track's physical edges, from the sheet's own start. */
        const lines = tracks.map((size, at) => {
          const from = tracks.slice(0, at).reduce((sum, track) => sum + track + gap, 0);
          return rtl ? [start - from - size, start - from] : [start + from, start + from + size];
        });
        const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
        return [...root.querySelectorAll<HTMLElement>(':scope > [data-area] > [data-fill]')].map(
          (cut) => {
            const own = cut.getBoundingClientRect();
            const slab = (cut.parentElement as HTMLElement).getBoundingClientRect();
            return {
              area: (cut.parentElement as HTMLElement).dataset.area,
              corner: cut.dataset.corner,
              inside:
                own.left >= slab.left - 0.5 &&
                own.right <= slab.right + 0.5 &&
                own.top >= slab.top - 0.5 &&
                own.bottom <= slab.bottom + 0.5,
              onTrack: lines.some(
                ([left, right]) => near(own.left, left) && near(own.right, right)
              ),
            };
          }
        );
      });
      expect(pockets.map(({ area, corner }) => ({ area, corner }))).toEqual(fills);
      for (const pocket of pockets) {
        expect(pocket).toMatchObject({ inside: true, onTrack: true });
      }
    });

    test(`${pieceOf(sheet)}: a focused card's ring shows whole inside its pocket`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await open(page, route);
      const node = sheetAt(page, index);
      const cuts = node.locator(':scope > [data-area] > [data-fill]');
      let checked = 0;
      for (let at = 0; at < (await cuts.count()); at += 1) {
        /* A pocket whose read is empty prints its note, and holds no card to focus. */
        const control = cuts.nth(at).locator('li a[href], li button').first();
        if ((await control.count()) === 0) continue;
        checked += 1;
        await control.scrollIntoViewIfNeeded();
        /* Reached by the keyboard, so the ring is the focus-visible one. */
        await control.focus();
        await page.keyboard.press('Tab');
        await page.keyboard.press('Shift+Tab');
        await expect(control).toBeFocused();
        const ring = await control.evaluate((element) => {
          const style = getComputedStyle(element);
          const grow = parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
          const own = element.getBoundingClientRect();
          const outline = {
            left: own.left - grow,
            right: own.right + grow,
            top: own.top - grow,
            bottom: own.bottom + grow,
          };
          const pocket = element.closest('[data-fill]') as HTMLElement;
          /* Every box between the control and its pocket that clips must hold the ring. */
          const clips: DOMRect[] = [pocket.getBoundingClientRect()];
          for (let up = element.parentElement; up && up !== pocket; up = up.parentElement) {
            if (getComputedStyle(up).overflowX !== 'visible')
              clips.push(up.getBoundingClientRect());
          }
          return {
            drawn: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0,
            whole: clips.every(
              (clip) =>
                outline.left >= clip.left - 0.5 &&
                outline.right <= clip.right + 0.5 &&
                outline.top >= clip.top - 0.5 &&
                outline.bottom <= clip.bottom + 0.5
            ),
          };
        });
        expect(ring).toEqual({ drawn: true, whole: true });
      }
      expect(checked, 'a pocket held a card to focus').toBeGreaterThan(0);
    });

    test(`${pieceOf(sheet)}: a vertical wheel over a rail scrolls the page`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await open(page, route);
      const node = sheetAt(page, index);
      const rail = node.locator('[role="region"]:has(ol)').last();
      await rail.scrollIntoViewIfNeeded();
      /* Hydrated: the rail's carousel has measured its cards. */
      await expect(rail.locator('ol')).toHaveAttribute('style', /transform/, { timeout: 20_000 });
      const box = await rail.boundingBox();
      if (!box) throw new Error('the rail has no box');
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      const room = await page.evaluate(
        () => document.documentElement.scrollHeight - window.innerHeight - window.scrollY
      );
      const delta = room > 200 ? 200 : -200;
      const before = await page.evaluate(() => window.scrollY);
      const track = await rail
        .locator('ol')
        .evaluate((element) => getComputedStyle(element).transform);
      await page.mouse.wheel(0, delta);
      await expect
        .poll(async () => Math.sign((await page.evaluate(() => window.scrollY)) - before))
        .toBe(Math.sign(delta));
      expect(
        await rail.locator('ol').evaluate((element) => getComputedStyle(element).transform)
      ).toBe(track);
    });

    test(`${pieceOf(sheet)}: whole just above the collapse width, stacked just below it`, async ({
      page,
    }) => {
      await open(page, route);
      /* A media query's rem is the initial font size, not the root's. */
      const collapse = await page.evaluate((rem) => {
        const probe = document.createElement('div');
        probe.style.fontSize = 'initial';
        document.body.append(probe);
        const px = parseFloat(getComputedStyle(probe).fontSize) * rem;
        probe.remove();
        return px;
      }, collapseRem);
      for (const [width, stacked] of [
        [Math.floor(collapse) + 1, false],
        [Math.floor(collapse) - 1, true],
      ] as const) {
        await page.setViewportSize({ width, height: 900 });
        const layout = await sheetAt(page, index).evaluate((root) => {
          const tiles = [...root.querySelectorAll<HTMLElement>(':scope > [data-area]')];
          const tops = tiles.map((tile) => {
            const box = tile.getBoundingClientRect();
            return { top: box.top, bottom: box.bottom };
          });
          /* Whole either way: the sheet on the screen, each pocket in its
             slab, and nothing spilling out of a tile that is not a plate. */
          const width = document.documentElement.clientWidth;
          const sheetBox = root.getBoundingClientRect();
          const within = (inner: DOMRect, outer: DOMRect) =>
            inner.left >= outer.left - 0.5 &&
            inner.right <= outer.right + 0.5 &&
            inner.top >= outer.top - 0.5 &&
            inner.bottom <= outer.bottom + 0.5;
          const faults = [
            ...(sheetBox.left < -0.5 || sheetBox.right > width + 0.5 ? ['sheet'] : []),
            ...tiles.flatMap((tile) => [
              ...[...tile.querySelectorAll(':scope > [data-fill]')]
                .filter((cut) => !within(cut.getBoundingClientRect(), tile.getBoundingClientRect()))
                .map(() => `${tile.dataset.area} pocket`),
              ...(tile.dataset.kind !== 'media' &&
              (tile.scrollWidth > tile.clientWidth + 1 || tile.scrollHeight > tile.clientHeight + 1)
                ? [tile.dataset.area ?? '?']
                : []),
            ]),
          ];
          return {
            areas: getComputedStyle(root).gridTemplateAreas,
            inOrder: tops.every((tile, at) => at === 0 || tile.top >= (tops[at - 1]?.bottom ?? 0)),
            faults,
          };
        });
        expect(layout.areas === 'none', `${width}px stacked`).toBe(stacked);
        expect(layout.inOrder, `${width}px one tile per row`).toBe(stacked);
        expect(layout.faults, `${width}px whole`).toEqual([]);
      }
    });

    test(`${pieceOf(sheet)}: a rail's keys move it and keep the focus, passing it on at an end`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await open(page, route);
      const node = sheetAt(page, index);
      const keys = node.locator(':scope > [data-area] > [data-corner] button:not([aria-pressed])');
      if ((await keys.count()) < 2) test.skip(true, 'no rail with keys holds cards');
      const [back, on] = [keys.first(), keys.last()];
      const rail = node.locator('[role="region"]:has(ol)').last();
      await rail.scrollIntoViewIfNeeded();
      await expect(on).toBeEnabled({ timeout: 20_000 });
      await expect(back).toBeDisabled();
      const transform = () => rail.locator('ol').evaluate((element) => element.style.transform);
      const start = await transform();
      await on.focus();
      await page.keyboard.press('Enter');
      await expect(on).toBeFocused();
      await expect.poll(transform).not.toBe(start);
      await expect(back).toBeEnabled();
      /* One card back reaches the start: the back key ends, and the focus passes on. */
      await back.focus();
      await page.keyboard.press('Enter');
      await expect(back).toBeDisabled();
      await expect(on).toBeFocused();
    });

    test(`${pieceOf(sheet)}: a reorder keeps the focused card focused and in view`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await open(page, route);
      const node = sheetAt(page, index);
      const order = node.locator('[role="group"] > button[aria-pressed]');
      if ((await order.count()) === 0) test.skip(true, 'no order to change');
      const rail = node.locator('[role="region"]:has(ol)').last();
      await rail.scrollIntoViewIfNeeded();
      await expect(rail.locator('ol')).toHaveAttribute('style', /transform/, { timeout: 20_000 });
      const card = rail.locator('li[data-rail-key]').nth(1);
      const key = await card.getAttribute('data-rail-key');
      const link = card.locator('a[href]').first();
      await link.focus();
      /* Press another order without taking the focus from the card. */
      const pressed = await order.evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-pressed'))
      );
      const other = order.nth(pressed.indexOf('false'));
      await other.evaluate((button) => (button as HTMLButtonElement).click());
      await expect(other).toHaveAttribute('aria-pressed', 'true');
      const held = rail.locator(`li[data-rail-key="${key}"] a[href]`).first();
      await expect(held).toBeFocused();
      await expect
        .poll(() =>
          held.evaluate((element) => {
            const own = (element.closest('li') as HTMLElement).getBoundingClientRect();
            const view = (
              element.closest('[role="region"] > *') as HTMLElement
            ).getBoundingClientRect();
            return own.left >= view.left - 0.5 && own.right <= view.right + 0.5;
          })
        )
        .toBe(true);
    });
  }
});
