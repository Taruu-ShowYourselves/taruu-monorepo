// @ts-check
/**
 * Captures the running product for the homepage film (docs/SITE_BENTO.md §4.3).
 *
 * Every shot is a page plus a declaration of what the film reads from it: the
 * texture (a 2x clip of the page), element boxes in that texture's CSS-px
 * space, an empty plate (the same clip with the moving elements hidden), a 4x
 * cutout of a hero element, and the page's own words the captions reuse. The
 * film never restates a figure: whatever it prints comes from layout.json.
 *
 *   node capture.mjs                  every shot
 *   node capture.mjs search desk      only these shots (the rest of layout.json is kept)
 *
 * FILM_BASE_URL (default http://localhost:3601) is the running apps/web.
 * Playwright is resolved from apps/web, which already depends on it.
 */
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// The vote page's own copy, so the shots find its panels by the names it prints.
import { VOTE_DETAIL_COPY } from '../../../../packages/civic/src/press/ActVote.copy.ts';
import { LOCALITY_DISMISS_KEY } from '../../../../packages/civic/src/locality-keys.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const requireFromWeb = createRequire(path.join(here, '../../package.json'));
/** @type {typeof import('@playwright/test')} */
const { chromium } = requireFromWeb('@playwright/test');

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {import('@playwright/test').Locator} Locator */
/** @typedef {{ x: number, y: number, w: number, h: number }} Box */

const CONFIG = {
  base: process.env.FILM_BASE_URL ?? 'http://localhost:3601',
  out: path.join(here, 'public/captures'),
  viewport: { width: 1920, height: 1080 },
  scale: 2,
  heroScale: 4,
  settleMs: 900,
  /** The town the film searches for and opens: one name, typed and then visited. */
  municipality: 'חיפה',
  /** The bill the ballot shot opens, picked from the government page's list by title. */
  billMatch: 'פקודת העיריות',
};

/** Hide the dev overlay; a production build has none. */
const CHROME_CSS = 'nextjs-portal{display:none!important}';

const sleep = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

/** A locator's box in page space (CSS px, scroll-independent). */
const pageBox = async (/** @type {Locator} */ loc) =>
  loc.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x + window.scrollX, y: r.y + window.scrollY, w: r.width, h: r.height };
  });

/** A locator's box in viewport space. */
const viewBox = async (/** @type {Locator} */ loc) =>
  loc.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height };
  });

const round = (/** @type {Box} */ b) => ({
  x: Math.round(b.x * 10) / 10,
  y: Math.round(b.y * 10) / 10,
  w: Math.round(b.w * 10) / 10,
  h: Math.round(b.h * 10) / 10,
});

/** Shift a page-space box into a clip's space. */
const inClip = (/** @type {Box} */ b, /** @type {number} */ top) => round({ ...b, y: b.y - top });

const text = async (/** @type {Locator} */ loc) => ((await loc.textContent()) ?? '').replace(/\s+/g, ' ').trim();

/** Sections are found by their heading's words, never by hashed CSS-module classes. */
const sectionByHeading = (/** @type {Page} */ page, /** @type {string | RegExp} */ name) =>
  page.locator('section').filter({ has: page.getByRole('heading', { name }) }).first();

/** Open a route, let fonts, images and reveals land, and return to the top. */
const open = async (/** @type {Page} */ page, /** @type {string} */ route) => {
  await page.goto(CONFIG.base + route, { waitUntil: 'networkidle', timeout: 120_000 });
  await page.addStyleTag({ content: CHROME_CSS });
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.8;
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    window.scrollTo(0, 0);
    await document.fonts.ready;
    await Promise.all(
      [...document.images].filter((i) => !i.complete).map((i) => new Promise((r) => { i.onload = i.onerror = r; })),
    );
  });
  await sleep(CONFIG.settleMs);
};

/** Screenshot a page-space clip, then the same clip with `hide` made invisible (the empty plate). */
const plateAndTexture = async (
  /** @type {Page} */ page,
  /** @type {string} */ name,
  /** @type {{ top: number, height: number }} */ clip,
  /** @type {Locator[]} */ hide,
) => {
  const shape = { x: 0, y: clip.top, width: CONFIG.viewport.width, height: clip.height };
  await page.screenshot({ path: path.join(CONFIG.out, `${name}.png`), fullPage: true, clip: shape });
  for (const loc of hide) await loc.evaluate((el) => { /** @type {HTMLElement} */ (el).style.visibility = 'hidden'; });
  await page.screenshot({ path: path.join(CONFIG.out, `${name}-plate.png`), fullPage: true, clip: shape });
  for (const loc of hide) await loc.evaluate((el) => { /** @type {HTMLElement} */ (el).style.visibility = ''; });
  return { file: `${name}.png`, plate: `${name}-plate.png`, w: CONFIG.viewport.width, h: clip.height };
};

/**
 * The shots. Each returns its layout entry; `ctx` carries what an earlier
 * shot learnt (the bill's route) to a later one.
 * @type {Record<string, (env: { page: Page, hero: Page, ctx: Record<string, string> }) => Promise<Record<string, unknown>>>}
 */
const SHOTS = {
  /** The local desks: type the town's name into the authority search, one state per letter. */
  async search({ page }) {
    await open(page, '/explore');
    const heading = page.getByRole('heading', { name: /דסקי הרשויות/ }).first();
    const desk = page.locator('section').filter({ has: heading }).first();
    const input = desk.getByRole('combobox').first();
    const label = page.locator(`label[for="${await input.getAttribute('id')}"]`);
    // The clip is the desk itself, one frame high: chrome-agnostic, like every shot.
    const clip = { top: Math.floor((await pageBox(desk)).y), height: CONFIG.viewport.height };
    const shape = { x: 0, y: clip.top, width: CONFIG.viewport.width, height: clip.height };
    const name = CONFIG.municipality;
    const letters = [...name];
    const states = [];
    for (let i = 0; i <= letters.length; i += 1) {
      const typed = letters.slice(0, i).join('');
      await input.fill(typed);
      // Keep the desk under the sticky bar, so the list opens below the field as a reader sees it.
      await page.evaluate((top) => window.scrollTo(0, top - 300), clip.top);
      await sleep(500);
      const file = `search-${i}.png`;
      await page.screenshot({ path: path.join(CONFIG.out, file), fullPage: true, clip: shape });
      states.push({ file, typed });
    }
    const option = page.getByRole('option', { name, exact: true }).first();
    // The town's row is the link holding its name: the row also prints its counts.
    const result = desk.getByRole('link').filter({ has: page.getByText(name, { exact: true }) }).first();
    return {
      w: CONFIG.viewport.width,
      h: clip.height,
      states,
      boxes: {
        heading: inClip(await pageBox(heading), clip.top),
        input: inClip(await pageBox(input.locator('xpath=ancestor::*[contains(@class,"MuiInputBase-root")][1]')), clip.top),
        option: inClip(await pageBox(option), clip.top),
        result: inClip(await pageBox(result), clip.top),
      },
      words: { heading: await text(heading), label: await text(label), typed: name },
      route: (await result.getAttribute('href')) ?? `/municipality/${encodeURIComponent(name)}`,
    };
  },

  /** The town's desk: its profile and the topics on its table. The first topic is the hero. */
  async desk({ page, hero, ctx }) {
    const route = ctx.deskRoute ?? `/municipality/${encodeURIComponent(CONFIG.municipality)}`;
    await open(page, route);
    const title = page.getByRole('heading', { level: 1 }).first();
    const table = sectionByHeading(page, /על השולחן/);
    const tableHeading = table.getByRole('heading', { level: 2 }).first();
    const tiles = table.locator('article');
    const count = await tiles.count();
    const tileBoxes = [];
    for (let i = 0; i < count; i += 1) tileBoxes.push(await pageBox(tiles.nth(i)));
    const tableBox = await pageBox(table);
    const top = Math.floor((await pageBox(page.locator('main').first())).y);
    const clip = { top, height: Math.ceil(Math.min(tableBox.y + tableBox.h + 40, tileBoxes[0].y + 1700) - top) };
    const texture = await plateAndTexture(page, 'desk', clip, [tiles.first()]);

    await open(hero, route);
    const heroTile = sectionByHeading(hero, /על השולחן/).locator('article').first();
    await heroTile.screenshot({ path: path.join(CONFIG.out, 'desk-hero@4x.png') });

    return {
      ...texture,
      hero: 'desk-hero@4x.png',
      boxes: {
        title: inClip(await pageBox(title), clip.top),
        table: inClip(tableBox, clip.top),
        tiles: tileBoxes.map((b) => inClip(b, clip.top)),
      },
      words: {
        town: await text(title),
        table: await text(tableHeading),
        heroTitle: await text(tiles.first().getByRole('heading').first()),
      },
    };
  },

  /** The Knesset roster: every member the Knesset lists, with the civic score. Also finds the bill. */
  async roster({ page, ctx }) {
    await open(page, '/government');
    const house = sectionByHeading(page, /הבית מול הציבור/);
    const bills = house.locator('a[href*="/votes/"]');
    const pick = bills.filter({ hasText: CONFIG.billMatch }).first();
    const bill = (await pick.count()) ? pick : bills.first();
    ctx.ballotRoute = (await bill.getAttribute('href')) ?? '';

    const roster = sectionByHeading(page, /מצבת הכנסת/);
    const heading = roster.getByRole('heading', { level: 2 }).first();
    const members = roster.locator('a[href*="/government/"]');
    const rosterBox = await pageBox(roster);
    const clip = { top: Math.floor(rosterBox.y - 48), height: 1880 };
    const all = await members.all();
    const inside = [];
    for (const m of all) {
      const b = await pageBox(m);
      if (b.y + b.h <= clip.top + clip.height) inside.push({ loc: m, box: b });
    }
    const texture = await plateAndTexture(page, 'roster', clip, inside.map((m) => m.loc));
    return {
      ...texture,
      boxes: {
        heading: inClip(await pageBox(heading), clip.top),
        members: inside.map((m) => inClip(m.box, clip.top)),
      },
      words: { heading: await text(heading), listed: String(all.length) },
    };
  },

  /** The ballot: the bill's page, its options in the results panel. */
  async ballot({ page, ctx }) {
    if (!ctx.ballotRoute) throw new Error('ballot needs the roster shot first (it picks the bill)');
    await open(page, ctx.ballotRoute);
    const title = page.getByRole('heading', { level: 1 }).first();
    const results = page.getByRole('region', { name: VOTE_DETAIL_COPY.he.resultsAria, exact: true });
    const options = results.locator('li');
    const count = await options.count();
    const optionBoxes = [];
    const labels = [];
    for (let i = 0; i < count; i += 1) {
      optionBoxes.push(await pageBox(options.nth(i)));
      const lines = (await options.nth(i).innerText()).split('\n').map((l) => l.trim());
      labels.push(lines.find((l) => /\p{L}/u.test(l) && !/\d/.test(l)) ?? '');
    }
    const resultsBox = await pageBox(results);
    const top = Math.floor((await pageBox(page.locator('main').first())).y);
    const clip = { top, height: Math.ceil(resultsBox.y + resultsBox.h + 360 - top) };
    const texture = await plateAndTexture(page, 'ballot', clip, await options.all());
    return {
      ...texture,
      boxes: {
        title: inClip(await pageBox(title), clip.top),
        results: inClip(resultsBox, clip.top),
        options: optionBoxes.map((b) => inClip(b, clip.top)),
      },
      words: { title: await text(title), options: labels },
      route: ctx.ballotRoute,
    };
  },
};

/** Run order: the roster picks the bill the ballot opens; the search finds the desk's route. */
const ORDER = ['search', 'desk', 'roster', 'ballot'];

const main = async () => {
  const wanted = process.argv.slice(2);
  const run = wanted.length ? ORDER.filter((n) => wanted.includes(n) || (n === 'roster' && wanted.includes('ballot'))) : ORDER;
  await mkdir(CONFIG.out, { recursive: true });
  const layoutPath = path.join(CONFIG.out, 'layout.json');
  /** @type {Record<string, any>} */
  const layout = await readFile(layoutPath, 'utf8').then(JSON.parse).catch(() => ({}));

  const browser = await chromium.launch();
  const context = (/** @type {number} */ scale) =>
    browser.newContext({ viewport: CONFIG.viewport, deviceScaleFactor: scale, locale: 'he-IL', reducedMotion: 'reduce' })
      .then(async (c) => {
        // The locality prompt is dismissed the way its own control does it (packages/civic/src/locality.ts).
        await c.addInitScript((key) => { try { sessionStorage.setItem(key, '1'); } catch { /* storage blocked */ } }, LOCALITY_DISMISS_KEY);
        return c;
      });
  const page = await (await context(CONFIG.scale)).newPage();
  const hero = await (await context(CONFIG.heroScale)).newPage();
  /** @type {Record<string, string>} */
  const ctx = { deskRoute: layout.search?.route, ballotRoute: layout.ballot?.route };
  try {
    for (const name of run) {
      const entry = await SHOTS[name]({ page, hero, ctx });
      if (name === 'search') ctx.deskRoute = /** @type {string} */ (entry.route);
      layout[name] = entry;
      console.log(`captured ${name}`);
    }
  } finally {
    await browser.close();
  }
  layout.meta = { base: CONFIG.base, scale: CONFIG.scale, capturedAt: new Date().toISOString() };
  await writeFile(layoutPath, `${JSON.stringify(layout, null, 1)}\n`);
  console.log('wrote', path.relative(here, layoutPath));
};

await main();
