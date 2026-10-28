/**
 * Layout as the plan gives it (docs/FIGMA_PRINT.md §4, §5): the plan is
 * physical and its child lists are final, so the plugin writes boxes, modes
 * and order as given. Writes go in the order Figma needs: the mode, then
 * fixed axes and the size, then the children, then the hugging a frame does
 * around them; a child's FILL and position are its parent's.
 */
import type { FrameSpec, GridTrack, LayoutSpec, NodeSpec } from '../../plan/schema.mts';
import { setNumber } from './bind.mts';
import { guard, type Run } from './context.mts';
import { samePx } from './numbers.mts';

/** The least length Figma resizes a node to. */
export const MIN_LENGTH = 0.01;

/** A node that lays out children: a frame, a main component, or a slot. */
export type Container = FrameNode | ComponentNode | SlotNode;

/** A node the plugin builds from a spec. */
export type Built = FrameNode | ComponentNode | SlotNode | TextNode | InstanceNode;

type Grid = Extract<LayoutSpec, { readonly mode: 'GRID' }>;

/** Whether a node can hug its content: an auto layout frame, or an instance of one. */
const canHug = (node: Built): boolean => node.type !== 'TEXT' && node.layoutMode !== 'NONE';

/** Axes of a node, as flags. */
export interface Axes {
  readonly h: boolean;
  readonly v: boolean;
}

const BOTH: Axes = { h: true, v: true };

/**
 * Fixes the named axes of an auto layout node, whatever sizing Figma gave it
 * when its mode was set or its main was instantiated: what it hugs or fills
 * is written after, so a size that needs no resize still prints fixed.
 */
export function fixAxes(node: Built, axes: Axes, spec: NodeSpec, run: Run): void {
  if (!canHug(node)) return;
  if (axes.h && node.layoutSizingHorizontal !== 'FIXED') guard(run, spec.key, 'fixed width', () => (node.layoutSizingHorizontal = 'FIXED'));
  if (axes.v && node.layoutSizingVertical !== 'FIXED') guard(run, spec.key, 'fixed height', () => (node.layoutSizingVertical = 'FIXED'));
}

function setTracks(read: () => GridTrackSize[], write: (sizes: GridTrackSize[]) => void, tracks: readonly GridTrack[]): void {
  const sizes = read();
  tracks.forEach((track, at) => {
    const size = sizes[at];
    if (!size) return;
    if (size.type !== track.type) size.type = track.type;
    if (track.type !== 'HUG' && size.value !== track.value) size.value = track.value;
  });
  const now = read();
  const held = tracks.every((track, at) => {
    const size = now[at];
    return size?.type === track.type && (track.type === 'HUG' || samePx(size.value ?? Number.NaN, track.value));
  });
  if (!held) write(tracks.map((track): GridTrackSize => (track.type === 'HUG' ? { type: 'HUG' } : { type: track.type, value: track.value })));
}

function applyGrid(frame: Container, layout: Grid, run: Run, key: string): void {
  if ('gridAutoTracks' in frame) guard(run, key, 'gridAutoTracks', () => (frame.gridAutoTracks = 'NONE'));
  if ('gridItemsPositioning' in frame) guard(run, key, 'gridItemsPositioning', () => (frame.gridItemsPositioning = 'MANUAL'));
  frame.gridColumnCount = Math.max(1, layout.cols.length);
  frame.gridRowCount = Math.max(1, layout.rows.length);
  guard(run, key, 'grid columns', () => {
    setTracks(
      () => frame.gridColumnSizes,
      (sizes) => (frame.gridColumnSizes = sizes),
      layout.cols,
    );
  });
  guard(run, key, 'grid rows', () => {
    setTracks(
      () => frame.gridRowSizes,
      (sizes) => (frame.gridRowSizes = sizes),
      layout.rows,
    );
  });
  setNumber(frame, 'gridColumnGap', layout.colGap, run, key);
  setNumber(frame, 'gridRowGap', layout.rowGap, run, key);
}

/** A frame's layout: its mode, padding, gap and alignment, or its grid. */
export function applyLayout(frame: Container, spec: FrameSpec, run: Run): void {
  const { layout, key } = spec;
  if (layout.mode === 'NONE') {
    if (frame.layoutMode !== 'NONE') frame.layoutMode = 'NONE';
    return;
  }
  frame.layoutMode = layout.mode;
  // Fixed before the tracks: Figma refuses FLEX tracks along an axis the grid hugs.
  fixAxes(frame, BOTH, spec, run);
  const [top, right, bottom, left] = layout.padding;
  setNumber(frame, 'paddingTop', top, run, key);
  setNumber(frame, 'paddingRight', right, run, key);
  setNumber(frame, 'paddingBottom', bottom, run, key);
  setNumber(frame, 'paddingLeft', left, run, key);
  frame.strokesIncludedInLayout = layout.strokesIncluded;
  if (layout.mode === 'GRID') {
    applyGrid(frame, layout, run, key);
    return;
  }
  setNumber(frame, 'itemSpacing', layout.gap, run, key);
  frame.primaryAxisAlignItems = layout.primary;
  guard(run, key, `counterAxisAlignItems ${layout.counter}`, () => (frame.counterAxisAlignItems = layout.counter));
  frame.itemReverseZIndex = layout.reverseZ;
}

/** Resizes a node to a box's size when it is not that size already. */
export function resizeTo(node: Built, width: number, height: number): void {
  if (samePx(node.width, width) && samePx(node.height, height)) return;
  node.resize(Math.max(width, MIN_LENGTH), Math.max(height, MIN_LENGTH));
}

/** The axes a grid's FLEX tracks share out: Figma does not let a grid hug along them. */
const flexAxes = (spec: NodeSpec): Axes =>
  spec.type === 'FRAME' && spec.layout.mode === 'GRID'
    ? { h: spec.layout.cols.some((track) => track.type === 'FLEX'), v: spec.layout.rows.some((track) => track.type === 'FLEX') }
    : { h: false, v: false };

/** The hugging a node does around its children, once they are in. A text hugs by its resize mode instead. */
export function hug(node: Built, spec: NodeSpec, run: Run): void {
  if (!canHug(node)) return;
  const flex = flexAxes(spec);
  if (spec.sizing.h === 'HUG' && !flex.h) guard(run, spec.key, 'hug width', () => (node.layoutSizingHorizontal = 'HUG'));
  if (spec.sizing.v === 'HUG' && !flex.v) guard(run, spec.key, 'hug height', () => (node.layoutSizingVertical = 'HUG'));
}

/** Appends a child where its spec puts it: a grid child into its cell, any other child at the end. */
export function appendInto(parent: Container, child: Built, spec: NodeSpec): void {
  if (parent.layoutMode === 'GRID' && spec.absolute === undefined && spec.grid) parent.appendChildAt(child, spec.grid.row, spec.grid.col);
  else parent.appendChild(child);
}

/** A child's place in its parent once appended: out of flow at its box, or in flow with its cell span and FILL. */
export function placeIn(parent: Container, child: Built, spec: NodeSpec, run: Run): void {
  const flowing = parent.layoutMode !== 'NONE';
  const { absolute, grid, key } = spec;
  if (flowing && absolute) guard(run, key, 'absolute position', () => (child.layoutPositioning = 'ABSOLUTE'));
  if (!flowing || absolute) {
    child.x = spec.box[0];
    child.y = spec.box[1];
    if (absolute) guard(run, key, 'constraints', () => (child.constraints = { horizontal: absolute.h, vertical: absolute.v }));
    return;
  }
  if (parent.layoutMode === 'GRID' && grid) {
    guard(run, key, 'grid span', () => {
      if (child.gridRowSpan !== grid.rowSpan) child.gridRowSpan = grid.rowSpan;
      if (child.gridColumnSpan !== grid.colSpan) child.gridColumnSpan = grid.colSpan;
    });
    guard(run, key, 'grid alignment', () => {
      child.gridChildHorizontalAlign = grid.h;
      child.gridChildVerticalAlign = grid.v;
    });
  }
  if (spec.sizing.h === 'FILL') guard(run, key, 'fill width', () => (child.layoutSizingHorizontal = 'FILL'));
  if (spec.sizing.v === 'FILL') guard(run, key, 'fill height', () => (child.layoutSizingVertical = 'FILL'));
}

/** A child at its box in a parent without auto layout: the self-check's fallback. */
export function placeAt(child: Built, spec: NodeSpec): void {
  child.x = spec.box[0];
  child.y = spec.box[1];
  if (child.type === 'TEXT' && child.textAutoResize === 'WIDTH_AND_HEIGHT') return;
  resizeTo(child, spec.box[2], spec.box[3]);
}
