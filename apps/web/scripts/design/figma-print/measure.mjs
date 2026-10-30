/**
 * Measure (docs/FIGMA_PRINT.md §3.1): reads every route at both viewports and
 * both prints from the fixture build of HEAD, and writes one raw tree per
 * route and viewport to `.figma-print/raw/` (`CONFIG.paths.raw`).
 *
 * The page is read twice in one load, design then wire, with its data held
 * still between them (`hold.mjs`). Structure and boxes come from the design
 * read, and the tree counts every box the wire read moved (`structure.mjs`).
 * Paints, visibility and the authored token behind each value are kept per
 * print (`protocol.mjs`).
 *
 * It reads the fixture build (`serve-build.mjs`, docs/FIGMA_PRINT.md §3.5)
 * and nothing else: before it asks the base for anything, the base must be on
 * this machine's loopback, and before it opens a page, the build must name
 * its fixture backend, its run and a backend on loopback, or it reads no
 * route. Every route is read in a fresh browser context that reaches only the
 * build's origin and its backend's (`session.mjs`), as the route's reader
 * (`routes.mjs`). A member's context holds the member's session the build's
 * run minted, once the served stamp names that run, and a member's read
 * stands only where it landed on its route, signed in.
 *
 * usage: node apps/web/scripts/design/figma-print/measure.mjs [base-url] [--routes=/,/about]
 */
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { readerOf, ROUTES, stemOf } from '../routes.mjs';
import { setPrint, visit } from '../visit.mjs';
import { APP, CONFIG, PLACEHOLDER_PROPS, STYLE_PROPS } from './config.mjs';
import { dataHold } from './hold.mjs';
import { BUILD_STAMP, BUILT_PATHSPECS, buildStampFrom, inputsOf, whyNoFixture, whyStale } from './inputs.mjs';
import { readProtocol, readsLine } from './protocol.mjs';
import { egressSink, hostsLine, isLoopback, landedOf, offBuildOf, originsOfBuild, readerContext, readSession, SESSION_CHECK, storageStateOf } from './session.mjs';
import { mergeStructure, structureOf } from './structure.mjs';
import { LAYOUT_UNIT, walk } from './walker.mjs';

const require = createRequire(path.join(APP, 'package.json'));
const { chromium } = require('@playwright/test');

const args = process.argv.slice(2);
const base = args.find((arg) => !arg.startsWith('--')) ?? CONFIG.backend.base;
const only = args.find((arg) => arg.startsWith('--routes='))?.slice('--routes='.length).split(',');
const routes = only ?? ROUTES;

const git = (...gitArgs) => execFileSync('git', gitArgs, { cwd: APP, encoding: 'utf8' }).trim();

/**
 * Waits until the stage's layout holds still: its height and element count
 * unchanged for the quiet window, nothing busy, and none of the data reads
 * the hold counts (`inFlight`) still to land.
 */
async function settle(page, inFlight) {
  const { quietMs, maxMs, pollMs } = CONFIG.settle;
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const started = Date.now();
  let last = '';
  let quietSince = Date.now();
  while (Date.now() - started < maxMs) {
    const layout = await page.evaluate(
      (rootSelector) => {
        const root = document.querySelector(rootSelector) ?? document.body;
        return [document.documentElement.scrollHeight, root.querySelectorAll('*').length, document.querySelectorAll('[aria-busy="true"]').length];
      },
      CONFIG.root
    );
    const now = JSON.stringify([...layout, inFlight()]);
    if (now !== last) {
      last = now;
      quietSince = Date.now();
    } else if (Date.now() - quietSince >= quietMs && layout[2] === 0 && inFlight() === 0) {
      return true;
    }
    await page.waitForTimeout(pollMs);
  }
  return false;
}

/** One print's per-element facts from its walk, keyed by data-fp. */
function perPrint(walked, protocol) {
  const nodes = {};
  const visitTree = (node) => {
    nodes[node.id] = { s: node.style, ...(node.none ? { none: true } : {}), ...(node.svg ? { svg: node.svg } : {}), ...(node.field ? { placeholder: node.field.placeholderStyle } : {}), ...protocol.perNode[node.id] };
    for (const kid of node.kids ?? []) if (kid.text === undefined) visitTree(kid);
  };
  visitTree(walked.root);
  return { styles: walked.styles, tokens: walked.tokens, nodes, pseudo: protocol.pseudo };
}

/**
 * Every scroller at its start, the document aside: the print shows what a
 * scroller holds at rest, where a scroll snap (with the snap turned off in the
 * style tag) or a script would move it only at runtime. Each one jumps, with
 * smooth scrolling off in the style tag too, and the page runs two frames so a
 * scroll handler can answer; the count is of the scrollers still off their start.
 */
const atRest = (page) =>
  page.evaluate(async () => {
    const offStart = () => [...document.querySelectorAll('*')].filter((element) => element !== document.scrollingElement && (element.scrollLeft !== 0 || element.scrollTop !== 0));
    for (const element of offStart()) element.scrollTo({ left: 0, top: 0, behavior: 'instant' });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return offStart().length;
  });

/** The build stamp the served build carries (serve-build.mjs), or null where it serves none. */
async function servedBuild() {
  const response = await fetch(new URL(`/${BUILD_STAMP}`, base), { cache: 'no-store' }).catch(() => null);
  return response?.ok ? buildStampFrom(await response.json().catch(() => null)) : null;
}

/**
 * `browser` as visit opens a page in it: each page in a fresh context of its
 * reader's (`readerContext`), with `attach` run on the page before it loads.
 */
const opening = (browser, reader, attach) => ({
  newPage: async (options) => {
    const context = await readerContext(browser, { ...reader, options });
    const page = await context.newPage();
    await attach(page);
    return page;
  },
});

/** The site's session check, asked by the page with the cookies it holds: its status and answer. */
const askSession = ({ path, method }) =>
  fetch(path, { method, credentials: 'same-origin' }).then(
    async (response) => ({ status: response.status, body: await response.json().catch(() => null) }),
    () => null
  );

/**
 * The reader of `route` as its context needs it: the origins its page may
 * reach, and for a member, the member's session of the run the served build
 * names, read anew for each route, as the run renews it. Or why the route
 * has no reader to read it.
 */
function readerFor(route, { stamp, origins, sink, stopped }) {
  const reading = { origins, sink, stopped };
  if (readerOf(route) !== 'member') return { ok: true, reader: reading, member: null };
  const read = readSession({ run: stamp.build?.run, origin: new URL(base).origin });
  if (!read.ok) return { ok: false, error: `no member session: ${read.error}` };
  return { ok: true, reader: { ...reading, storageState: storageStateOf(read.session) }, member: read.session.member };
}

async function measureOne(browser, route, viewport, stamp, reading) {
  const reader = readerFor(route, { stamp, ...reading });
  if (!reader.ok) return { route, viewport: viewport.name, status: 0, error: reader.error };
  const hold = dataHold(new URL(base).origin, reading.origins);
  const { page, status } = await visit(opening(browser, reader.reader, hold.attach), base + route, { width: viewport.width, height: viewport.height });
  try {
    if (status < 200 || status >= 400) return { route, viewport: viewport.name, status, error: 'not loaded' };
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; scroll-snap-type: none !important; scroll-behavior: auto !important; }' });
    // The data holds from before the first settle, so both prints read the state the load left.
    await hold.freeze();
    const settled = {};
    // Per print, the most scrollers found off their start before any of its reads.
    const restless = {};
    const walks = {};
    // Both walks first and back to back, so the two prints read one state of the page.
    for (const print of CONFIG.prints) {
      if (!(await setPrint(page, print))) return { route, viewport: viewport.name, status, error: `no ${print} print` };
      settled[print] = await settle(page, hold.inFlight);
      restless[print] = await atRest(page);
      walks[print] = await page.evaluate(walk, { root: CONFIG.root, styleProps: STYLE_PROPS, placeholderProps: PLACEHOLDER_PROPS, layoutUnit: LAYOUT_UNIT });
    }
    if (reader.member) {
      // The member route sends a reader without a session to /sign-in: a read stands only on the route, signed in as the member.
      const landed = landedOf({ route, pathname: await page.evaluate(() => window.location.pathname), answer: await page.evaluate(askSession, SESSION_CHECK), member: reader.member });
      if (landed) return { route, viewport: viewport.name, status, error: landed };
    }
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const prints = {};
    const reads = {};
    for (const print of [...CONFIG.prints].reverse()) {
      await setPrint(page, print);
      restless[print] = Math.max(restless[print], await atRest(page));
      // DOM.getBoxModel answers in the viewport; the walk read the document.
      const scroll = await page.evaluate(() => [window.scrollX, window.scrollY]);
      const protocol = await readProtocol(cdp, walks[print], scroll);
      prints[print] = perPrint(walks[print], protocol);
      reads[print] = protocol.reads;
    }
    const html = await page.content();
    const buildId = /\\?"b\\?":\\?"([\w-]{10,40})\\?"/.exec(html)?.[1] ?? null;
    const tree = structureOf(walks.design.root);
    const geometry = mergeStructure(tree, walks.wire.root);
    return {
      route,
      viewport: viewport.name,
      size: [viewport.width, viewport.height],
      status,
      stamp: { ...stamp, buildId, measuredAt: new Date().toISOString() },
      lang: walks.design.lang,
      dir: walks.design.dir,
      page: walks.design.page,
      settled,
      restless,
      geometry,
      reads,
      fonts: walks.design.fonts,
      tree,
      prints,
    };
  } finally {
    await page.context().close();
  }
}

// The base is asked for nothing, not even its stamp, unless it is on this machine.
if (!isLoopback(base)) {
  console.error(`measure: ${base} is not on this machine's loopback; it reads only the fixture build serve-build.mjs serves there`);
  process.exit(2);
}
const build = await servedBuild();
// A build of no fixture is read not at all: the plan would refuse its trees whatever it is told, and its data is not the fixture's.
const unfixtured = whyNoFixture({ build });
const origins = originsOfBuild({ base, build });
if (unfixtured.length > 0 || !origins.ok) {
  console.error(`measure: ${base} serves no fixture build (${(unfixtured.length > 0 ? unfixtured : [origins.error]).join(', ')}); serve one with serve-build.mjs; no route was read`);
  process.exit(2);
}
await mkdir(CONFIG.paths.raw, { recursive: true });
// A page reaches the build and its backend, and the sink refuses the rest, whichever way it was asked for.
const sink = await egressSink();
const browser = await chromium.launch();
const stamp = {
  commit: git('rev-parse', 'HEAD'),
  dirty: git('status', '--porcelain', '--', ...BUILT_PATHSPECS).split('\n').filter(Boolean),
  inputs: inputsOf(),
  base,
  build,
  browser: browser.version(),
};
// What the plan will hold against every tree of this run, said before the run rather than after it.
const refused = whyStale(stamp, stamp.inputs);
if (refused.length > 0) console.warn(`measure: the plan will refuse these trees (${refused.join(', ')}); commit the source and serve its build with serve-build.mjs`);
const reading = { origins: origins.origins, sink };
const summary = [];
try {
  for (const route of routes) {
    for (const viewport of CONFIG.viewports) {
      const started = Date.now();
      // What the page tried off the build and the sink refused, for this route alone.
      const stopped = [];
      sink.take();
      const raw = await measureOne(browser, route, viewport, stamp, { ...reading, stopped });
      const off = offBuildOf(stopped, sink.take());
      const offLine = `${off.count > 0 ? `, ${off.count} off the build stopped (${hostsLine(off.hosts)})` : ''}${off.refused > 0 ? `, the sink refused ${off.refused} (${hostsLine(off.refusedHosts)})` : ''}`;
      const file = path.join(CONFIG.paths.raw, `${stemOf(route)}.${viewport.name}.json`);
      if (!raw.error) await writeFile(file, JSON.stringify(raw));
      const line = raw.error
        ? `${route} ${viewport.name}: ${raw.error} (status ${raw.status})${offLine}`
        : `${route} ${viewport.name}${readerOf(route) === 'visitor' ? '' : ` as ${readerOf(route)}`}: ${raw.page.join('×')}, moved ${raw.geometry.moved} (max ${raw.geometry.maxDelta}px), settled ${JSON.stringify(raw.settled)}${Object.values(raw.restless).some((count) => count > 0) ? `, restless ${JSON.stringify(raw.restless)}` : ''}${readsLine(raw.reads)}${offLine}, ${Math.round((Date.now() - started) / 1000)}s`;
      summary.push(line);
      console.log(line);
    }
  }
} finally {
  await browser.close();
  await sink.close();
}
await writeFile(path.join(CONFIG.paths.raw, 'summary.txt'), `${summary.join('\n')}\n`);
