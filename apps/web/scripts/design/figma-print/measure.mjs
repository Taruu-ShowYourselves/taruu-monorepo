/**
 * Measure (docs/FIGMA_PRINT.md §3.1): reads every route at both viewports and
 * both prints from the HEAD production build, and writes one raw tree per
 * route and viewport to `.figma-print/raw/`.
 *
 * The page is read twice in one load, design then wire. Structure and boxes
 * come from the design read, and the wire read must not move a box. Paints,
 * visibility and the authored token behind each value are kept per print.
 *
 * usage: node apps/web/scripts/design/figma-print/measure.mjs [base-url] [--routes /,/about]
 */
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { ROUTES, stemOf } from '../routes.mjs';
import { setPrint, visit } from '../visit.mjs';
import { bindingsOf, keywordsOf } from './cascade.mjs';
import { APP, CONFIG, INSETS, PLACEHOLDER_PROPS, STYLE_PROPS } from './config.mjs';
import { INPUTS, inputsOf } from './inputs.mjs';
import { LAYOUT_UNIT, walk } from './walker.mjs';

const require = createRequire(path.join(APP, 'package.json'));
const { chromium } = require('@playwright/test');

const args = process.argv.slice(2);
const base = args.find((arg) => !arg.startsWith('--')) ?? CONFIG.base;
const only = args.find((arg) => arg.startsWith('--routes='))?.slice('--routes='.length).split(',');
const routes = only ?? ROUTES;

const git = (...gitArgs) => execFileSync('git', gitArgs, { cwd: APP, encoding: 'utf8' }).trim();

/** Waits until the stage's layout holds still: its height and element count unchanged for the quiet window. */
async function settle(page) {
  const { quietMs, maxMs, pollMs } = CONFIG.settle;
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const started = Date.now();
  let last = '';
  let quietSince = Date.now();
  while (Date.now() - started < maxMs) {
    const now = await page.evaluate(
      (rootSelector) => {
        const root = document.querySelector(rootSelector) ?? document.body;
        return JSON.stringify([document.documentElement.scrollHeight, root.querySelectorAll('*').length, document.querySelectorAll('[aria-busy="true"]').length]);
      },
      CONFIG.root
    );
    if (now !== last) {
      last = now;
      quietSince = Date.now();
    } else if (Date.now() - quietSince >= quietMs && JSON.parse(now)[2] === 0) {
      return true;
    }
    await page.waitForTimeout(pollMs);
  }
  return false;
}

/** Every element node of a DOM.getDocument tree, with its data-fp id and pseudo-elements. */
function indexDocument(documentNode) {
  const byFp = new Map();
  const stack = [documentNode];
  while (stack.length > 0) {
    const node = stack.pop();
    const attributes = node.attributes ?? [];
    for (let index = 0; index < attributes.length; index += 2) {
      if (attributes[index] === 'data-fp') byFp.set(attributes[index + 1], node);
    }
    for (const child of node.children ?? []) stack.push(child);
    if (node.contentDocument) stack.push(node.contentDocument);
  }
  return byFp;
}

/** Runs `task` over `items` with a bounded number in flight. */
async function inBatches(items, task) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(CONFIG.cdpBatch, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]).catch((error) => ({ error: String(error?.message ?? error) }));
    }
  });
  await Promise.all(workers);
  return results;
}

const paintsPseudo = (style) =>
  style.content !== 'none' &&
  style.content !== 'normal' &&
  style.display !== 'none' &&
  (style['background-color'] !== 'rgba(0, 0, 0, 0)' ||
    style['background-image'] !== 'none' ||
    style['box-shadow'] !== 'none' ||
    ['top', 'right', 'bottom', 'left'].some((side) => style[`border-${side}-width`] !== '0px' && style[`border-${side}-style`] !== 'none') ||
    /^"[^"]*\S[^"]*"$/.test(style.content));

/** A box's keywords without its insets unless it is positioned: an inset applies to nothing else. */
const positionedKeywords = (keywords, position) => (position && position !== 'static' ? keywords : Object.fromEntries(Object.entries(keywords).filter(([name]) => !INSETS.includes(name))));

/** The DevTools reads of one print: authored tokens, faces used, and painting pseudo-elements. */
async function readProtocol(cdp, walked) {
  const { root: documentNode } = await cdp.send('DOM.getDocument', { depth: -1, pierce: false });
  const byFp = indexDocument(documentNode);
  const rendered = [];
  const withText = new Set();
  // Each element's computed direction maps its logical sides; a pseudo-element reads its host's.
  const directionOf = new Map();
  const positionOf = new Map();
  const visitTree = (node) => {
    if (!node.none) rendered.push(node.id);
    directionOf.set(node.id, walked.styles[node.style]?.direction);
    positionOf.set(node.id, walked.styles[node.style]?.position);
    for (const kid of node.kids ?? []) {
      if (kid.text !== undefined) withText.add(node.id);
      else visitTree(kid);
    }
  };
  visitTree(walked.root);

  const bindings = await inBatches(rendered, async (fp) => {
    const node = byFp.get(fp);
    if (!node) return null;
    const match = await cdp.send('CSS.getMatchedStylesForNode', { nodeId: node.nodeId });
    return { bind: bindingsOf(match, directionOf.get(fp)), keywords: keywordsOf(match, directionOf.get(fp)) };
  });
  const faces = await inBatches([...withText], async (fp) => {
    const node = byFp.get(fp);
    if (!node) return null;
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId: node.nodeId });
    return fonts.slice().sort((a, b) => b.glyphCount - a.glyphCount)[0]?.familyName ?? null;
  });
  const pseudoTargets = [];
  for (const fp of rendered) {
    for (const pseudo of byFp.get(fp)?.pseudoElements ?? []) {
      if (pseudo.pseudoType === 'before' || pseudo.pseudoType === 'after') pseudoTargets.push({ fp, pseudo });
    }
  }
  const pseudos = await inBatches(pseudoTargets, async ({ fp, pseudo }) => {
    const { computedStyle } = await cdp.send('CSS.getComputedStyleForNode', { nodeId: pseudo.nodeId });
    const style = Object.fromEntries(computedStyle.filter((entry) => entry.name === 'content' || STYLE_PROPS.includes(entry.name)).map((entry) => [entry.name, entry.value]));
    if (!paintsPseudo(style)) return null;
    const model = await cdp.send('DOM.getBoxModel', { nodeId: pseudo.nodeId }).catch(() => null);
    if (!model) return null;
    const quad = model.model.border;
    const xs = [quad[0], quad[2], quad[4], quad[6]];
    const ys = [quad[1], quad[3], quad[5], quad[7]];
    const round = (value) => Math.round(value / LAYOUT_UNIT) * LAYOUT_UNIT;
    const box = [round(Math.min(...xs)), round(Math.min(...ys)), round(Math.max(...xs) - Math.min(...xs)), round(Math.max(...ys) - Math.min(...ys))];
    const match = await cdp.send('CSS.getMatchedStylesForNode', { nodeId: pseudo.nodeId }).catch(() => ({}));
    const keywords = positionedKeywords(keywordsOf(match, directionOf.get(fp)), style.position);
    return { fp, kind: pseudo.pseudoType, box, style, bind: bindingsOf(match, directionOf.get(fp)), ...(Object.keys(keywords).length > 0 ? { keywords } : {}) };
  });

  const perNode = {};
  rendered.forEach((fp, index) => {
    const read = bindings[index];
    if (!read || read.error) return;
    if (Object.keys(read.bind).length > 0) (perNode[fp] ??= {}).bind = read.bind;
    const keywords = positionedKeywords(read.keywords, positionOf.get(fp));
    if (Object.keys(keywords).length > 0) (perNode[fp] ??= {}).keywords = keywords;
  });
  [...withText].forEach((fp, index) => {
    if (typeof faces[index] === 'string') (perNode[fp] ??= {}).face = faces[index];
  });
  const pseudo = {};
  for (const entry of pseudos) if (entry && !entry.error) (pseudo[entry.fp] ??= []).push({ kind: entry.kind, box: entry.box, style: entry.style, bind: entry.bind });
  const errors = [...bindings, ...faces, ...pseudos].filter((entry) => entry && entry.error).length;
  return { perNode, pseudo, errors };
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

/** The structure every print shares: identity, boxes, text and children. */
function structureOf(node) {
  const { style, svg, none, field, kids, ...rest } = node;
  const out = { ...rest };
  if (none) out.none = true;
  if (field) out.field = { value: field.value, placeholder: field.placeholder };
  if (kids) out.kids = kids.map((kid) => (kid.text === undefined ? structureOf(kid) : kid));
  return out;
}

/** Inserts the elements the wire print renders and the design print does not, at their DOM place. */
function mergeStructure(design, wire) {
  const byId = new Map();
  const index = (node) => {
    byId.set(node.id, node);
    for (const kid of node.kids ?? []) if (kid.text === undefined) index(kid);
  };
  index(design);
  let moved = 0;
  let maxDelta = 0;
  const samples = [];
  const visitWire = (node) => {
    const known = byId.get(node.id);
    if (known) {
      const delta = Math.max(...known.box.map((value, at) => Math.abs(value - node.box[at])));
      if (!known.none && !node.none && delta > 0.5) {
        moved += 1;
        if (samples.length < 12) samples.push({ id: node.id, tag: node.tag, cls: node.cls.slice(0, 2), design: known.box, wire: node.box });
      }
      if (!known.none && !node.none) maxDelta = Math.max(maxDelta, delta);
      if (known.none && !node.none) {
        known.box = node.box;
        delete known.none;
        if (node.kids && !known.kids) {
          known.kids = structureOf(node).kids;
          for (const kid of known.kids) if (kid.text === undefined) index(kid);
        }
      }
    } else {
      const parent = byId.get(node.parent);
      if (parent) {
        const copy = structureOf(node);
        parent.kids = [...(parent.kids ?? []), copy].sort((a, b) => a.at - b.at);
        index(copy);
      }
    }
    for (const kid of node.kids ?? []) if (kid.text === undefined) visitWire(kid);
  };
  visitWire(wire);
  return { moved, maxDelta, samples };
}

/**
 * Holds every later request to the site's own API: a live page polls its
 * ledger and its record, and an answer landing between the two prints' reads
 * would move boxes the print never moved. Held requests stay pending, so the
 * page keeps what it shows.
 */
async function freezeData(page) {
  const origin = new URL(base).origin;
  await page.route(
    (url) => url.origin === origin && url.pathname.startsWith('/api/'),
    () => undefined
  );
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

async function measureOne(browser, route, viewport, stamp) {
  const { page, status } = await visit(browser, base + route, { width: viewport.width, height: viewport.height });
  try {
    if (status < 200 || status >= 400) return { route, viewport: viewport.name, status, error: 'not loaded' };
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; scroll-snap-type: none !important; scroll-behavior: auto !important; }' });
    const settled = {};
    // Per print, the most scrollers found off their start before any of its reads.
    const restless = {};
    const walks = {};
    // Both walks first and back to back, so the two prints read one state of the data.
    for (const print of CONFIG.prints) {
      if (!(await setPrint(page, print))) return { route, viewport: viewport.name, status, error: `no ${print} print` };
      settled[print] = await settle(page);
      if (print === CONFIG.prints[0]) await freezeData(page);
      restless[print] = await atRest(page);
      walks[print] = await page.evaluate(walk, { root: CONFIG.root, styleProps: STYLE_PROPS, placeholderProps: PLACEHOLDER_PROPS, layoutUnit: LAYOUT_UNIT });
    }
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const prints = {};
    for (const print of [...CONFIG.prints].reverse()) {
      await setPrint(page, print);
      restless[print] = Math.max(restless[print], await atRest(page));
      prints[print] = perPrint(walks[print], await readProtocol(cdp, walks[print]));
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
      fonts: walks.design.fonts,
      tree,
      prints,
    };
  } finally {
    await page.close();
  }
}

const stamp = { commit: git('rev-parse', 'HEAD'), dirty: git('status', '--porcelain', '--', ...INPUTS.site.pathspecs).split('\n').filter(Boolean), inputs: inputsOf(), base };
await mkdir(CONFIG.paths.raw, { recursive: true });
const browser = await chromium.launch();
const summary = [];
try {
  for (const route of routes) {
    for (const viewport of CONFIG.viewports) {
      const started = Date.now();
      const raw = await measureOne(browser, route, viewport, stamp);
      const file = path.join(CONFIG.paths.raw, `${stemOf(route)}.${viewport.name}.json`);
      if (!raw.error) await writeFile(file, JSON.stringify(raw));
      const line = raw.error
        ? `${route} ${viewport.name}: ${raw.error} (status ${raw.status})`
        : `${route} ${viewport.name}: ${raw.page.join('×')}, moved ${raw.geometry.moved} (max ${raw.geometry.maxDelta}px), settled ${JSON.stringify(raw.settled)}${Object.values(raw.restless).some((count) => count > 0) ? `, restless ${JSON.stringify(raw.restless)}` : ''}, ${Math.round((Date.now() - started) / 1000)}s`;
      summary.push(line);
      console.log(line);
    }
  }
} finally {
  await browser.close();
}
await writeFile(path.join(CONFIG.paths.raw, 'summary.txt'), `${summary.join('\n')}\n`);
