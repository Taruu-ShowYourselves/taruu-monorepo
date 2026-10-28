/**
 * The kit table (docs/FIGMA_PRINT.md §7): which measured elements are kit
 * components and how an occurrence names its variant.
 *
 * Each row names the kit export that renders the component, the CSS-module
 * class of its root element, and the axes its variants differ on. The table
 * is data; `checkKit` proves every export, file and class it names against
 * the kit's source, so a renamed class or export fails the plan instead of
 * printing a component that no longer exists.
 */
import fs from 'node:fs';
import path from 'node:path';

/** Where a variant axis reads its value on an occurrence. */
export type AxisSource =
  /** A `data-*` attribute of the root. */
  | { readonly data: string }
  /** An `aria-*` attribute of the root. */
  | { readonly aria: string }
  /** The first of these parts found on the root's own classes. */
  | { readonly classes: Readonly<Record<string, string>> }
  /** The first of these parts found under the root. */
  | { readonly has: Readonly<Record<string, string>> }
  /** The drawing's shape and paint pattern (an SVG root), named by frequency. */
  | { readonly glyph: true };

export interface KitAxis {
  readonly name: string;
  readonly from: AxisSource;
  /** The value when the source is absent. */
  readonly fallback: string;
}

export interface KitEntry {
  /** The component's name in Figma, as the kit names it. */
  readonly name: string;
  readonly group: 'glyph' | 'control' | 'molecule' | 'tile' | 'chrome';
  readonly description: string;
  /** The source that renders it: an export, a local function, or an exported class constant. */
  readonly source: { readonly file: string; readonly symbol: string; readonly kind: 'export' | 'local' | 'class' };
  /** The CSS-module part of the root element (`Bento.pill`). */
  readonly root: string;
  readonly axes: readonly KitAxis[];
  /** A container: the root's children are each occurrence's own content, carried in a slot. */
  readonly container?: true;
}

const BENTO = 'src/components/press/bento';
const PARTS = `${BENTO}/parts.tsx`;
const TYPE = `${BENTO}/type.tsx`;
const glyph: KitAxis = { name: 'glyph', from: { glyph: true }, fallback: '1' };

/** Atoms first: a component's main may hold instances of the rows above it. */
export const KIT: readonly KitEntry[] = [
  { name: 'Arrow', group: 'glyph', description: 'The direction-aware "go" arrow: it points along the reading direction.', source: { file: PARTS, symbol: 'Arrow', kind: 'export' }, root: 'Bento.arrow', axes: [glyph] },
  { name: 'DotMeter', group: 'glyph', description: 'A row of dots lit to a share: how far a count has come.', source: { file: PARTS, symbol: 'DotMeter', kind: 'export' }, root: 'Bento.dotMeter', axes: [glyph] },
  { name: 'Mark', group: 'glyph', description: 'A region number. It shows only in the wire print.', source: { file: PARTS, symbol: 'Mark', kind: 'export' }, root: 'Bento.mark', axes: [] },
  { name: 'PulseDot', group: 'glyph', description: 'The live dot: something is open right now.', source: { file: PARTS, symbol: 'pulseDotClass', kind: 'class' }, root: 'Bento.pulseDot', axes: [] },
  {
    name: 'Tag',
    group: 'control',
    description: 'A short label on a tile, with an optional live dot.',
    source: { file: TYPE, symbol: 'Tag', kind: 'export' },
    root: 'Bento.tag',
    axes: [{ name: 'dot', from: { has: { 'Bento.tagDot': 'yes' } }, fallback: 'no' }],
  },
  {
    name: 'Pill',
    group: 'control',
    description: 'A rounded choice or filter: a label, a label with a count, or an arrow key.',
    source: { file: TYPE, symbol: 'pillClass', kind: 'class' },
    root: 'Bento.pill',
    axes: [
      { name: 'content', from: { has: { 'Bento.pillCount': 'count', 'Bento.arrow': 'arrow' } }, fallback: 'label' },
      { name: 'pressed', from: { aria: 'pressed' }, fallback: 'none' },
    ],
  },
  { name: 'NavPill', group: 'control', description: 'A page link in the bar.', source: { file: `${BENTO}/BentoBar.tsx`, symbol: 'BentoBar', kind: 'export' }, root: 'Bento.navPill', axes: [] },
  {
    name: 'Cta',
    group: 'control',
    description: 'A call to action that names its action.',
    source: { file: TYPE, symbol: 'Cta', kind: 'export' },
    root: 'Bento.cta',
    axes: [
      { name: 'tone', from: { data: 'tone' }, fallback: 'primary' },
      { name: 'onward', from: { has: { 'Bento.arrow': 'yes' } }, fallback: 'no' },
    ],
  },
  {
    name: 'RoundButton',
    group: 'control',
    description: 'A round action: open, the print switch, the live switch, or the other edition.',
    source: { file: TYPE, symbol: 'roundButtonClass', kind: 'class' },
    root: 'Bento.roundButton',
    axes: [
      { name: 'glyph', from: { has: { 'Bento.liveGlyph': 'live', 'Bento.toggleGlyph': 'print', 'Bento.arrow': 'open' } }, fallback: 'label' },
      { name: 'pressed', from: { aria: 'pressed' }, fallback: 'none' },
    ],
  },
  {
    name: 'TallyBar',
    group: 'molecule',
    description: 'A vote tally: one segment per answer, sized by its share, with its key.',
    source: { file: `${BENTO}/TallyBar.tsx`, symbol: 'TallyBar', kind: 'export' },
    root: 'Bento.tally',
    axes: [
      { name: 'size', from: { data: 'size' }, fallback: 'box' },
      { name: 'empty', from: { data: 'empty' }, fallback: 'false' },
    ],
  },
  {
    name: 'ScoreColumn',
    group: 'molecule',
    description: 'One signed score as a column above or below its zero line.',
    source: { file: PARTS, symbol: 'ScoreColumns', kind: 'export' },
    root: 'Bento.scoreColumn',
    axes: [{ name: 'band', from: { data: 'band' }, fallback: 'none' }],
  },
  {
    name: 'ReadoutRow',
    group: 'molecule',
    description: 'One labelled figure of a readout, with a live dot while it counts.',
    source: { file: PARTS, symbol: 'Readout', kind: 'export' },
    root: 'Bento.readoutRow',
    axes: [{ name: 'live', from: { has: { 'Bento.pulseDot': 'true' } }, fallback: 'false' }],
  },
  {
    name: 'PlanRow',
    group: 'molecule',
    description: 'One step of a plan list, open or closed.',
    source: { file: `${BENTO}/PlanList.tsx`, symbol: 'PlanList', kind: 'export' },
    root: 'Bento.plan',
    axes: [
      { name: 'open', from: { data: 'open' }, fallback: 'false' },
      { name: 'link', from: { has: { 'Bento.planGo': 'true' } }, fallback: 'false' },
      { name: 'side', from: { has: { 'Bento.planSide': 'true' } }, fallback: 'false' },
    ],
  },
  {
    name: 'RecordCard',
    group: 'molecule',
    description: 'One vote or discussed topic on the record: its state, place, title and counts.',
    source: { file: `${BENTO}/RecordCard.tsx`, symbol: 'RecordCard', kind: 'export' },
    root: 'Bento.record',
    axes: [{ name: 'state', from: { data: 'state' }, fallback: 'decided' }],
  },
  { name: 'TownTallyCard', group: 'molecule', description: "A town's record in three counts: heard, closed, open.", source: { file: `${BENTO}/TownTallyCard.tsx`, symbol: 'TownTallyCard', kind: 'export' }, root: 'Bento.townTally', axes: [] },
  { name: 'VoteBox', group: 'molecule', description: 'One open vote in the booth: its place, title, tally and link.', source: { file: `${BENTO}/VoteBooth.tsx`, symbol: 'VoteBox', kind: 'local' }, root: 'Bento.voteBox', axes: [] },
  { name: 'TickerLine', group: 'chrome', description: 'One line of the ledger ticker.', source: { file: `${BENTO}/LedgerTicker.tsx`, symbol: 'LedgerTicker', kind: 'export' }, root: 'Bento.tickerLine', axes: [] },
  { name: 'OrbitItem', group: 'molecule', description: 'One figure on the orbit around the globe.', source: { file: PARTS, symbol: 'Orbit', kind: 'export' }, root: 'Bento.orbitItem', axes: [{ name: 'at', from: { data: 'at' }, fallback: '0' }] },
  {
    name: 'Notch',
    group: 'tile',
    description: "A pocket cut into a tile's corner, holding a tag, a title or an action.",
    source: { file: `${BENTO}/Tile.tsx`, symbol: 'Notch', kind: 'export' },
    root: 'Bento.cut',
    axes: [
      { name: 'corner', from: { data: 'corner' }, fallback: 'bottom-start' },
      { name: 'fill', from: { data: 'fill' }, fallback: 'false' },
    ],
    container: true,
  },
  {
    name: 'Tile',
    group: 'tile',
    description: 'One region of a composition: a surface at a grid area.',
    source: { file: `${BENTO}/Tile.tsx`, symbol: 'Tile', kind: 'export' },
    root: 'Bento.tile',
    axes: [
      { name: 'kind', from: { data: 'kind' }, fallback: 'paper' },
      { name: 'mode', from: { classes: { 'Bento.stageTracks': 'stage-tracks', 'Bento.stageTile': 'stage', 'Bento.mapTile': 'map' } }, fallback: 'flow' },
    ],
    container: true,
  },
  { name: 'BentoBar', group: 'chrome', description: 'The bar: wordmark, pages, search and the print and live switches.', source: { file: `${BENTO}/BentoBar.tsx`, symbol: 'BentoBar', kind: 'export' }, root: 'Bento.bar', axes: [] },
  { name: 'LedgerTicker', group: 'chrome', description: 'The ledger ticker under the bar.', source: { file: `${BENTO}/LedgerTicker.tsx`, symbol: 'LedgerTicker', kind: 'export' }, root: 'Bento.ticker', axes: [] },
  { name: 'BentoFoot', group: 'chrome', description: 'The foot: the ask, the subscribe form and the links.', source: { file: `${BENTO}/BentoFoot.tsx`, symbol: 'BentoFoot', kind: 'export' }, root: 'Bento.foot', axes: [] },
];

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Proves every row against the kit's source; each problem is one line. */
export function checkKit(appDir: string, kit: readonly KitEntry[] = KIT): string[] {
  const problems: string[] = [];
  const sources = new Map<string, string>();
  const read = (file: string): string | null => {
    if (!sources.has(file)) {
      const full = path.join(appDir, file);
      sources.set(file, fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : '');
    }
    return sources.get(file) || null;
  };
  const css = read(`${BENTO}/Bento.module.css`) ?? '';
  const hasClass = (part: string): boolean => {
    const [module, local] = part.split('.');
    return module === 'Bento' && local !== undefined && new RegExp(`\\.${escape(local)}(?![\\w-])`).test(css);
  };
  const names = new Set<string>();
  for (const entry of kit) {
    if (names.has(entry.name)) problems.push(`${entry.name}: named twice`);
    names.add(entry.name);
    const source = read(entry.source.file);
    if (!source) {
      problems.push(`${entry.name}: ${entry.source.file} does not exist`);
      continue;
    }
    const symbol = escape(entry.source.symbol);
    const declared = entry.source.kind === 'local' ? new RegExp(`\\bfunction ${symbol}\\b|\\bconst ${symbol}\\b`) : new RegExp(`\\bexport (?:function|const) ${symbol}\\b`);
    if (!declared.test(source)) problems.push(`${entry.name}: ${entry.source.file} declares no ${entry.source.kind} ${entry.source.symbol}`);
    if (!hasClass(entry.root)) problems.push(`${entry.name}: no class ${entry.root} in Bento.module.css`);
    for (const axis of entry.axes) {
      const parts = 'has' in axis.from ? Object.keys(axis.from.has) : 'classes' in axis.from ? Object.keys(axis.from.classes) : [];
      for (const part of parts) if (!hasClass(part)) problems.push(`${entry.name}.${axis.name}: no class ${part} in Bento.module.css`);
    }
  }
  return problems;
}
