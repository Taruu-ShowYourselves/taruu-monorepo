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
 *
 * A composition whose block sets a floor (`min-block-size`) is drawn at
 * that floor as the kit sets it, on the capture's screen, from the kit's
 * tokens and the stage's and the block's own custom properties, with the
 * first screen's fold. A `stage` region is the kit's stage tile: its
 * notches sit in its flow on the sheet's own columns (subgrid), and a notch
 * with a `fill` takes the column of that track. A row with `cutsInFlow`
 * takes its other tiles' notches into their flow at every width, as the
 * kit's block does. A `proposed` row is a sheet drawn for review before the
 * kit has its composition: it carries its block in the kit's own syntax
 * (`grid`: columns, rows, areas and any floor), which moves into
 * Bento.module.css when it is built, and is captured on its own. A row with
 * `sheet: false` names a piece that prints no bento sheet (the vote desk,
 * the four claims) so every piece has its row; it has nothing to draw.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../../..');
const outDir = resolve(repo, 'docs/home-bento/sheet-wires');
const table = JSON.parse(readFileSync(resolve(outDir, 'sheets.json'), 'utf8'));
/** The rows that draw a sheet, in the table's order. */
const sheets = table.sheets.filter((row) => row.sheet !== false);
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
const tokensCss = readFileSync(resolve(repo, 'apps/web/src/styles/tokens.css'), 'utf8');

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

/** A composition's declarations: the kit's, or a proposed row's own until the kit has them. */
const declsOf = (sheet) => {
  if (sheet.proposed) return { floor: null, ...sheet.grid };
  const block = blockOf(sheet.composition);
  return {
    columns: declOf(block, 'grid-template-columns'),
    rows: declOf(block, 'grid-template-rows'),
    areas: declOf(block, 'grid-template-areas'),
    floor: declOf(block, 'min-block-size'),
    block,
  };
};

const gridOf = (sheet) => {
  const decls = declsOf(sheet);
  return { columns: tracksOf(decls.columns), rows: rowsOf(decls.rows), areas: decls.areas };
};

/** Each column of a composition by the track it takes: lead, hero or side. */
const trackNamesOf = (sheet) =>
  (
    declsOf(sheet).columns.match(/var\(--bento-col-(?:lead|side)\)|minmax\(0, [\d.]+fr\)|auto/g) ??
    []
  ).map((token) => token.match(/--bento-col-(lead|side)/)?.[1] ?? 'hero');

/**
 * The columns a notch takes when it fills one of the tracks its host spans
 * (`fill`), as lines of the host's subgrid, so the pocket ends on the
 * track's own line, gap and edges included.
 */
const fillOf = (sheet, notch) => {
  if (!notch.fill) return null;
  const rows = declsOf(sheet)
    .areas.match(/'[^']+'/g)
    .map((row) => row.slice(1, -1).split(/\s+/));
  const spanned = [
    ...new Set(rows.flatMap((row) => row.flatMap((area, i) => (area === notch.area ? [i] : [])))),
  ].sort((a, b) => a - b);
  const names = trackNamesOf(sheet);
  const own = spanned.flatMap((column, line) => (names[column] === notch.fill ? [line] : []));
  if (own.length === 0) throw new Error(`${notch.area} does not span the ${notch.fill} track`);
  return `${own[0] + 1} / ${own[own.length - 1] + 2}`;
};

/** The captures: one screen's height at each width, the first width the desktop. */
const VIEW = { widths: [1440, 390], height: 900 };

/* ---- the kit's rules the drawing keeps --------------------------------- */

/** The width under which the kit's sheets release their areas. */
const NARROW = kitCss.match(/---- narrow screens[^\n]*\*\/\s*@media \(max-width: ([^)]+)\)/)?.[1];
if (!NARROW) throw new Error('no narrow-screens block in Bento.module.css');

/** Each custom property a stylesheet declares, at its first declaration. */
const declared = (css) =>
  [...css.matchAll(/(--[\w-]+):\s*([^;]+);/g)].reduce(
    (props, [, name, value]) =>
      props.has(name) ? props : props.set(name, value.replace(/\s+/g, ' ').trim()),
    new Map()
  );
const kitProps = new Map([...declared(tokensCss), ...declared(blockOf('stage'))]);

/** The custom properties a value reads, and theirs in turn, from `props`. */
const readsOf = (value, props = kitProps, seen = new Set()) => {
  for (const [, name] of value.matchAll(/var\((--[\w-]+)/g)) {
    if (seen.has(name) || !props.has(name)) continue;
    seen.add(name);
    readsOf(props.get(name), props, seen);
  }
  return seen;
};

/** Each of `names` declared with its value in `props`. */
const declarationsOf = (names, props = kitProps) =>
  [...names].map((name) => `${name}:${props.get(name)};`).join(' ');

/**
 * The opening's floor in the kit's own expression (the screen less the
 * chrome above it, clamped), with every property it reads, so a sheet with
 * a `span` is drawn at the height the kit gives it on the capture's screen.
 */
const OPENING = (() => {
  const floor = kitCss
    .match(/\n\.sheet\[data-height='opening'\] \{[^}]*min-block-size:\s*([^;]+);/)?.[1]
    .replace(/\s+/g, ' ')
    .trim();
  if (!floor) throw new Error("no .sheet[data-height='opening'] floor in Bento.module.css");
  return { floor, props: declarationsOf(readsOf(floor)) };
})();

/**
 * A sheet's floor as its composition's block sets it, as the declarations
 * the sheet carries: every property the floor reads (the kit's tokens, the
 * stage's and the block's own) and the floor itself, as `--floor`. Null
 * where the block sets none.
 */
const floorOf = (sheet) => {
  const { floor, block } = declsOf(sheet);
  if (!floor) return null;
  const props = new Map([...kitProps, ...(block ? declared(block) : [])]);
  return `${declarationsOf(readsOf(floor, props), props)} --floor:${floor};`;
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
  /* A headline in one ink: a stressed run prints as the words around it (docs/HOME_SPOTLIGHT.md §4). */
  headline: ({ lines = 2 }) => `<div class="headline">${bars(lines, 'hl')}</div>`,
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
  /* The booth's vote boxes: place, question, one stacked split in one ink, its facts. */
  ballots: ({ rows = 3 }) =>
    `<ol class="ballots">${Array.from(
      { length: rows },
      (_, i) =>
        `<li><i class="kicker"></i><i class="title"></i><span class="split" style="--first:${[53, 46, 40][i % 3]}%;--second:${[41, 48, 53][i % 3]}%"><i></i><i></i><i></i></span><i class="ln"></i></li>`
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
  rail: ({ size = 'mid', cards = 4 }) =>
    `<div class="rail" data-size="${size}"><div class="track">${Array.from(
      { length: cards },
      () =>
        `<div class="card"><span class="pill dot">state</span><i class="title"></i>${bars(size === 'drag' ? 2 : 1, 'ln')}${
          size === 'drag' ? '<div class="meters"><i></i><i></i><i></i></div>' : ''
        }<span class="plus">&larr;</span></div>`
    ).join(
      ''
    )}</div><span class="drag">&harr; ${size === 'drag' ? 'drag' : 'mid-drag'}</span></div>`,
  live: () =>
    `<span class="live"><i></i>LIVE &middot; 12:42</span><span class="pace">the ledger, read every 30 s</span>`,
  round: ({ label }) => `<span class="round" title="${esc(label)}">&larr;</span>`,
  /* The spotlight's controls: previous, the position as a figure, next. */
  steps: () =>
    `<span class="steps"><span class="round">&rarr;</span><b>3 / 9</b><span class="round">&larr;</span></span>`,
  /* The spotlight: one card with all its data at the centre, `reach` cards stepping back to each side. */
  spotlight: ({ reach = 2 }) =>
    `<div class="spot">${Array.from({ length: 2 * reach + 1 }, (_, i) => {
      const distance = i - reach;
      return distance === 0
        ? `<div class="spot-card lead" style="--d:0"><i class="kicker"></i><i class="title"></i><div class="figure"><b>N</b><span>answers</span></div><span class="split" style="--first:53%;--second:31%"><i></i><i></i><i></i></span><span class="cta primary">vote</span><div class="tabs" role="presentation"><span class="tab on">cut</span><span class="tab">cut</span></div></div>`
        : `<div class="spot-card" style="--d:${distance}"><i class="kicker"></i><i class="title"></i><i class="ln"></i></div>`;
    }).join('')}</div>`,
};

const partsOf = (parts) => parts.map((part) => PARTS[part.t](part)).join('');

/* ---- a sheet ----------------------------------------------------------- */

const markOf = (region) => (region.mark === undefined ? '' : `<b class="n">${region.mark}</b>`);

const regionOf = (sheet, region, notches) => {
  const own = notches
    .map((notch) => {
      const fill = fillOf(sheet, notch);
      if (fill !== null && !region.stage) {
        throw new Error(`${notch.area}: a notch fills a track only in a stage tile's subgrid`);
      }
      const columns = fill === null ? '' : ` data-fill style="--fill:${fill}"`;
      return `<div class="notch" data-corner="${notch.corner}"${columns}>${markOf(notch)}${partsOf(notch.parts)}</div>`;
    })
    .join('');
  /* A stage whose stage is a plate keeps the media floor when stacked, as the kit's does. */
  const plate = region.stage && region.parts.some((part) => part.t === 'plate');
  return `<div class="region" data-kind="${region.kind}"${region.stage ? ' data-stage' : ''}${plate ? ' data-plate' : ''} style="grid-area:${region.area};--order:${region.mark ?? 0}">${markOf(region)}${partsOf(region.parts)}${own}</div>`;
};

const sheetOf = (sheet, index, withToday = false) => {
  const grid = gridOf(sheet);
  const floor = floorOf(sheet);
  const tiles = sheet.regions.filter((region) => region.kind !== 'notch');
  const notches = sheet.regions.filter((region) => region.kind === 'notch');
  const legend = sheet.regions
    .map(
      (region) =>
        `<li><b class="k">${region.mark ?? '&middot;'}</b><span><code>${esc(region.area)}${region.kind === 'notch' ? ` notch ${esc(region.corner)}` : ''}</code> &middot; ${esc(region.kind)} &middot; P${region.primitive} ${esc(table.primitives[region.primitive].split(':')[0])}<br>${esc(region.content)}</span></li>`
    )
    .join('');
  return `
<section class="sheet-block${sheet.unchanged ? ' unchanged' : ''}${sheet.proposed ? ' proposed' : ''}${sheet.cutsInFlow ? ' cuts-in-flow' : ''}" data-section="${esc(sheet.section)}">
  <header class="sheet-head"><span>${String(index + 1).padStart(2, '0')} &middot; ${esc(sheet.section)} &middot; <code>${esc(sheet.composition)}</code>${sheet.unchanged ? ' &middot; unchanged' : ''}${sheet.proposed ? ' &middot; <b class="badge">proposed, for review</b>' : ''}</span><span>${esc(sheet.label)}</span></header>
  <div class="sheet" dir="rtl"${floor ? ' data-floor' : ''} style="${floor ?? ''}grid-template-columns:${grid.columns};grid-template-rows:${grid.rows};grid-template-areas:${grid.areas}">
    ${tiles
      .map((tile) =>
        regionOf(
          sheet,
          tile,
          notches.filter((notch) => notch.area === tile.area)
        )
      )
      .join('')}${floor ? '\n    <i class="fold"><em>1 screen</em></i>' : ''}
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
:root { --ink:#1a1a1a; --mid:#8f8f8f; --bar:#d4d4d4; --media:#f0f0f0; --mark:#2f5bd8; --paper:#fff; --media-min:${kitProps.get('--bento-media-min')}; }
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
.region { --edge-w:1.5px; --edge-s:solid; --edge-c:var(--ink); --fillet:14px; --pad:18px; position:relative; display:flex; flex-direction:column; gap:10px; padding:var(--pad); min-width:0; min-height:0; border-radius:var(--fillet); border:var(--edge-w) var(--edge-s) var(--edge-c); background:var(--paper); overflow:visible; }
.region[data-kind=bare] { --edge-s:dashed; --edge-c:#c9c9c9; }
.region[data-kind=media] { --edge-w:2px; --edge-s:dashed; --edge-c:var(--mid); background:var(--media) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'%3E%3Cpath d='M0 0L100 100M100 0L0 100' stroke='%23c8c8c8' stroke-width='.6' vector-effect='non-scaling-stroke'/%3E%3C/svg%3E") center/100% 100% no-repeat; justify-content:center; align-items:center; }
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
.ballots { list-style:none; margin:0; padding:0; display:grid; gap:10px; }
.ballots li { display:grid; gap:6px; padding-top:8px; border-top:1.5px solid #bdbdbd; }
.ballots li:first-child { padding-top:0; border-top:0; }
.ballots .ln { width:40%; }
.split { display:flex; height:12px; border:1.5px solid var(--ink); border-radius:999px; overflow:hidden; }
.split i { flex:none; border-radius:0; }
.split i:nth-child(1) { width:var(--first); background:var(--ink); }
.split i:nth-child(2) { width:var(--second); background:radial-gradient(circle,var(--ink) 0 40%,transparent 44%) 0 0/5px 5px; }
.split i:nth-child(3) { flex:1; background:repeating-linear-gradient(135deg,var(--ink) 0 1.5px,transparent 1.5px 5px); }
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
/* A notch is the sheet's paper cut into a tile, after the kit's .cut: the
   tile's edge runs along its inner sides, its inner corner is the tile's
   fillet, and a fillet square at each end turns the tile's edge into it.
   The gradients are the kit's, written left to right and mirrored in RTL. */
.notch { position:absolute; z-index:2; display:flex; flex-wrap:wrap; gap:8px; align-items:center; padding:10px 14px; background:var(--paper); border:var(--edge-w) var(--edge-s) var(--edge-c); border-radius:0; max-width:70%; }
.notch::before, .notch::after { content:''; position:absolute; width:var(--fillet); height:var(--fillet); --ring:transparent calc(var(--fillet) - var(--edge-w)), var(--edge-c) calc(var(--fillet) - var(--edge-w)), var(--edge-c) var(--fillet), var(--paper) var(--fillet); }
.sheet[dir=rtl] .notch:not([data-corner=top-center])::before, .sheet[dir=rtl] .notch:not([data-corner=top-center])::after { transform:scaleX(-1); }
.notch[data-corner=top-center] { inset-block-start:calc(-1 * var(--edge-w)); inset-inline-start:50%; transform:translateX(50%); border-block-start:0; border-end-start-radius:var(--fillet); border-end-end-radius:var(--fillet); }
.notch[data-corner=top-center]::before { top:0; left:calc(-1 * var(--fillet) - var(--edge-w)); background:radial-gradient(circle at 0 100%, var(--ring)); }
.notch[data-corner=top-center]::after { top:0; right:calc(-1 * var(--fillet) - var(--edge-w)); background:radial-gradient(circle at 100% 100%, var(--ring)); }
.notch[data-corner=top-end] { inset-block-start:calc(-1 * var(--edge-w)); inset-inline-end:calc(-1 * var(--edge-w)); border-block-start:0; border-inline-end:0; border-end-start-radius:var(--fillet); }
.notch[data-corner=top-end]::before { inset-block-start:0; inset-inline-end:calc(100% + var(--edge-w)); }
.notch[data-corner=top-end]::after { inset-block-start:calc(100% + var(--edge-w)); inset-inline-end:0; }
.notch[data-corner=top-end]::before, .notch[data-corner=top-end]::after { background:radial-gradient(circle at 0 100%, var(--ring)); }
.notch[data-corner=top-start] { inset-block-start:calc(-1 * var(--edge-w)); inset-inline-start:calc(-1 * var(--edge-w)); border-block-start:0; border-inline-start:0; border-end-end-radius:var(--fillet); }
.notch[data-corner=top-start]::before { inset-block-start:0; inset-inline-start:calc(100% + var(--edge-w)); }
.notch[data-corner=top-start]::after { inset-block-start:calc(100% + var(--edge-w)); inset-inline-start:0; }
.notch[data-corner=top-start]::before, .notch[data-corner=top-start]::after { background:radial-gradient(circle at 100% 100%, var(--ring)); }
.notch[data-corner=bottom-start] { inset-block-end:calc(-1 * var(--edge-w)); inset-inline-start:calc(-1 * var(--edge-w)); border-block-end:0; border-inline-start:0; border-start-end-radius:var(--fillet); flex-direction:column; align-items:stretch; min-width:46%; }
.notch[data-corner=bottom-start]::before { inset-block-end:calc(100% + var(--edge-w)); inset-inline-start:0; }
.notch[data-corner=bottom-start]::after { inset-block-end:0; inset-inline-start:calc(100% + var(--edge-w)); }
.notch[data-corner=bottom-start]::before, .notch[data-corner=bottom-start]::after { background:radial-gradient(circle at 100% 0, var(--ring)); }
.notch[data-corner=bottom-end] { inset-block-end:calc(-1 * var(--edge-w)); inset-inline-end:calc(-1 * var(--edge-w)); border-block-end:0; border-inline-end:0; border-start-start-radius:var(--fillet); flex-direction:column; align-items:stretch; }
.notch[data-corner=bottom-end]::before { inset-block-end:0; inset-inline-end:calc(100% + var(--edge-w)); }
.notch[data-corner=bottom-end]::after { inset-block-end:calc(100% + var(--edge-w)); inset-inline-end:0; }
.notch[data-corner=bottom-end]::before, .notch[data-corner=bottom-end]::after { background:radial-gradient(circle at 0 0, var(--ring)); }
/* A stage tile, after the kit's .stageTile: its cuts sit in its flow, a row
   above its content and a row below, each at its corner with its fillets,
   so no cut covers the tile's content and a cut that wraps grows its tile.
   Its columns are the sheet's own (subgrid): a pocket that fills a track
   (its fill) takes that track's column and ends on its line. */
.region[data-stage] { display:grid; grid-template-columns:subgrid; grid-template-rows:auto minmax(0,1fr) auto; row-gap:0; column-gap:normal; padding:0; justify-content:normal; align-items:normal; }
.region[data-stage] > :not(.notch):not(.n) { grid-row:2; grid-column:1 / -1; place-self:center; }
.region[data-stage] > .notch { position:relative; inset:auto; transform:none; grid-column:1 / -1; max-width:none; }
.region[data-stage] > .notch[data-corner^=top] { grid-row:1; align-self:start; margin-block-start:calc(-1 * var(--edge-w)); }
.region[data-stage] > .notch[data-corner^=bottom] { grid-row:3; align-self:end; margin-block-end:calc(-1 * var(--edge-w)); }
.region[data-stage] > .notch[data-corner$=-start] { justify-self:start; margin-inline-start:calc(-1 * var(--edge-w)); }
.region[data-stage] > .notch[data-corner$=-end] { justify-self:end; margin-inline-end:calc(-1 * var(--edge-w)); }
.region[data-stage] > .notch[data-fill] { grid-column:var(--fill); justify-self:stretch; min-width:0; }
/* A spotlight standing on a stage's plate, after the kit's: it spans the
   stage, centred between the cuts, and the plate's caption keeps the
   stage's start. */
.sheet .region[data-stage] > .spot { place-self:center stretch; padding:18px; }
.sheet .region[data-stage] > .cap:has(~ .spot) { place-self:start; margin:12px; }
/* A top-start notch shares its corner with its tile's number: its own goes to its inner corner. */
.notch[data-corner=top-start] > .n { inset-block-start:auto; inset-block-end:-10px; inset-inline-start:auto; inset-inline-end:-10px; }
/* A tile's content starts below a cut in its head (the cut's row: its padding and one control). */
.region:not([data-kind=media]):has(> .notch[data-corner=top-center]) { padding-block-start:calc(var(--pad) + 20px + 32px); }
.rail { position:relative; overflow:hidden; min-width:0; width:100%; padding-block-end:24px; }
.track { display:flex; gap:10px; width:max-content; }
.card { position:relative; flex:none; display:flex; flex-direction:column; gap:7px; padding:12px; border:1.5px solid var(--ink); border-radius:14px; background:var(--paper); }
.rail[data-size=mid] .card { width:168px; min-height:98px; }
.rail[data-size=drag] .card { width:252px; min-height:156px; }
.card .plus { position:absolute; inset-block-end:10px; inset-inline-end:10px; display:grid; place-items:center; width:22px; height:22px; border-radius:50%; background:var(--ink); color:#fff; font-size:11px; }
.meters { display:flex; gap:6px; } .meters i { width:38px; height:10px; border-radius:999px; background:repeating-linear-gradient(90deg,var(--ink) 0 3px,transparent 3px 6px); }
.drag { position:absolute; inset-block-end:0; inset-inline-start:50%; transform:translateX(50%); font-size:10.5px; letter-spacing:.06em; text-transform:uppercase; background:var(--paper); border:1px dashed var(--mid); border-radius:999px; padding:1px 10px; white-space:nowrap; }
.live { display:inline-flex; align-items:center; gap:6px; font-size:11.5px; font-weight:600; } .live i { width:8px; height:8px; border-radius:50%; background:var(--ink); box-shadow:0 0 0 3px #bbb; }
.pace { font-size:11px; color:#666; }
.round { display:grid; place-items:center; width:40px; height:40px; border-radius:50%; background:var(--ink); color:#fff; font-size:15px; }
.region[data-kind=spot] .round { background:var(--ink); }
.steps { display:inline-flex; align-items:center; gap:10px; font-size:12px; }
.spot { position:relative; display:grid; grid-template-areas:'card'; justify-items:center; align-items:start; container-type:inline-size; min-height:260px; overflow-x:clip; }
.spot-card { --depth:max(var(--d), -1 * var(--d)); grid-area:card; width:56cqi; display:flex; flex-direction:column; gap:8px; padding:14px; border:1.5px solid var(--ink); border-radius:14px; background:var(--paper); transform-origin:50% 0; transform:translateX(calc(var(--d) * (56cqi * pow(0.833, 2) - 100cqi) / 4)) translateY(calc(var(--depth) * 18px)) scale(pow(0.833, var(--depth))); z-index:calc(3 - var(--depth)); color:#777; }
.spot-card.lead { color:var(--ink); box-shadow:0 0 0 3px var(--paper); }
@container (max-width: 520px) { .spot-card { width:82cqi; } .spot-card:not(.lead) { transform:translateX(calc(var(--d) * -86cqi)); } }
.badge { font-weight:600; color:var(--mark); }
.sheet-block.proposed .sheet { border-color:var(--mark); box-shadow:0 0 0 4px rgba(47,91,216,.12); }
.sheet[data-floor] { ${OPENING.props} position:relative; min-height:var(--floor); }
/* A sheet whose cuts join its tiles' flow at every width, as the kit's block
   takes them: at their own corners, with their fillets, so no cut covers
   what it sits beside. */
.cuts-in-flow .region:not([data-stage]) > .notch { position:relative; inset:auto; transform:none; max-width:calc(100% + 2 * var(--pad) - var(--fillet)); }
.cuts-in-flow .region:not([data-stage]) > .notch[data-corner^=top] { order:-1; margin-block-start:calc(-1 * (var(--pad) + var(--edge-w))); }
.cuts-in-flow .region:not([data-stage]) > .notch[data-corner^=bottom] { order:1; margin-block:auto calc(-1 * (var(--pad) + var(--edge-w))); }
.cuts-in-flow .region:not([data-stage]) > .notch[data-corner$=-start] { align-self:flex-start; margin-inline-start:calc(-1 * (var(--pad) + var(--edge-w))); }
.cuts-in-flow .region:not([data-stage]) > .notch[data-corner$=-end] { align-self:flex-end; margin-inline-end:calc(-1 * (var(--pad) + var(--edge-w))); }
.cuts-in-flow .region:not([data-stage]) > .notch[data-corner=top-center] { align-self:center; }
.cuts-in-flow .region:not([data-kind=media]):has(> .notch[data-corner=top-center]) { padding-block-start:var(--pad); }
.fold { position:absolute; inset-inline:0; inset-block-start:${OPENING.floor}; height:0; border-block-start:1.5px dashed var(--mark); background:none; border-radius:0; pointer-events:none; z-index:4; }
.fold em { position:absolute; inset-inline-end:8px; inset-block-start:-20px; font-style:normal; font-size:10.5px; letter-spacing:.06em; text-transform:uppercase; color:var(--mark); background:var(--paper); padding:0 6px; }
.legend { list-style:none; margin:12px 0 0; padding:0; display:grid; grid-template-columns:repeat(auto-fill,minmax(320px,1fr)); gap:8px 22px; font-size:11.5px; }
.legend li { display:flex; gap:8px; align-items:flex-start; }
.legend code { background:#fff; padding:0 4px; border-radius:4px; }
.today { margin:14px 0 0; display:grid; gap:6px; max-width:720px; }
.today figcaption { text-transform:uppercase; letter-spacing:.06em; font-size:11px; }
.today img { width:100%; height:auto; border:1px solid #bdbdbd; border-radius:12px; }
@media (max-width: ${NARROW}) {
  body { padding:24px 16px 40px; }
  .sheet { grid-template-columns:1fr !important; grid-template-rows:none !important; grid-template-areas:none !important; min-height:0; }
  .region { grid-area:auto !important; order:var(--order); min-height:120px; }
  .region[data-kind=media] { min-height:300px; }
  .notch { max-width:92%; }
  .legend { grid-template-columns:1fr; }
  .sheet[data-floor] { min-height:0; }
  .fold { display:none; }
  /* One column: a pocket that fills a track takes its tile's width, less
     the room its fillet turns in. */
  .region[data-stage][data-plate] { grid-template-rows:auto minmax(var(--media-min), 1fr) auto; }
  .region[data-stage] > .notch[data-fill] { grid-column:1 / -1; inline-size:calc(100% - var(--fillet) - var(--edge-w)); }
  .region[data-stage] > .notch[data-fill][data-corner$=-start] { justify-self:start; }
  .region[data-stage] > .notch[data-fill][data-corner$=-end] { justify-self:end; }
}
`;

const bodyOf = (
  withToday
) => `<div class="top"><span>Taruu &middot; home &middot; sheet wireframes v1</span><span>auto height &middot; after PillarCap &middot; grids from Bento.module.css &middot; RTL</span></div>
<p>${esc(table.reference)}. Numbers are the regions a sheet's wire print marks; P<i style="display:inline;background:none">n</i> is the PillarCap primitive each region follows.</p>
<ol class="prims">${Object.entries(table.primitives)
  .map(([n, text]) => `<li><b>${n}</b>${esc(text)}</li>`)
  .join('')}</ol>
${sheets.map((sheet, index) => sheetOf(sheet, index, withToday)).join('\n')}`;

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
for (const width of VIEW.widths) {
  const page = await browser.newPage({ viewport: { width, height: VIEW.height } });
  await page.goto(`file://${resolve(outDir, 'index.html')}`);
  await page.screenshot({ path: resolve(outDir, `home-sheets-${width}.png`), fullPage: true });
  // A proposed sheet is also captured on its own, for its review.
  for (const sheet of sheets.filter((row) => row.proposed)) {
    await page
      .locator(`section.sheet-block[data-section="${sheet.section}"]`)
      .screenshot({ path: resolve(outDir, `proposed-${sheet.section}-${width}.png`) });
  }
  await page.close();
}
await browser.close();
console.log(`wrote ${outDir}/index.html and its captures at 1440 and 390`);
