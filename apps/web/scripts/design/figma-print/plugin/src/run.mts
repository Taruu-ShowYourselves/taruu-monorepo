/**
 * One print of a plan (docs/FIGMA_PRINT.md §3.3), in the order each stage
 * needs the one before it: preflight (pages, fonts, file), variables, the
 * print switch's round trip, styles, components, routes, and the report.
 * Every unit is its own undo step and fails alone; the print ends on the
 * site page.
 */
import { err, ok, type Result } from 'neverthrow';
import type { FontNeed, PlanBundle, PrintName, PrintReport } from '../../plan/schema.mts';
import { designColorsOf } from './colors.mts';
import { printComponents, rootsOn, type Root } from './components.mts';
import { createLibrary, type Run } from './context.mts';
import { attempt, attemptSync } from './failure.mts';
import { loadFonts, type FontBook } from './fonts.mts';
import { createJournal, type Journal, type NodeRecord, type UnitStatus } from './journal.mts';
import { ENTRY, keyOf, write } from './keys.mts';
import { createMains } from './mains.mts';
import { pageOf, preparePages, type Pages } from './pages.mts';
import { applyPrint, roundTripOf, verifyPrint } from './prints.mts';
import { collectNodes, reportOf } from './report.mts';
import { printRoutes, routeFramesOn } from './routes.mts';
import { PRINTS } from './settings.mts';
import { createSlicer, type YieldToEditor } from './slice.mts';
import { switchedOf, variableSpecsOf } from './specs.mts';
import { printEffectStyles, printTextStyles } from './styles.mts';
import { createUnits, type Units } from './units.mts';
import { printCollection, pruneCollection, readFileVariables, strayCollections, type VariablesContext } from './variables.mts';

/** Told after every unit. */
export type Progress = (done: number, total: number, label: string) => void;

export interface Printed {
  readonly report: PrintReport;
  /** The route frames the file holds, by route key: what the receiver gets a PNG of. */
  readonly frames: ReadonlyMap<string, FrameNode>;
  /** The pages the print wrote, when preflight found them. */
  readonly pages: Pages | null;
}

/** Every face the plan sets text in: its font list and each text style's face, once each. */
function needsOf(bundle: PlanBundle): readonly FontNeed[] {
  const needs = [...bundle.fonts, ...bundle.textStyles.map(({ family, weight, italic }) => ({ family, weight, italic }))];
  return [...new Map(needs.map((need) => [JSON.stringify([need.family, need.weight, need.italic]), need] as const)).values()];
}

interface Preflown {
  readonly pages: Pages;
  readonly fonts: FontBook;
}

/** The pages, then the fonts (a probe text is made on the design system page, never on another), then the file key. */
async function preflight(bundle: PlanBundle, journal: Journal): Promise<Result<Preflown, string>> {
  const pages = await preparePages(bundle.file);
  if (pages.isErr()) return err(pages.error);
  const opened = await attempt(() => figma.setCurrentPageAsync(pageOf(pages.value, 'design-system')));
  if (opened.isErr()) return err(`the design system page does not open: ${opened.error}`);
  const fonts = await attempt(() => loadFonts(needsOf(bundle)));
  if (fonts.isErr()) return err(`the fonts do not load: ${fonts.error}`);
  for (const need of fonts.value.missing) journal.missingFont(need);
  if (figma.fileKey === undefined) journal.error(bundle.file.fileKey, 'Figma names no file key here, so the file is not proven to be the one the plan prints');
  return ok({ pages: pages.value, fonts: fonts.value });
}

const unitsIn = (bundle: PlanBundle, trip: readonly PrintName[]): number =>
  1 + bundle.collections.length + trip.length + 2 + bundle.components.length + bundle.routes.length;

/** What the stages leave for the report: the component roots and the route frames the file holds. */
interface Printing {
  readonly roots: ReadonlyMap<string, Root>;
  readonly frames: ReadonlyMap<string, FrameNode>;
}

/** The roots on the design system page, when a stage could not say: what the routes instantiate and the report reads. */
const rootsFound = (run: Run): ReadonlyMap<string, Root> => attemptSync(() => rootsOn(pageOf(run.pages, 'design-system'))).unwrapOr(new Map());

/** The route frames on the site page, when a stage could not say: what the report reads and the receiver gets a PNG of. */
const framesFound = (run: Run): ReadonlyMap<string, FrameNode> => attemptSync(() => routeFramesOn(pageOf(run.pages, 'site'))).unwrapOr(new Map());

/** Variables, the switch's round trip, styles, components and routes: each stage's throw is the journal's, and the stages after it still run. */
async function printStages(run: Run, units: Units, trip: readonly PrintName[]): Promise<Printing> {
  const { bundle, journal, print } = run;
  const context: VariablesContext = {
    file: await readFileVariables(journal),
    specs: variableSpecsOf(bundle.collections),
    switched: switchedOf(bundle),
    library: run.library,
    journal,
    complete: bundle.complete,
  };
  for (const collection of bundle.collections) await units.run('variables', collection.key, () => printCollection(collection, context));
  if (bundle.complete) for (const stray of strayCollections(bundle.collections, context)) await units.run('variables', keyOf(stray), () => pruneCollection(stray, context));

  let ended: UnitStatus = 'failed';
  for (const step of trip) {
    ended = await units.run('switch', step, () => {
      const status = applyPrint(step, run, context);
      return step === print && verifyPrint(step, run, context) > 0 ? 'failed' : status;
    });
  }
  // The document records the print the trip ended on only once it holds it; otherwise it keeps the print it recorded, which the next launch prints.
  if (ended !== 'failed') write(figma.root, ENTRY.print, print);

  await units.run('styles', 'text', () => printTextStyles(bundle.textStyles, run));
  await units.run('styles', 'effect', () => printEffectStyles(bundle.effectStyles, run));

  const roots = await attempt(() => printComponents(run, units)).match(
    (found) => found,
    (message) => {
      journal.error('components', message);
      return rootsFound(run);
    },
  );
  const frames = await attempt(() => printRoutes(run, roots, units)).match(
    (found): ReadonlyMap<string, FrameNode> => found,
    (message) => {
      journal.error('routes', message);
      return framesFound(run);
    },
  );
  return { roots, frames };
}

export async function printPlan(bundle: PlanBundle, print: PrintName, progress: Progress, yieldToEditor: YieldToEditor): Promise<Printed> {
  const startedAt = new Date().toISOString();
  const journal = createJournal();
  const trip = roundTripOf(PRINTS.includes(print) ? PRINTS : [print], print);
  const total = unitsIn(bundle, trip);
  let done = 0;
  const units = createUnits(journal, (label) => {
    done += 1;
    progress(Math.min(done, total), total, label);
  });
  figma.skipInvisibleInstanceChildren = false;

  const began = Date.now();
  const flown = await preflight(bundle, journal);
  journal.unit({ kind: 'preflight', key: bundle.file.fileKey, status: flown.isOk() ? 'built' : 'failed', ms: Date.now() - began });
  if (flown.isErr()) {
    journal.error(bundle.file.fileKey, flown.error);
    return { report: reportOf({ bundle, print, journal }, startedAt, []), frames: new Map(), pages: null };
  }
  const { pages, fonts } = flown.value;
  progress(++done, total, 'preflight');

  const run: Run = {
    bundle,
    print,
    journal,
    slicer: createSlicer(bundle.file.sliceMs, yieldToEditor),
    pages,
    fonts,
    library: createLibrary(),
    designColors: designColorsOf(bundle.collections),
    textStyleSpecs: new Map(bundle.textStyles.map((style) => [style.key, style] as const)),
    mains: createMains(pageOf(pages, 'design-system')),
  };

  const { roots, frames } = await attempt(() => printStages(run, units, trip)).match(
    (printing) => printing,
    (message): Printing => {
      journal.error(bundle.file.fileKey, message);
      return { roots: rootsFound(run), frames: framesFound(run) };
    },
  );

  // The print ends on the site page, whatever a stage did.
  const opened = await attempt(() => figma.setCurrentPageAsync(pageOf(pages, 'site')));
  if (opened.isErr()) journal.error(bundle.file.fileKey, `the site page does not open: ${opened.error}`);
  const nodes = await attempt(() => collectNodes(run, frames, roots)).match(
    (found) => found,
    (message): readonly NodeRecord[] => {
      journal.error(bundle.file.fileKey, `the report could not read the file: ${message}`);
      return [];
    },
  );
  return { report: reportOf(run, startedAt, nodes), frames, pages };
}
