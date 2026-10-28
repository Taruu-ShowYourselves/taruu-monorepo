/**
 * Where printed units sit on their page: one keyed section per group, left
 * to right in plan order, below whatever on the page belongs to a person.
 * Placement is a pure function of the plan and the sizes printed, so a print
 * of unchanged plans moves nothing.
 */
import type { Box } from '../../plan/schema.mts';
import { carrying, ENTRY, isKeyed, keyOf, KIND, mark, read } from './keys.mts';
import { MIN_LENGTH } from './layout.mts';
import { samePx } from './numbers.mts';
import type { Role } from './pages.mts';
import { absoluteBox } from './selfcheck.mts';
import { SETTINGS } from './settings.mts';

export const sectionKey = (role: Role, group: string): string => `section:${role}:${group}`;

const isSection = (node: SceneNode): node is SectionNode => node.type === 'SECTION';

/** A group's keyed section on a page, made there when the page has none. */
export function sectionFor(page: PageNode, role: Role, group: string): SectionNode {
  const key = sectionKey(role, group);
  const found = page.children.filter(isSection).find((section) => keyOf(section) === key);
  if (found) {
    if (found.name !== group) found.name = group;
    return found;
  }
  const section = figma.createSection();
  page.appendChild(section);
  section.name = group;
  mark(section, { key, kind: KIND.section, role });
  return section;
}

/** The x past everything on a page: where a print builds, out of the way. */
export function clearX(page: PageNode): number {
  const rights = page.children.map((node) => {
    const [x, , width] = absoluteBox(node);
    return x + width;
  });
  return rights.length === 0 ? 0 : Math.max(...rights) + SETTINGS.gutter;
}

/** Removes the drafts on a page, and all they hold: one is left only by a print that stopped while it built. */
export function removeDrafts(page: PageNode): void {
  for (const node of carrying(page, ENTRY.kind)) if (!node.removed && read(node, ENTRY.kind) === KIND.draft) node.remove();
}

/**
 * Where a print builds on a page: a keyed frame without layout, out past the
 * page's content, that holds every node from its making until its parent
 * takes it. Figma makes a node on the page a person is looking at, which a
 * person can change while a print yields, so no node waits there; and a
 * print that stops leaves its half built nodes only here, for the next print
 * to remove with the draft.
 */
export function draftOn(page: PageNode, role: Role): FrameNode {
  removeDrafts(page);
  const x = clearX(page);
  const draft = figma.createFrame();
  page.appendChild(draft);
  mark(draft, { key: `draft:${role}`, kind: KIND.draft });
  draft.name = KIND.draft;
  draft.fills = [];
  draft.clipsContent = false;
  draft.x = x;
  draft.y = 0;
  return draft;
}

/** A section and the rows of nodes it holds, top to bottom, each row left to right. */
export interface Shelf {
  readonly section: SectionNode;
  readonly rows: readonly (readonly SceneNode[])[];
}

/** Moves a node so its top left lands on a page point, whatever coordinates its parent gives it. */
export function moveTo(node: SceneNode, x: number, y: number): void {
  const [[, , left], [, , top]] = node.absoluteTransform;
  if (!samePx(left, x)) node.x += x - left;
  if (!samePx(top, y)) node.y += y - top;
}

/** The box around a page's unkeyed top-level nodes, or null when it has none. */
function unkeyedBounds(page: PageNode): Box | null {
  const boxes = page.children.filter((node) => !isKeyed(node)).map(absoluteBox);
  if (boxes.length === 0) return null;
  const left = Math.min(...boxes.map((box) => box[0]));
  const top = Math.min(...boxes.map((box) => box[1]));
  const right = Math.max(...boxes.map((box) => box[0] + box[2]));
  const bottom = Math.max(...boxes.map((box) => box[1] + box[3]));
  return [left, top, right - left, bottom - top];
}

const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);

/** Nodes in rows about as wide as the set is tall, in their order: the shelf a component group fills. */
export function shelve(nodes: readonly SceneNode[], gutter: number): SceneNode[][] {
  const area = sum(nodes.map((node) => (node.width + gutter) * (node.height + gutter)));
  const target = Math.max(Math.sqrt(area), ...nodes.map((node) => node.width));
  const rows: SceneNode[][] = [];
  let width = 0;
  for (const node of nodes) {
    const last = rows[rows.length - 1];
    if (!last || width + node.width > target) {
      rows.push([node]);
      width = node.width + gutter;
    } else {
      last.push(node);
      width += node.width + gutter;
    }
  }
  return rows;
}

/** Lays the shelves out on their page: each section sized to its rows, the sections in a row below a person's nodes. */
export function arrange(page: PageNode, shelves: readonly Shelf[]): void {
  const { gutter } = SETTINGS;
  const people = unkeyedBounds(page);
  const top = people ? people[1] + people[3] + gutter : 0;
  let left = people ? people[0] : 0;
  for (const { section, rows } of shelves) {
    for (const node of rows.flat()) if (node.parent !== section) section.appendChild(node);
    const widths = rows.map((row) => sum(row.map((node) => node.width)) + gutter * Math.max(0, row.length - 1));
    const heights = rows.map((row) => Math.max(0, ...row.map((node) => node.height)));
    const width = Math.max(0, ...widths) + 2 * gutter;
    const height = sum(heights) + gutter * (rows.length + 1);
    moveTo(section, left, top);
    if (!samePx(section.width, width) || !samePx(section.height, height)) section.resizeWithoutConstraints(Math.max(width, MIN_LENGTH), Math.max(height, MIN_LENGTH));
    let y = top + gutter;
    rows.forEach((row, at) => {
      let x = left + gutter;
      for (const node of row) {
        moveTo(node, x, y);
        x += node.width + gutter;
      }
      y += (heights[at] ?? 0) + gutter;
    });
    left += width + gutter;
  }
}

/** Keyed sections no shelf names: removed when nothing is left in them, kept when a person's nodes are. */
export function pruneSections(page: PageNode, kept: ReadonlySet<SectionNode>): void {
  for (const section of page.children.filter(isSection)) {
    if (!isKeyed(section) || kept.has(section) || section.children.length > 0) continue;
    section.remove();
  }
}
