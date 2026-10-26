/**
 * How a design script visits the site (docs/SITE_BENTO.md §7): as no one.
 * The locality gate stands down, nothing that counts a visit runs, motion is
 * reduced so every figure has landed, and the print is switched with the
 * bar's own toggle, found by its one name as tests/e2e/site-bento.spec.ts
 * finds it (the bar's other pressed-state button is the live pause).
 */
import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { LOCALITY_DISMISS_KEY } from '@sync/civic/locality-keys';

/** Hosts that count a visit (GA and the Convex beacon): a capture is not one. */
const COUNTS_A_VISIT = /(^|\.)(googletagmanager\.com|google-analytics\.com|convex\.site)$/;

/** The print toggle by its name in each locale. */
const PRINT_TOGGLE = new RegExp(`^(${Object.values(BENTO_COPY).map((copy) => copy.printToggle).join('|')})$`);

/** A cold dev server compiles a route on its first visit. */
const LOAD_MS = 180_000;
/** How long a loaded page may take to fall quiet: a live page polls its ledger and may never. */
const SETTLE_MS = 15_000;

/**
 * Opens `url` in a fresh page of `browser` at `viewport`.
 * @param {import('@playwright/test').Browser} browser
 * @param {string} url
 * @param {{ width: number, height: number }} viewport
 * @returns {Promise<{ page: import('@playwright/test').Page, status: number }>} status 0 when the document never loaded
 */
export async function visit(browser, url, viewport) {
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
  await page.route((target) => COUNTS_A_VISIT.test(target.hostname), (route) => route.abort());
  await page.addInitScript((key) => {
    try {
      sessionStorage.setItem(key, '1');
    } catch {
      /* storage unavailable: the gate may show, the page still prints */
    }
  }, LOCALITY_DISMISS_KEY);
  const response = await page.goto(url, { waitUntil: 'load', timeout: LOAD_MS }).catch(() => null);
  await page.waitForLoadState('networkidle', { timeout: SETTLE_MS }).catch(() => undefined);
  return { page, status: response?.status() ?? 0 };
}

/**
 * Sets the stage's print with the bar's toggle.
 * @param {import('@playwright/test').Page} page
 * @param {'design' | 'wire'} print
 * @returns {Promise<boolean>} false when the page prints no toggle
 */
export async function setPrint(page, print) {
  if ((await page.locator(`[data-print="${print}"]`).count()) > 0) return true;
  const toggle = page.locator('header').getByRole('button', { name: PRINT_TOGGLE });
  if ((await toggle.count()) === 0) return false;
  await toggle.first().click();
  await page.waitForFunction((wanted) => document.querySelector(`[data-print="${wanted}"]`) !== null, print);
  return true;
}
