/**
 * Route frames on the site page (docs/FIGMA_PRINT.md §3.3.3): one unit per
 * route and viewport. A route frame is a replaceable zone: a changed one is
 * built anew beside the page's content and takes the old one's place once
 * it printed; a failed build leaves the old frame as it was.
 */
import type { RouteSpec } from '../../plan/schema.mts';
import { fillFrame } from './build.mts';
import { arrange, pruneSections, sectionFor, type Shelf } from './canvas.mts';
import { depsOf, type Root } from './components.mts';
import type { Run } from './context.mts';
import { attempt } from './failure.mts';
import type { UnitStatus } from './journal.mts';
import { carrying, ENTRY, KIND, keyOf, mark, read, write } from './keys.mts';
import { pageOf, type Role } from './pages.mts';
import { absoluteBox, selfCheck } from './selfcheck.mts';
import { SETTINGS } from './settings.mts';
import { dependenciesOf, distinct, ownersOf } from './specs.mts';
import type { Units } from './units.mts';

const ROLE: Role = 'site';

interface Stage {
  readonly run: Run;
  readonly page: PageNode;
  readonly frames: Map<string, FrameNode>;
  readonly roots: ReadonlyMap<string, Root>;
  readonly owners: ReturnType<typeof ownersOf>;
}

/** The route frames on the page by key; a key printed twice keeps the first and loses the others. */
function framesOn(page: PageNode, run: Run): Map<string, FrameNode> {
  const frames = new Map<string, FrameNode>();
  for (const node of carrying(page, ENTRY.kind)) {
    if (read(node, ENTRY.kind) !== KIND.route || node.type !== 'FRAME' || node.removed) continue;
    const key = keyOf(node);
    if (!frames.has(key)) frames.set(key, node);
    else {
      run.journal.error(key, 'the page printed this route twice; the copy is removed');
      node.remove();
    }
  }
  return frames;
}

/** The x past everything on the page: where a frame is built out of the way. */
function clearX(page: PageNode): number {
  const rights = page.children.map((node) => {
    const [x, , width] = absoluteBox(node);
    return x + width;
  });
  return rights.length === 0 ? 0 : Math.max(...rights) + SETTINGS.gutter;
}

async function printRoute(spec: RouteSpec, stage: Stage): Promise<UnitStatus> {
  const { run, page, frames } = stage;
  const deps = depsOf(dependenciesOf([spec.frame], stage.owners), stage.roots);
  const old = frames.get(spec.key);
  if (old && read(old, ENTRY.hash) === spec.hash && read(old, ENTRY.deps) === deps) return 'unchanged';
  const before = run.journal.errors.length;
  const frame = figma.createFrame();
  frame.x = clearX(page);
  frame.y = 0;
  const filled = await attempt(() => fillFrame(frame, spec.frame, { run, unit: spec.key, host: null }));
  if (filled.isErr()) {
    if (!frame.removed) frame.remove();
    throw new Error(filled.error);
  }
  await selfCheck(frame, spec.frame, spec.key, run);
  mark(frame, { key: spec.key, unit: spec.key, kind: KIND.route });
  write(frame, ENTRY.deps, deps);
  write(frame, ENTRY.hash, run.journal.errors.length === before ? spec.hash : '');
  const parent = old?.parent;
  if (old && parent) {
    parent.insertChild(parent.children.indexOf(old), frame);
    old.remove();
  }
  frames.set(spec.key, frame);
  return 'built';
}

/** The rows of a group's section: one per route, its viewports side by side in plan order. */
function shelfOf(group: string, stage: Stage): Shelf {
  const routes = stage.run.bundle.routes.filter((route) => route.group === group);
  const viewports = distinct(stage.run.bundle.routes.map((route) => route.viewport));
  const rows = distinct(routes.map((route) => route.route))
    .map((path) =>
      viewports.flatMap((viewport) => {
        const spec = routes.find((route) => route.route === path && route.viewport === viewport);
        const frame = spec ? stage.frames.get(spec.key) : undefined;
        return frame && !frame.removed ? [frame] : [];
      }),
    )
    .filter((row) => row.length > 0);
  return { section: sectionFor(stage.page, ROLE, group), rows };
}

/** Prints every route frame, prunes the ones the plan dropped, and lays the page out by group: the frames, by route key. */
export async function printRoutes(run: Run, roots: ReadonlyMap<string, Root>, units: Units): Promise<ReadonlyMap<string, FrameNode>> {
  const page = pageOf(run.pages, ROLE);
  await figma.setCurrentPageAsync(page);
  const stage: Stage = { run, page, frames: framesOn(page, run), roots, owners: ownersOf(run.bundle.components) };
  for (const spec of run.bundle.routes) await units.run('route', spec.key, () => printRoute(spec, stage));
  const planned = new Set(run.bundle.routes.map((route) => route.key));
  for (const [key, frame] of [...stage.frames]) {
    if (planned.has(key)) continue;
    await units.run('route', key, () => {
      frame.remove();
      stage.frames.delete(key);
      return 'built';
    });
  }
  const shelves = distinct(run.bundle.routes.map((route) => route.group)).map((group) => shelfOf(group, stage));
  arrange(page, shelves);
  pruneSections(page, new Set(shelves.map((shelf) => shelf.section)));
  figma.commitUndo();
  return stage.frames;
}
