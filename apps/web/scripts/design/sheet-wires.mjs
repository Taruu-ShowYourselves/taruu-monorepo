#!/usr/bin/env node
/**
 * The home's sheet wireframes (docs/HOME_SHEETS.md), drawn from one table.
 *
 *   node scripts/design/sheet-wires.mjs [--artifact <out.html> --today <dir>]
 *
 * Reads docs/home-bento/sheet-wires/sheets.json (each sheet's composition and
 * its numbered regions, each after a PillarCap primitive) and each
 * composition's grid from the kit's own stylesheet (Bento.module.css), and
 * writes the annotated wireframe as index.html beside the table, with its
 * captures at 1440 and 390. The same table is the e2e oracle
 * (tests/e2e/home-sheets.spec.ts), so the drawing and the site answer to one
 * source.
 *
 * `--artifact` also writes the page as a fragment for review (no document
 * skeleton), with each sheet's capture as it prints today beside its
 * wireframe, from `<dir>/sheet-<n>.jpg` in the table's order.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../../..');
const outDir = resolve(repo, 'docs/home-bento/sheet-wires');
const table = JSON.parse(readFileSync(resolve(outDir, 'sheets.json'), 'utf8'));
const argOf = (flag) => {
  const at = process.argv.indexOf(flag);
  return at === -1 ? null : process.argv[at + 1];
};
const artifactOut = argOf('--artifact');
const todayDir = argOf('--today');
const todayOf = (index) => {
  const file = todayDir && resolve(todayDir, `sheet-${index}.jpg`);
  return file && existsSync(file)
    ? `data:image/jpeg;base64,${readFileSync(file).toString('base64')}`
    : null;
};
const kitCss = readFileSync(
  resolve(repo, 'apps/web/src/components/press/bento/Bento.module.css'),
  'utf8'
);

/* ---- the kit's grids --------------------------------------------------- */

/** One composition's block in the kit's stylesheet. */
const blockOf = (name) => {
  const match = kitCss.match(new RegExp(`\\n\\.${name} \\{([^}]*)\\}`));
  if (!match) throw new Error(`no .${name} block in Bento.module.css`);
  return match[1];
};

const declOf = (block, prop) => {
  const match = block.match(new RegExp(`${prop}:\\s*([^;]+);`));
  return match ? match[1].replace(/\s+/g, ' ').trim() : null;
};

/**
 * The kit's tracks in fr: the lead and side columns are each one share of
 * the triptych's lead · hero · side fractions (1 · 1.25 · 1), and the flexible
 * tracks share what is left by their own fr.
 */
const FRACTIONS = { lead: 1, hero: 1.25, side: 1 };
const SUM = FRACTIONS.lead + FRACTIONS.hero + FRACTIONS.side;

const tracksOf = (value) => {
  const expanded = value.replace(/repeat\((\d+),\s*([^)]+\))\)/g, (_, n, track) =>
    Array.from({ length: Number(n) }, () => track).join(' ')
  );
  const tokens =
    expanded.match(/var\(--bento-col-(?:lead|side)\)|minmax\(0, [\d.]+fr\)|auto/g) ?? [];
  const named = tokens.filter((token) => token.startsWith('var(')).length;
  const flexible = tokens
    .filter((token) => token.startsWith('minmax'))
    .reduce((sum, token) => sum + Number(token.match(/([\d.]+)fr/)[1]), 0);
  const share = flexible > 0 ? (SUM - named) / flexible : 0;
  return tokens
    .map((token) => {
      if (token.startsWith('var(')) return '1fr';
      if (token === 'auto') return 'auto';
      return `${(Number(token.match(/([\d.]+)fr/)[1]) * share).toFixed(3)}fr`;
    })
    .join(' ');
};

const rowsOf = (value) =>
  (value ?? 'minmax(0, 1fr)')
    .replace(/minmax\(0, ([\d.]+fr)\)/g, '$1')
    .replace(/\bauto\b/g, 'minmax(5.5rem, auto)');

const gridOf = (composition) => {
  const block = blockOf(composition);
  return {
    columns: tracksOf(declOf(block, 'grid-template-columns')),
    rows: rowsOf(declOf(block, 'grid-template-rows')),
    areas: declOf(block, 'grid-template-areas'),
  };
};

/* ---- the parts --------------------------------------------------------- */

const esc = (text) =>
  String(text).replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]
  );

const bars = (n, cls) => Array.from({ length: n }, () => `<i class="${cls}"></i>`).join('');

const PARTS = {
  kicker: () => `<i class="kicker"></i>`,
  headline: ({ lines = 2, stress }) =>
    `<div class="headline">${Array.from({ length: lines }, (_, i) =>
      i === 0 && stress
        ? `<span class="row"><i class="hl"></i><b class="chip">state</b></span>`
        : `<i class="hl"></i>`
    ).join('')}</div>`,
  lede: ({ lines = 2 }) => `<div class="lede">${bars(lines, 'ln')}</div>`,
  title: () => `<i class="title"></i>`,
  cta: ({ tone, label }) => `<span class="cta ${tone}">${esc(label)}</span>`,
  link: ({ label }) => `<span class="link">${esc(label)} &larr;</span>`,
  pills: ({ labels }) =>
    `<div class="pills">${labels.map((l) => `<span class="pill">${esc(l)}</span>`).join('')}</div>`,
  tabs: ({ labels }) =>
    `<div class="tabs" role="presentation">${labels.map((l, i) => `<span class="tab${i === 0 ? ' on' : ''}">${esc(l)}</span>`).join('')}</div>`,
  figure: ({ label }) => `<div class="figure"><b>N</b><span>${esc(label)}</span></div>`,
  figures: ({ labels }) =>
    `<div class="figures">${labels.map((l) => `<div class="figure"><b>N</b><span>${esc(l)}</span></div>`).join('')}</div>`,
  list: ({ rows = 3, expanded }) =>
    `<ol class="list">${Array.from(
      { length: rows },
      (_, i) =>
        `<li class="${i === 0 && expanded ? 'open' : ''}"><span class="pill dot">state</span><i class="ln"></i><i class="side"></i><span class="plus">&larr;</span>${
          i === 0 && expanded ? `<div class="more"><i class="title"></i>${bars(1, 'ln')}</div>` : ''
        }</li>`
    ).join('')}</ol>`,
  bars: ({ labels }) =>
    `<div class="chart">${labels.map((l, i) => `<div class="col"><i style="--h:${[55, 70, 40, 85, 62][i % 5]}%"></i><span>${esc(l)}</span></div>`).join('')}</div>`,
  orbit: ({ labels }) =>
    `<div class="orbit"><i class="ring"></i>${labels.map((l, i) => `<span class="tag t${i + 1}"><i></i>${esc(l || 'label')}</span>`).join('')}</div>`,
  pins: ({ labels }) =>
    `<div class="pins">${labels.map((l, i) => `<span class="pin p${i + 1}"><i></i><em>${esc(l)}</em></span>`).join('')}</div>`,
  plate: ({ label }) => `<span class="cap">PLATE &middot; ${esc(label)}</span>`,
  map: () => `<span class="cap">MAP &middot; open topics pinned at their towns</span>`,
  input: ({ label }) => `<span class="input">${esc(label)}</span>`,
  go: ({ label }) => `<span class="cta primary">${esc(label)}</span>`,
};

const partsOf = (parts) => parts.map((part) => PARTS[part.t](part)).join('');

/* ---- a sheet ----------------------------------------------------------- */

const markOf = (region) => (region.mark === undefined ? '' : `<b class="n">${region.mark}</b>`);

const regionOf = (region, notches) => {
  const own = notches
    .map(
      (notch) =>
        `<div class="notch" data-corner="${notch.corner}">${markOf(notch)}${partsOf(notch.parts)}</div>`
    )
    .join('');
  return `<div class="region" data-kind="${region.kind}" style="grid-area:${region.area};--order:${region.mark ?? 0}">${markOf(region)}${partsOf(region.parts)}${own}</div>`;
};

const sheetOf = (sheet, index, withToday = false) => {
  const grid = gridOf(sheet.composition);
  const tiles = sheet.regions.filter((region) => region.kind !== 'notch');
  const notches = sheet.regions.filter((region) => region.kind === 'notch');
  const legend = sheet.regions
    .map(
      (region) =>
        `<li><b class="k">${region.mark ?? '&middot;'}</b><span><code>${esc(region.area)}${region.kind === 'notch' ? ` notch ${esc(region.corner)}` : ''}</code> &middot; ${esc(region.kind)} &middot; P${region.primitive} ${esc(table.primitives[region.primitive].split(':')[0])}<br>${esc(region.content)}</span></li>`
    )
    .join('');
  return `
<section class="sheet-block${sheet.unchanged ? ' unchanged' : ''}">
  <header class="sheet-head"><span>${String(index + 1).padStart(2, '0')} &middot; ${esc(sheet.section)} &middot; <code>${esc(sheet.composition)}</code>${sheet.unchanged ? ' &middot; unchanged' : ''}</span><span>${esc(sheet.label)}</span></header>
  <div class="sheet" dir="rtl" style="grid-template-columns:${grid.columns};grid-template-rows:${grid.rows};grid-template-areas:${grid.areas}">
    ${tiles
      .map((tile) =>
        regionOf(
          tile,
          notches.filter((notch) => notch.area === tile.area)
        )
      )
      .join('')}
  </div>
  <ol class="legend">${legend}</ol>${
    withToday && todayOf(index)
      ? `\n  <figure class="today"><figcaption>As it prints today</figcaption><img src="${todayOf(index)}" alt="${esc(sheet.section)} as it prints today" loading="lazy"></figure>`
      : ''
  }
</section>`;
};

/* ---- the page ---------------------------------------------------------- */

const STYLE = `
:root { --ink:#1a1a1a; --mid:#8f8f8f; --bar:#d4d4d4; --media:#f0f0f0; --mark:#2f5bd8; --paper:#fff; }
* { box-sizing:border-box; }
body { margin:0; padding:40px 28px 60px; background:#ececec radial-gradient(#d6d6d6 1px, transparent 1px) 0 0/14px 14px; color:var(--ink); font:13px/1.4 ui-monospace, Menlo, monospace; }
.top { display:flex; justify-content:space-between; gap:16px; flex-wrap:wrap; letter-spacing:.06em; text-transform:uppercase; margin-bottom:18px; }
.top a { color:var(--mark); text-decoration:none; }
.prims { display:grid; grid-template-columns:repeat(auto-fill,minmax(250px,1fr)); gap:6px 18px; margin:0 0 30px; padding:0; list-style:none; font-size:11.5px; }
.prims b { display:inline-grid; place-items:center; width:18px; height:18px; border-radius:50%; background:var(--ink); color:#fff; font-size:10px; margin-inline-end:6px; }
.sheet-block { margin-bottom:34px; }
.sheet-block.unchanged { opacity:.55; }
.sheet-head { display:flex; justify-content:space-between; gap:12px; flex-wrap:wrap; text-transform:uppercase; letter-spacing:.05em; font-size:11.5px; margin-bottom:8px; }
.sheet { display:grid; gap:12px; padding:12px; min-height:560px; background:var(--paper); border:1.5px solid var(--ink); border-radius:24px; }
.region { position:relative; display:flex; flex-direction:column; gap:10px; padding:18px; min-width:0; min-height:0; border-radius:14px; border:1.5px solid var(--ink); background:var(--paper); overflow:visible; }
.region[data-kind=bare] { border:1.5px dashed #c9c9c9; }
.region[data-kind=media] { border:2px dashed var(--mid); background:var(--media) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'%3E%3Cpath d='M0 0L100 100M100 0L0 100' stroke='%23c8c8c8' stroke-width='.6' vector-effect='non-scaling-stroke'/%3E%3C/svg%3E") center/100% 100% no-repeat; justify-content:center; align-items:center; }
.region[data-kind=spot] { background:#d9d9d9; }
.region[data-kind=ink] { background:#2b2b2b; color:#fff; }
.region[data-kind=ink] .hl, .region[data-kind=ink] .ln, .region[data-kind=ink] .title, .region[data-kind=ink] .kicker { background:#5a5a5a; }
.n { position:absolute; inset-inline-start:-10px; inset-block-start:-10px; z-index:3; display:grid; place-items:center; width:22px; height:22px; border-radius:50%; background:var(--mark); color:#fff; font-size:11px; }
.k { display:inline-grid; place-items:center; flex:none; width:20px; height:20px; border-radius:50%; background:var(--mark); color:#fff; font-size:10.5px; }
i { display:block; border-radius:6px; background:var(--bar); }
.kicker { width:28%; height:8px; background:#a9a9a9; }
.headline { display:grid; gap:8px; }
.headline .row { display:flex; gap:8px; align-items:center; }
.hl { height:24px; width:86%; }
.headline .row .hl { width:52%; }
.chip { border:1.5px solid var(--ink); border-radius:999px; padding:2px 14px; font-weight:400; font-size:12px; background:var(--paper); color:var(--ink); }
.lede { display:grid; gap:6px; } .ln { height:8px; width:92%; } .ln:nth-child(2n) { width:70%; }
.title { height:14px; width:60%; }
.cta { align-self:flex-start; border-radius:999px; padding:8px 18px; border:1.5px solid currentColor; font-size:12px; }
.cta.primary { background:var(--ink); color:#fff; border-color:var(--ink); }
.region[data-kind=ink] .cta.primary { background:#fff; color:var(--ink); border-color:#fff; }
.link { align-self:flex-start; text-decoration:underline; font-size:12px; }
.pills { display:flex; flex-wrap:wrap; gap:6px; }
.pill { border:1.5px solid var(--ink); border-radius:999px; padding:3px 12px; font-size:11.5px; background:var(--paper); color:var(--ink); white-space:nowrap; }
.pill.dot::before { content:''; display:inline-block; width:6px; height:6px; border-radius:50%; background:var(--ink); margin-inline-end:6px; }
.tabs { display:flex; gap:4px; padding:4px; border:1.5px solid var(--ink); border-radius:999px; align-self:flex-start; }
.tab { padding:5px 14px; border-radius:999px; font-size:12px; } .tab.on { background:var(--ink); color:#fff; }
.figures { display:flex; flex-wrap:wrap; gap:16px 26px; }
.figure { display:grid; gap:2px; } .figure b { font:600 34px/1 system-ui, sans-serif; } .figure span { font-size:11px; }
.list { list-style:none; margin:0; padding:0; display:grid; gap:8px; }
.list li { display:grid; grid-template-columns:auto 1fr 22% 24px; align-items:center; gap:10px; padding-block:6px; border-top:1.5px solid #e2e2e2; }
.list li .ln { width:100%; } .list .side { height:8px; background:#e2e2e2; }
.list .plus { display:grid; place-items:center; width:22px; height:22px; border-radius:50%; background:var(--ink); color:#fff; font-size:11px; }
.list .more { grid-column:1 / -1; display:grid; gap:6px; padding:6px 0 2px; }
.chart { display:grid; grid-template-columns:repeat(5,1fr); gap:10px; align-items:end; height:100%; min-height:120px; }
.chart .col { display:grid; grid-template-rows:1fr auto; gap:4px; height:100%; justify-items:center; }
.chart .col i { width:18px; height:var(--h); align-self:end; border:1.5px solid var(--ink); border-radius:999px; background:repeating-linear-gradient(135deg,#bbb 0 2px,transparent 2px 5px); }
.chart span { font-size:10px; text-align:center; }
.orbit { position:absolute; inset:16% 10%; }
.orbit .ring { position:absolute; inset:0; border-radius:50%; background:none; border:1.5px dashed var(--mid); }
.orbit .tag { position:absolute; display:flex; align-items:center; gap:6px; font-size:11px; background:var(--paper); padding:2px 8px; border-radius:999px; border:1px solid var(--ink); }
.orbit .tag i { width:7px; height:7px; border-radius:50%; background:var(--ink); }
.orbit .t1 { inset-block-start:4%; inset-inline-start:40%; } .orbit .t2 { inset-block-start:46%; inset-inline-end:-6%; } .orbit .t3 { inset-block-end:4%; inset-inline-start:22%; }
.pins { position:absolute; inset:0; }
.pin { position:absolute; display:flex; align-items:center; gap:6px; }
.pin i { width:26px; height:26px; border-radius:50%; background:var(--ink); box-shadow:0 0 0 4px var(--paper),0 0 0 5.5px var(--ink); }
.pin em { font-style:normal; font-size:11px; background:var(--paper); border:1.5px solid var(--ink); border-radius:999px; padding:2px 10px; }
.p1 { inset-block-start:16%; inset-inline-start:14%; } .p2 { inset-block-start:52%; inset-inline-end:12%; } .p3 { inset-block-end:12%; inset-inline-start:26%; } .p4 { inset-block-end:30%; inset-inline-start:52%; }
.cap { font-size:11px; letter-spacing:.08em; border:1px solid #bcbcbc; background:var(--paper); padding:6px 10px; color:#6d6d6d; text-transform:uppercase; }
.input { flex:1; min-width:120px; border-bottom:1.5px solid var(--ink); padding:4px 2px; font-size:12px; color:#777; }
.notch { position:absolute; z-index:2; display:flex; flex-wrap:wrap; gap:8px; align-items:center; padding:10px 14px; background:var(--paper); border:1.5px solid var(--ink); border-radius:16px; max-width:70%; }
.notch[data-corner=top-center] { inset-block-start:-1.5px; inset-inline-start:50%; transform:translateX(50%); border-start-start-radius:0; border-start-end-radius:0; border-block-start-color:var(--paper); }
.notch[data-corner=top-end] { inset-block-start:-1.5px; inset-inline-end:-1.5px; border-start-end-radius:0; }
.notch[data-corner=bottom-start] { inset-block-end:-1.5px; inset-inline-start:-1.5px; border-end-start-radius:0; flex-direction:column; align-items:stretch; min-width:46%; }
.legend { list-style:none; margin:12px 0 0; padding:0; display:grid; grid-template-columns:repeat(auto-fill,minmax(320px,1fr)); gap:8px 22px; font-size:11.5px; }
.legend li { display:flex; gap:8px; align-items:flex-start; }
.legend code { background:#fff; padding:0 4px; border-radius:4px; }
.today { margin:14px 0 0; display:grid; gap:6px; max-width:720px; }
.today figcaption { text-transform:uppercase; letter-spacing:.06em; font-size:11px; }
.today img { width:100%; height:auto; border:1px solid #bdbdbd; border-radius:12px; }
@media (max-width: 760px) {
  body { padding:24px 16px 40px; }
  .sheet { grid-template-columns:1fr !important; grid-template-rows:none !important; grid-template-areas:none !important; min-height:0; }
  .region { grid-area:auto !important; order:var(--order); min-height:120px; }
  .region[data-kind=media] { min-height:300px; }
  .notch { max-width:92%; }
  .legend { grid-template-columns:1fr; }
}
`;

const bodyOf = (
  withToday
) => `<div class="top"><span>Taruu &middot; home &middot; sheet wireframes v1</span><span>auto height &middot; after PillarCap &middot; grids from Bento.module.css &middot; RTL</span></div>
<p>${esc(table.reference)}. Numbers are the regions a sheet's wire print marks; P<i style="display:inline;background:none">n</i> is the PillarCap primitive each region follows.</p>
<ol class="prims">${Object.entries(table.primitives)
  .map(([n, text]) => `<li><b>${n}</b>${esc(text)}</li>`)
  .join('')}</ol>
${table.sheets.map((sheet, index) => sheetOf(sheet, index, withToday)).join('\n')}`;

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Home sheet wireframes</title><style>${STYLE}</style></head>
<body>
${bodyOf(false)}
</body></html>
`;

writeFileSync(resolve(outDir, 'index.html'), html);
if (artifactOut) {
  writeFileSync(
    artifactOut,
    `<title>Home Sheet Wireframes</title>\n<style>${STYLE}</style>\n${bodyOf(true)}\n`
  );
}

const browser = await chromium.launch();
for (const width of [1440, 390]) {
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  await page.goto(`file://${resolve(outDir, 'index.html')}`);
  await page.screenshot({ path: resolve(outDir, `home-sheets-${width}.png`), fullPage: true });
  await page.close();
}
await browser.close();
console.log(`wrote ${outDir}/index.html and its captures at 1440 and 390`);
