/**
 * The site's wireframes are its own wire print (docs/SITE_BENTO.md §7): this
 * visits every route a visitor reads at 1440 × 900, flips the bar's print
 * toggle, and writes the full page as docs/home-bento/site-wires/<route>.png
 * plus an index. A member's route it leaves to the Figma print, which reads
 * it signed in (docs/FIGMA_PRINT.md §3.5): read here, with no session, it
 * would be the page that route sends a visitor to.
 *
 * usage: node apps/web/scripts/design/capture-wires.mjs [base-url]
 *        (default http://localhost:3601; run from the repository root)
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import sharp from 'sharp';
import { readerOf, ROUTES, stemOf } from './routes.mjs';
import { setPrint, visit } from './visit.mjs';

const require = createRequire(new URL('../../package.json', import.meta.url));
const { chromium } = require('@playwright/test');

const BASE = process.argv[2] ?? 'http://localhost:3601';
const OUT = path.resolve('docs/home-bento/site-wires');

/** Palette size of a wire capture: paper, ink and the mark blue, with their antialiased steps. */
const WIRE_COLOURS = 32;

const fileOf = (route) => `${stemOf(route)}.png`;
/** The routes a capture with no session reads as themselves. */
const VISITOR_ROUTES = ROUTES.filter((route) => readerOf(route) === 'visitor');

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();
const rows = [];
for (const route of VISITOR_ROUTES) {
  const { page, status } = await visit(browser, BASE + route, { width: 1440, height: 900 });
  if (status >= 200 && status < 400 && (await setPrint(page, 'wire'))) {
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
