/**
 * The self-check (docs/FIGMA_PRINT.md §3.3.4): once a unit is printed, every
 * keyed node's box is compared with its measured one, relative to the unit's
 * root. A node further than the tolerance is fixed in the order the plan
 * allows: a hugging size becomes its measured size, deepest node first; then
 * an auto layout frame whose children still miss becomes a frame without
 * auto layout, its children at their measured offsets, outermost first.
 * Layers inside an instance are its main's, and stay as they are.
 */
import type { Box, NodeSpec } from '../../plan/schema.mts';
import { guard, type Run } from './context.mts';
import { attempt } from './failure.mts';
import { ENTRY, printedBy, read } from './keys.mts';
import { placeAt, resizeTo, type Built } from './layout.mts';
import { placedIn, type Placed } from './specs.mts';

/** A node's box on the page: its bounding box, or its transform and size when it has none (a hidden node). */
export function absoluteBox(node: SceneNode): Box {
  const box = 'absoluteBoundingBox' in node ? node.absoluteBoundingBox : null;
  if (box) return [box.x, box.y, box.width, box.height];
  const [[, , x], [, , y]] = node.absoluteTransform;
  return [x, y, node.width, node.height];
}

/** A box relative to an origin box's top left. */
export const relativeTo = (box: Box, origin: Box): Box => [box[0] - origin[0], box[1] - origin[1], box[2], box[3]];

/** How far a printed box is from a measured one: its largest difference on any edge or size. */
export const missOf = (a: Box, b: Box): number => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]), Math.abs(a[3] - b[3]));

/** Whether a node shows: it and every ancestor up to the unit's root are visible. */
function shows(node: SceneNode, root: SceneNode): boolean {
  let current: BaseNode | null = node;
  while (current) {
    if ('visible' in current && !current.visible) return false;
    if (current === root) return true;
    current = current.parent;
  }
  return true;
}

const isBuilt = (node: SceneNode): node is Built =>
  node.type === 'FRAME' || node.type === 'COMPONENT' || node.type === 'SLOT' || node.type === 'TEXT' || node.type === 'INSTANCE';

interface Subject {
  readonly node: Built;
  readonly placed: Placed;
}

/** Checks a printed unit against its plan and takes the fallbacks it needs; each is in the journal, and so is a check that cannot finish. */
export async function selfCheck(root: SceneNode & ChildrenMixin, rootSpec: NodeSpec, unit: string, run: Run): Promise<void> {
  const checked = await attempt(() => checkUnit(root, rootSpec, unit, run));
  if (checked.isErr()) run.journal.error(unit, `self-check: ${checked.error}`);
}

async function checkUnit(root: SceneNode & ChildrenMixin, rootSpec: NodeSpec, unit: string, run: Run): Promise<void> {
  const plan = placedIn(rootSpec);
  const subjects: Subject[] = printedBy(root, unit).flatMap((node) => {
    const placed = plan.get(read(node, ENTRY.key));
    return placed && isBuilt(node) ? [{ node, placed }] : [];
  });
  const tolerance = run.bundle.file.tolerance;
  const miss = ({ node, placed }: Subject): number => missOf(relativeTo(absoluteBox(node), absoluteBox(root)), placed.spec.abs);
  const missing = (subject: Subject): boolean => shows(subject.node, root) && miss(subject) > tolerance;

  // Hugging sizes first, deepest first, so a parent measures again after its children are fixed.
  for (const subject of [...subjects].sort((a, b) => b.placed.depth - a.placed.depth)) {
    if (!missing(subject)) continue;
    fixHug(subject, miss(subject), run);
    await run.slicer.tick();
  }
  // Then layout, outermost first: a frame whose children still miss lays them out at their measured offsets.
  const byKey = new Map(subjects.map((subject) => [subject.placed.spec.key, subject] as const));
  for (const subject of [...subjects].sort((a, b) => a.placed.depth - b.placed.depth)) {
    const { node, placed } = subject;
    if (placed.spec.type !== 'FRAME' || placed.spec.layout.mode === 'NONE' || node.type === 'TEXT' || node.type === 'INSTANCE') continue;
    const children = placed.spec.children.flatMap((child) => {
      const found = byKey.get(child.key);
      return found && child.absolute === undefined ? [found] : [];
    });
    const worst = Math.max(0, ...children.filter(missing).map(miss));
    if (worst <= tolerance) continue;
    const from = node.layoutMode;
    if (!guard(run, placed.spec.key, 'free layout', () => (node.layoutMode = 'NONE'))) continue;
    guard(run, placed.spec.key, 'measured size', () => {
      resizeTo(node, placed.spec.box[2], placed.spec.box[3]);
    });
    for (const child of children) {
      guard(run, child.placed.spec.key, 'measured offset', () => {
        placeAt(child.node, child.placed.spec);
      });
    }
    run.journal.fallback({ key: placed.spec.key, from, to: 'NONE', miss: worst });
    await run.slicer.tick();
  }
}

/** A missed node's hugging axes, fixed at their measured lengths; a text keeps its width or its height. */
function fixHug({ node, placed }: Subject, miss: number, run: Run): void {
  const { spec } = placed;
  const [, , width, height] = spec.abs;
  const fixes: string[] = [];
  const fix = (what: string, work: () => void): void => {
    if (guard(run, spec.key, what, work)) fixes.push(what);
  };
  if (node.type === 'TEXT') {
    if (node.textAutoResize === 'WIDTH_AND_HEIGHT') {
      // As sizeText does: a fixed box takes the width, then the height follows the lines.
      fix('WIDTH_AND_HEIGHT', () => {
        node.textAutoResize = 'NONE';
        resizeTo(node, width, node.height);
        node.textAutoResize = 'HEIGHT';
      });
    } else if (node.textAutoResize === 'HEIGHT') {
      fix('HEIGHT', () => {
        node.textAutoResize = 'NONE';
        resizeTo(node, node.width, height);
      });
    }
  } else {
    if (spec.sizing.h === 'HUG' && node.layoutSizingHorizontal === 'HUG') {
      fix('HUG width', () => {
        node.layoutSizingHorizontal = 'FIXED';
        resizeTo(node, width, node.height);
      });
    }
    if (spec.sizing.v === 'HUG' && node.layoutSizingVertical === 'HUG') {
      fix('HUG height', () => {
        node.layoutSizingVertical = 'FIXED';
        resizeTo(node, node.width, height);
      });
    }
  }
  if (fixes.length > 0) run.journal.fallback({ key: spec.key, from: fixes.join(', '), to: `FIXED ${String(width)} x ${String(height)}`, miss });
}
