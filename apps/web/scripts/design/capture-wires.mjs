/**
 * The site's wireframes are its own wire print (docs/SITE_BENTO.md §7): this
 * visits every route at 1440 × 900, flips the bar's print toggle, and writes
 * the full page as docs/home-bento/site-wires/<route>.png plus an index.
 *
 * usage: node apps/web/scripts/design/capture-wires.mjs [base-url]
 *        (default http://localhost:3601; run from the repository root)
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import sharp from 'sharp';

const require = createRequire(new URL('../../package.json', import.meta.url));
const { chromium } = require('@playwright/test');

const BASE = process.argv[2] ?? 'http://localhost:3601';
const OUT = path.resolve('docs/home-bento/site-wires');

/** Palette size of a wire capture: paper, ink and the mark blue, with their antialiased steps. */
const WIRE_COLOURS = 32;

/** Every public page, by group (docs/SITE_BENTO.md §5); dynamic routes are captured from their lists. */
const ROUTES = [
  '/', '/how-it-works', '/what-is-taruu', '/about', '/faq', '/pricing', '/support', '/download',
  '/economics', '/explore', '/feed', '/knesset', '/government', '/mandate', '/votes', '/votes/archive',
  '/treasury', '/coin', '/store', '/store/cart', '/privacy', '/terms', '/refund', '/sign-in', '/sign-up',
];

const fileOf = (route) => (route === '/' ? 'home' : route.slice(1).replaceAll('/', '_')) + '.png';

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const rows = [];
for (const route of ROUTES) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem('taruu.muni.dismissed', '1');
    } catch {
      /* the modal may show; the wire print is still the page's */
    }
  });
  const response = await page.goto(BASE + route, { waitUntil: 'networkidle' }).catch(() => null);
  const status = response?.status() ?? 0;
  const toggle = page.locator('header button[aria-pressed]').first();
  if (status < 400 && (await toggle.count())) {
    await toggle.click();
    await page.waitForTimeout(300);
    // The wire print is greyscale and one blue: a small palette loses
    // nothing visible and keeps each capture a fraction of its RGB size.
    const shot = await page.screenshot({ fullPage: true });
    await sharp(shot).png({ palette: true, colours: WIRE_COLOURS, effort: 10 }).toFile(path.join(OUT, fileOf(route)));
    rows.push(`| \`${route}\` | ![${route}](./${fileOf(route)}) |`);
  } else {
    rows.push(`| \`${route}\` | not captured (status ${status}) |`);
  }
  console.log(route, status);
  await page.close();
}
await browser.close();
await writeFile(
  path.join(OUT, 'README.md'),
  `# Site wireframes\n\nEach page's own wire print, captured at 1440 × 900 by \`apps/web/scripts/design/capture-wires.mjs\` (docs/SITE_BENTO.md §7).\n\n| Route | Wireframe |\n| ----- | --------- |\n${rows.join('\n')}\n`
);
