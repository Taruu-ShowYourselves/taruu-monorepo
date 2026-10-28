/**
 * Components (docs/FIGMA_PRINT.md §7): every kit occurrence the routes print
 * becomes an instance of its variant's main component.
 *
 * A variant's values come from the occurrence (its `data-*`, `aria-*`, the
 * parts it holds, the shape of its drawing) and, where the two viewports draw
 * it differently, the viewport. The main component is the shape most of the
 * variant's occurrences share; an occurrence of that shape is an instance
 * whose text, paints and visibility are overrides, and any other occurrence
 * stays a frame and is reported. Positions inside an instance come from its
 * main component, so the shape includes every position auto layout does not
 * derive.
 *
 * Components are decided in dependency order, so a molecule's main component
 * already holds instances of the atoms inside it.
 */
import { createHash } from 'node:crypto';
import type { KitEntry } from '../kit.mts';
import { hexOf } from './css.mts';
import { localOf, partsOf, rel, type FrameFacts } from './nodes.mts';
import type { RawElement } from './raw.mts';
import type { Bound, Box, ComponentSpec, FrameSpec, InstanceSpec, NodeSpec, OverrideSpec, SvgSpec, TextSpec, VariantSpec, ViewportName } from './schema.mts';

export interface PlannedRoute {
  readonly key: string;
  readonly viewport: ViewportName;
  readonly frame: FrameSpec;
}

export interface Census {
  readonly components: ComponentSpec[];
  readonly routes: PlannedRoute[];
  /** Instances per variant key. */
  readonly instances: Record<string, number>;
  readonly frames: { component: string; key: string; reason: string }[];
}

interface Occurrence {
  readonly entry: KitEntry;
  readonly viewport: ViewportName;
  readonly spec: FrameSpec | SvgSpec;
  readonly values: Record<string, string>;
  readonly signature: string;
}

export const digest = (value: unknown): string => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 16);

const ZERO: readonly [Bound, Bound, Bound, Bound] = [{ value: 0 }, { value: 0 }, { value: 0 }, { value: 0 }];
const round = (value: number): number => Math.round(value * 2) / 2;

// ---------------------------------------------------------------- traversal

/** Every node of a subtree, parents before children, instance slot contents included. */
function* walk(spec: NodeSpec): Generator<NodeSpec> {
  yield spec;
  if (spec.type === 'FRAME') for (const child of spec.children) yield* walk(child);
  if (spec.type === 'INSTANCE') for (const list of Object.values(spec.slots ?? {})) for (const child of list) yield* walk(child);
}

/** Rebuilds a subtree, replacing the nodes `swap` returns a node for. */
function mapTree(spec: NodeSpec, swap: (node: NodeSpec) => NodeSpec | undefined): NodeSpec {
  const swapped = swap(spec);
  if (swapped) return swapped;
  if (spec.type === 'FRAME') return { ...spec, children: spec.children.map((child) => mapTree(child, swap)) };
  if (spec.type === 'INSTANCE' && spec.slots) return { ...spec, slots: Object.fromEntries(Object.entries(spec.slots).map(([slot, list]) => [slot, list.map((child) => mapTree(child, swap))])) };
  return spec;
}

/** Moves a subtree's keys from one prefix to another. */
function reKey(spec: NodeSpec, from: string, to: string): NodeSpec {
  const key = spec.key === from ? to : spec.key.startsWith(from) ? to + spec.key.slice(from.length) : spec.key;
  if (spec.type === 'FRAME') return { ...spec, key, children: spec.children.map((child) => reKey(child, from, to)) };
  if (spec.type === 'INSTANCE') return { ...spec, key, ...(spec.slots ? { slots: Object.fromEntries(Object.entries(spec.slots).map(([slot, list]) => [slot, list.map((child) => reKey(child, from, to))])) } : {}) };
  return { ...spec, key };
}

/** Re-bases every `abs` of a subtree on a point. */
function shift(spec: NodeSpec, [x, y]: readonly [number, number]): NodeSpec {
  const abs: Box = [spec.abs[0] - x, spec.abs[1] - y, spec.abs[2], spec.abs[3]];
  if (spec.type === 'FRAME') return { ...spec, abs, children: spec.children.map((child) => shift(child, [x, y])) };
  if (spec.type === 'INSTANCE') return { ...spec, abs, ...(spec.slots ? { slots: Object.fromEntries(Object.entries(spec.slots).map(([slot, list]) => [slot, list.map((child) => shift(child, [x, y]))])) } : {}) };
  return { ...spec, abs };
}

// ---------------------------------------------------------------- identity

const entryOf = (spec: NodeSpec, elements: ReadonlyMap<string, RawElement>, kit: readonly KitEntry[]): KitEntry | null => {
  const element = elements.get(spec.key);
  if (!element || spec.type === 'INSTANCE') return null;
  const parts = partsOf(element.cls);
  return kit.find((entry) => parts.includes(entry.root)) ?? null;
};

/** A text occurrence as a component root: a hugging frame around it. */
function asRoot(spec: NodeSpec): FrameSpec | SvgSpec | null {
  if (spec.type === 'FRAME' || spec.type === 'SVG') return spec;
  if (spec.type !== 'TEXT') return null;
  const { absolute, grid, visible, opacity, part, ...text } = spec;
  return {
    type: 'FRAME',
    key: spec.key,
    name: spec.name,
    box: spec.box,
    abs: spec.abs,
    sizing: { h: 'HUG', v: 'HUG' },
    layout: { mode: 'HORIZONTAL', padding: ZERO, gap: { value: 0 }, primary: 'MIN', counter: 'MIN', strokesIncluded: false, reverseZ: false },
    fills: [],
    strokes: [],
    clips: false,
    children: [{ ...text, key: `${spec.key}/text`, box: [0, 0, spec.box[2], spec.box[3]], sizing: { h: spec.resize === 'WIDTH_AND_HEIGHT' ? 'HUG' : 'FIXED', v: 'HUG' } } as TextSpec],
    ...(absolute ? { absolute } : {}),
    ...(grid ? { grid } : {}),
    ...(visible !== undefined ? { visible } : {}),
    ...(opacity ? { opacity } : {}),
    ...(part ? { part } : {}),
  };
}

/** A drawing's shape and paint pattern: its markup without sizes and colours, each colour named by first use. */
function glyphOf(svg: string): string {
  const order = new Map<string, string>();
  const shape = svg
    .replace(/^<svg\b[^>]*>/, (open) => open.replace(/\s(width|height)="[^"]*"/g, ''))
    .replace(/\s(fill|stroke)="([^"]*)"/g, (_, kind: string, value: string) => {
      if (!order.has(value)) order.set(value, String.fromCharCode(65 + order.size));
      return ` ${kind}="${order.get(value)}"`;
    })
    .replace(/\s(fill-opacity|stroke-opacity|opacity|color)="[^"]*"/g, '');
  return digest(shape);
}

function valuesOf(entry: KitEntry, spec: FrameSpec | SvgSpec, elements: ReadonlyMap<string, RawElement>): Record<string, string> {
  const element = elements.get(spec.key);
  const own = new Set(element ? partsOf(element.cls) : []);
  const under = new Set([...walk(spec)].slice(1).flatMap((node) => partsOf(elements.get(node.key)?.cls ?? [])));
  const values: Record<string, string> = {};
  for (const axis of entry.axes) {
    const from = axis.from;
    let value: string | undefined;
    // A data attribute present with no value is a boolean attribute that is on.
    if ('data' in from) value = element?.data[from.data] === '' ? 'true' : element?.data[from.data];
    else if ('aria' in from) value = element?.attrs[`aria-${from.aria}`];
    else if ('classes' in from) value = Object.entries(from.classes).find(([part]) => own.has(part))?.[1];
    else if ('has' in from) value = Object.entries(from.has).find(([part]) => under.has(part))?.[1];
    else value = spec.type === 'SVG' ? glyphOf(spec.svg) : undefined;
    values[axis.name] = value ?? axis.fallback;
  }
  return values;
}

// ---------------------------------------------------------------- shape

// A stroke, its weights, alignment and dashes are overrides, so a rule between list rows is no shape.
const paintShape = (spec: FrameSpec): unknown => [
  spec.fills.map((paint) => paint.type),
  spec.radii?.map((radius) => round(radius.value)),
  spec.effects?.map((effect) => [effect.type, effect.offset, effect.radius, effect.spread]),
  spec.clips,
];

const layoutShape = (spec: FrameSpec): unknown => {
  const layout = spec.layout;
  if (layout.mode === 'NONE') return 'NONE';
  // A hugging track's size is its content's, so it is not part of the shape.
  const track = (one: { readonly type: string; readonly value: number }): unknown => (one.type === 'HUG' ? 'HUG' : [one.type, round(one.value)]);
  if (layout.mode === 'GRID') return ['GRID', layout.padding.map((pad) => round(pad.value)), layout.cols.map(track), layout.rows.map(track), round(layout.colGap.value), round(layout.rowGap.value)];
  return [layout.mode, layout.padding.map((pad) => round(pad.value)), round(layout.gap.value), layout.primary, layout.counter, layout.strokesIncluded, layout.reverseZ];
};

/**
 * What an instance cannot override: structure, layout, sizing modes, every
 * fixed size inside the root, and every position auto layout does not derive.
 */
export function shapeOf(spec: NodeSpec, root: boolean, free: boolean, container: boolean): unknown {
  const where = root ? null : [free || spec.absolute ? [round(spec.box[0]), round(spec.box[1])] : null, spec.absolute ?? null, spec.grid ?? null];
  const size = root ? null : [spec.sizing.h === 'FIXED' ? round(spec.box[2]) : spec.sizing.h, spec.sizing.v === 'FIXED' ? round(spec.box[3]) : spec.sizing.v];
  switch (spec.type) {
    case 'FRAME':
      if (container && root) return ['C', paintShape(spec)];
      return ['F', where, size, layoutShape(spec), paintShape(spec), spec.slot ?? false, spec.children.map((child) => shapeOf(child, false, spec.layout.mode === 'NONE', false))];
    case 'TEXT':
      return ['T', where, size, spec.style, spec.align, spec.resize, spec.maxLines ?? null, (spec.runs ?? []).map((run) => run.style ?? null)];
    case 'SVG':
      return ['S', where, size, glyphOf(spec.svg)];
    case 'INSTANCE':
      // Another variant of the same component is a swap, which an instance can override.
      return ['I', where, size, setOf(spec.component), Object.keys(spec.slots ?? {}).length];
  }
}

// ---------------------------------------------------------------- overrides

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** The component a variant key belongs to: `kit:Name:<values>` is a variant of `kit:Name`. */
const setOf = (variantKey: string): string => variantKey.slice(0, variantKey.lastIndexOf(':'));

/** A drawing's paints in document order, as `#rrggbbaa`. */
export const paintHexes = (svg: string): string[] =>
  [...svg.matchAll(/<\w+\b([^>]*)>/g)].flatMap(([, attributes = '']) =>
    (['fill', 'stroke'] as const).flatMap((kind) => {
      const value = new RegExp(`(?:^|\\s)${kind}="([^"]*)"`).exec(attributes)?.[1];
      const rgba = value && value !== 'none' ? /^rgba?\(([^)]+)\)$/.exec(value) : null;
      if (!rgba) return [];
      const [r = 0, g = 0, b = 0, a = 1] = rgba[1]!.split(/[\s,/]+/).filter(Boolean).map(Number);
      const opacity = Number(new RegExp(`(?:^|\\s)${kind}-opacity="([^"]*)"`).exec(attributes)?.[1] ?? 1);
      return [hexOf([r / 255, g / 255, b / 255, a * opacity])];
    })
  );

const rgbaOfHex = (hex: string): readonly [number, number, number, number] => [0, 2, 4, 6].map((at) => Number.parseInt(hex.slice(1 + at, 3 + at), 16) / 255) as unknown as readonly [number, number, number, number];

/** An effects override: the occurrence's effect style where it has one, or its effects where they differ from the main's. */
function effectsOverride(main: FrameSpec, occurrence: FrameSpec): Pick<OverrideSpec, 'effects' | 'effectStyle'> {
  if (occurrence.effectStyle) return occurrence.effectStyle === main.effectStyle ? {} : { effectStyle: occurrence.effectStyle };
  return !main.effectStyle && same(main.effects ?? [], occurrence.effects ?? []) ? {} : { effects: occurrence.effects ?? [] };
}

/** What a frame's paint overrides: its fills, its stroke with weights, alignment and dashes, and its effects. */
function surfaceOf(main: FrameSpec, occurrence: FrameSpec): Omit<OverrideSpec, 'part'> {
  const weights = (spec: FrameSpec): readonly [Bound, Bound, Bound, Bound] => spec.strokeWeights ?? ZERO;
  const stroked = occurrence.strokes.length > 0;
  return {
    ...(same(main.fills, occurrence.fills) ? {} : { fills: occurrence.fills }),
    ...(same(main.strokes, occurrence.strokes) ? {} : { strokes: occurrence.strokes }),
    ...(stroked && !same(weights(main), weights(occurrence)) ? { strokeWeights: weights(occurrence) } : {}),
    ...(stroked && (main.strokeAlign ?? 'INSIDE') !== (occurrence.strokeAlign ?? 'INSIDE') ? { strokeAlign: occurrence.strokeAlign ?? 'INSIDE' } : {}),
    ...(same(main.dash ?? [], occurrence.dash ?? []) ? {} : { dash: occurrence.dash ?? [] }),
    ...effectsOverride(main, occurrence),
  };
}

/** Overrides that turn the main's node into the occurrence's, collected over two subtrees of one shape. */
function overridesOf(main: NodeSpec, occurrence: NodeSpec, part: string, mains: ReadonlyMap<string, VariantSpec>, out: OverrideSpec[]): void {
  const override: { -readonly [K in keyof OverrideSpec]?: OverrideSpec[K] } = {};
  // The instance carries its own visibility and opacity; below it they are overrides.
  if (part !== '' && !same(main.visible, occurrence.visible)) override.visible = occurrence.visible ?? true;
  if (part !== '' && !same(main.opacity, occurrence.opacity)) override.opacity = occurrence.opacity ?? { value: 1 };
  if (main.type === 'TEXT' && occurrence.type === 'TEXT') {
    if (main.characters !== occurrence.characters) override.characters = occurrence.characters;
    if (!same(main.fills, occurrence.fills)) override.fills = occurrence.fills;
  }
  if (main.type === 'FRAME' && occurrence.type === 'FRAME') Object.assign(override, surfaceOf(main, occurrence));
  if (main.type === 'SVG' && occurrence.type === 'SVG' && main.svg !== occurrence.svg) {
    const from = paintHexes(main.svg);
    const to = paintHexes(occurrence.svg);
    const recolor = new Map<string, OverrideSpec['recolor'] extends readonly (infer R)[] | undefined ? R : never>();
    from.forEach((hex, at) => {
      const target = to[at];
      if (!target || target === hex || recolor.has(hex)) return;
      const variable = occurrence.colors.find((entry) => entry.hex === target)?.variable;
      recolor.set(hex, { from: hex, to: { rgba: rgbaOfHex(target), ...(variable ? { variable } : {}) } });
    });
    if (recolor.size > 0) override.recolor = [...recolor.values()];
  }
  if (main.type === 'INSTANCE' && occurrence.type === 'INSTANCE') {
    if (main.component !== occurrence.component) {
      // Another variant: swap to it, then its own overrides, relative to its own main, under this path.
      out.push({ part, swap: occurrence.component });
      for (const mine of occurrence.overrides) out.push({ ...mine, part: mine.part === '' ? part : `${part} > ${mine.part}` });
    } else {
      // The same variant: what the occurrence changes from the main's own overrides of it.
      const inner = mains.get(main.component);
      const parts = new Set([...main.overrides, ...occurrence.overrides].map((one) => one.part));
      for (const innerPart of parts) {
        const mine = occurrence.overrides.find((one) => one.part === innerPart);
        const theirs = main.overrides.find((one) => one.part === innerPart);
        if (same(mine, theirs)) continue;
        const path = innerPart === '' ? part : `${part} > ${innerPart}`;
        if (mine) out.push({ ...mine, part: path });
        else if (inner) out.push(resetOf(inner, innerPart, theirs!, path));
      }
    }
  }
  if (Object.keys(override).length > 0) out.push({ part, ...override } as OverrideSpec);
  if (main.type === 'FRAME' && occurrence.type === 'FRAME') {
    main.children.forEach((child, at) => {
      const other = occurrence.children[at];
      if (other) overridesOf(child, other, child.key, mains, out);
    });
  }
}

/** The override that puts a nested layer back to its own main's values. */
function resetOf(variant: VariantSpec, part: string, applied: OverrideSpec, path: string): OverrideSpec {
  const node = part === '' ? variant.root : [...walk(variant.root)].find((one) => one.key === part);
  const reset: { -readonly [K in keyof OverrideSpec]?: OverrideSpec[K] } = { part: path };
  if (!node) return reset as OverrideSpec;
  if (applied.characters !== undefined && node.type === 'TEXT') reset.characters = node.characters;
  if (applied.fills && (node.type === 'TEXT' || node.type === 'FRAME')) reset.fills = node.fills;
  if (applied.strokes && node.type === 'FRAME') reset.strokes = node.strokes;
  if (applied.strokeWeights && node.type === 'FRAME') reset.strokeWeights = node.strokeWeights ?? ZERO;
  if (applied.strokeAlign && node.type === 'FRAME') reset.strokeAlign = node.strokeAlign ?? 'INSIDE';
  if (applied.dash && node.type === 'FRAME') reset.dash = node.dash ?? [];
  if ((applied.effects || applied.effectStyle) && node.type === 'FRAME') {
    if (node.effectStyle) reset.effectStyle = node.effectStyle;
    else reset.effects = node.effects ?? [];
  }
  if (applied.visible !== undefined) reset.visible = node.visible ?? true;
  if (applied.opacity) reset.opacity = node.opacity ?? { value: 1 };
  if (applied.recolor) reset.recolor = applied.recolor.map((one) => ({ from: hexOf(one.to.rgba), to: { rgba: rgbaOfHex(one.from) } }));
  return reset as OverrideSpec;
}

// ---------------------------------------------------------------- the census

/** The order to decide components in: every component after the ones its occurrences contain. */
function dependencyOrder(routes: readonly PlannedRoute[], elements: ReadonlyMap<string, RawElement>, kit: readonly KitEntry[]): KitEntry[] {
  const inside = new Map<KitEntry, Set<KitEntry>>(kit.map((entry) => [entry, new Set()]));
  const visit = (spec: NodeSpec, open: readonly KitEntry[]): void => {
    const entry = entryOf(spec, elements, kit);
    if (entry) for (const outer of open) if (outer !== entry) inside.get(outer)!.add(entry);
    const next = entry ? [...open, entry] : open;
    if (spec.type === 'FRAME') for (const child of spec.children) visit(child, next);
  };
  for (const route of routes) visit(route.frame, []);
  const ordered: KitEntry[] = [];
  const placed = new Set<KitEntry>();
  const place = (entry: KitEntry, path: Set<KitEntry>): void => {
    if (placed.has(entry) || path.has(entry)) return;
    path.add(entry);
    for (const dependency of inside.get(entry) ?? []) place(dependency, path);
    path.delete(entry);
    placed.add(entry);
    ordered.push(entry);
  };
  for (const entry of kit) place(entry, new Set());
  return ordered;
}

/** The text property a main's text layer is exposed as. */
function propertyName(text: TextSpec, rootLocal: string | null, taken: Set<string>): string {
  const local = localOf(text.part);
  let name = 'label';
  if (local && rootLocal && local !== rootLocal && local.startsWith(rootLocal)) name = local.charAt(rootLocal.length).toLowerCase() + local.slice(rootLocal.length + 1);
  else if (local && local !== rootLocal) name = local;
  let unique = name;
  for (let count = 2; taken.has(unique); count += 1) unique = `${name} ${count}`;
  taken.add(unique);
  return unique;
}

/** The main component of a container variant: its surface and padding around one slot. */
function containerMain(occurrence: FrameSpec, facts: FrameFacts | undefined, variantKey: string): FrameSpec {
  const content: Box = facts ? rel(facts.content, occurrence.abs) : [0, 0, occurrence.box[2], occurrence.box[3]];
  const slot: FrameSpec = {
    type: 'FRAME',
    key: `${variantKey}/content`,
    name: 'content',
    box: content,
    abs: content,
    sizing: { h: 'FILL', v: 'FILL' },
    layout: { mode: 'VERTICAL', padding: ZERO, gap: { value: 0 }, primary: 'MIN', counter: 'MIN', strokesIncluded: false, reverseZ: false },
    fills: [],
    strokes: [],
    clips: false,
    children: [],
    slot: true,
  };
  const { absolute, grid, visible, opacity, ...root } = occurrence;
  return {
    ...root,
    key: variantKey,
    box: [0, 0, occurrence.box[2], occurrence.box[3]],
    abs: [0, 0, occurrence.box[2], occurrence.box[3]],
    sizing: { h: 'FIXED', v: 'FIXED' },
    layout: { mode: 'VERTICAL', padding: facts?.padding() ?? ZERO, gap: { value: 0 }, primary: 'MIN', counter: 'MIN', strokesIncluded: facts?.strokesIncluded ?? false, reverseZ: false },
    children: [slot],
  };
}

/**
 * A container occurrence's own content: one frame with its layout, in the
 * slot. The main component holds the container's padding; what the content
 * keeps is only what the measurement adds to it (a first child's margin).
 */
function contentOf(occurrence: FrameSpec, facts: FrameFacts | undefined): FrameSpec {
  const abs = facts?.content ?? occurrence.abs;
  const css = facts?.padding() ?? ZERO;
  const residual = (padding: readonly [Bound, Bound, Bound, Bound]): readonly [Bound, Bound, Bound, Bound] =>
    padding.map((pad, side) => {
      const left = round(pad.value - css[side]!.value);
      return left > 0 ? { value: left } : { value: 0 };
    }) as unknown as readonly [Bound, Bound, Bound, Bound];
  const layout = occurrence.layout.mode === 'NONE' ? occurrence.layout : { ...occurrence.layout, padding: residual(occurrence.layout.padding) };
  return {
    type: 'FRAME',
    key: `${occurrence.key}/content`,
    name: 'content',
    box: [0, 0, abs[2], abs[3]],
    abs,
    sizing: { h: 'FILL', v: 'FILL' },
    layout,
    fills: [],
    strokes: [],
    clips: false,
    children: occurrence.children.map((child) => ({ ...child, box: rel(child.abs, abs) }) as NodeSpec),
  };
}

export function census(routes: readonly PlannedRoute[], elements: ReadonlyMap<string, RawElement>, frames: ReadonlyMap<string, FrameFacts>, kit: readonly KitEntry[]): Census {
  let trees = routes.map((route) => route.frame);
  const components: ComponentSpec[] = [];
  const instances: Record<string, number> = {};
  const reported: Census['frames'] = [];
  const mains = new Map<string, VariantSpec>();

  for (const entry of dependencyOrder(routes, elements, kit)) {
    // The occurrences, outermost first: an occurrence nested in another of the same kind stays a frame.
    const found: Occurrence[] = [];
    trees.forEach((tree, at) => {
      const viewport = routes[at]!.viewport;
      const visit = (spec: NodeSpec): void => {
        if (entryOf(spec, elements, kit) === entry) {
          const root = asRoot(spec);
          if (root) {
            // A container's shape is its surface and padding; its content is each occurrence's own.
            const padding = entry.container ? frames.get(root.key)?.padding().map((pad) => round(pad.value)) : null;
            found.push({ entry, viewport, spec: root, values: valuesOf(entry, root, elements), signature: digest([shapeOf(root, true, false, entry.container ?? false), padding]) });
            return;
          }
        }
        if (spec.type === 'FRAME') spec.children.forEach(visit);
      };
      visit(tree);
    });
    if (found.length === 0) continue;

    // Glyph values, named by how often they print.
    const glyphAxes = entry.axes.filter((axis) => 'glyph' in axis.from).map((axis) => axis.name);
    for (const axis of glyphAxes) {
      const counts = new Map<string, number>();
      for (const occurrence of found) counts.set(occurrence.values[axis]!, (counts.get(occurrence.values[axis]!) ?? 0) + 1);
      const names = new Map([...counts.entries()].sort((a, b) => b[1] - a[1]).map(([value], index) => [value, String(index + 1)]));
      for (const occurrence of found) occurrence.values[axis] = names.get(occurrence.values[axis]!)!;
    }

    // Variants: the axis values, split by viewport only where the viewports draw one variant differently.
    const modal = (list: readonly Occurrence[]): string => {
      const counts = new Map<string, number>();
      for (const occurrence of list) counts.set(occurrence.signature, (counts.get(occurrence.signature) ?? 0) + 1);
      return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
    };
    const byValues = new Map<string, Occurrence[]>();
    for (const occurrence of found) {
      const id = JSON.stringify(occurrence.values);
      byValues.set(id, [...(byValues.get(id) ?? []), occurrence]);
    }
    const splitsByViewport = [...byValues.values()].some((list) => {
      const wide = list.filter((one) => one.viewport === 'wide');
      const narrow = list.filter((one) => one.viewport === 'narrow');
      return wide.length > 0 && narrow.length > 0 && modal(wide) !== modal(narrow);
    });
    const groups = new Map<string, { values: Record<string, string>; list: Occurrence[] }>();
    for (const occurrence of found) {
      const values = splitsByViewport ? { ...occurrence.values, viewport: occurrence.viewport } : occurrence.values;
      const id = JSON.stringify(values);
      const group = groups.get(id) ?? { values, list: [] };
      group.list.push(occurrence);
      groups.set(id, group);
    }

    const componentKey = `kit:${entry.name}`;
    const variants: VariantSpec[] = [];
    const replacements = new Map<string, NodeSpec>();
    const rootLocal = localOf(entry.root);
    const single = groups.size === 1;
    for (const { values, list } of groups.values()) {
      const shape = modal(list);
      const representative = list.find((occurrence) => occurrence.signature === shape)!;
      const variantKey = `${componentKey}:${digest(values)}`;
      const origin: readonly [number, number] = [representative.spec.abs[0], representative.spec.abs[1]];
      let root: FrameSpec | SvgSpec;
      if (entry.container && representative.spec.type === 'FRAME') {
        root = containerMain(shift(representative.spec, origin) as FrameSpec, shiftFacts(frames.get(representative.spec.key), origin), variantKey);
      } else {
        const { absolute, grid, visible, opacity, ...bare } = shift(reKey(representative.spec, representative.spec.key, variantKey), origin) as FrameSpec | SvgSpec;
        root = { ...bare, box: [0, 0, bare.box[2], bare.box[3]] } as FrameSpec | SvgSpec;
      }
      const variant: VariantSpec = { key: variantKey, values: single ? {} : values, root, texts: [] };
      mains.set(variantKey, variant);

      // Instances, and the texts their overrides change.
      const varying = new Set<string>();
      for (const occurrence of list) {
        if (occurrence.signature !== shape) {
          reported.push({ component: entry.name, key: occurrence.spec.key, reason: `its shape differs from the ${entry.name} main component` });
          continue;
        }
        const overrides: OverrideSpec[] = [];
        let slots: InstanceSpec['slots'];
        const main = entry.container ? null : (reKey(representative.spec, representative.spec.key, variantKey) as FrameSpec | SvgSpec);
        if (main) overridesOf(main, occurrence.spec, '', mains, overrides);
        else if (occurrence.spec.type === 'FRAME' && representative.spec.type === 'FRAME') {
          const surface: OverrideSpec = { part: '', ...surfaceOf(representative.spec, occurrence.spec) };
          if (Object.keys(surface).length > 1) overrides.push(surface);
          slots = { [`${variantKey}/content`]: [contentOf(occurrence.spec, frames.get(occurrence.spec.key))] };
        }
        for (const override of overrides) if (override.characters !== undefined && !override.part.includes(' > ')) varying.add(override.part);
        const { spec } = occurrence;
        const instance: InstanceSpec = {
          type: 'INSTANCE',
          key: spec.key,
          name: spec.name,
          box: spec.box,
          abs: spec.abs,
          sizing: spec.type === 'FRAME' ? spec.sizing : { h: 'FIXED', v: 'FIXED' },
          ...(spec.absolute ? { absolute: spec.absolute } : {}),
          ...(spec.grid ? { grid: spec.grid } : {}),
          ...(spec.visible !== undefined ? { visible: spec.visible } : {}),
          ...(spec.opacity ? { opacity: spec.opacity } : {}),
          ...(spec.part ? { part: spec.part } : {}),
          component: variantKey,
          overrides,
          ...(slots ? { slots } : {}),
        };
        replacements.set(spec.key, instance);
        instances[variantKey] = (instances[variantKey] ?? 0) + 1;
      }
      // One variant's text properties; a name two variants share is one property of the set.
      const taken = new Set<string>();
      const texts = [...walk(root)].flatMap((node) => (node.type === 'TEXT' && varying.has(node.key) ? [{ part: node.key, property: propertyName(node, rootLocal, taken), value: node.characters }] : []));
      variants.push({ ...variant, texts });
      mains.set(variantKey, { ...variant, texts });
    }

    trees = trees.map((tree) => mapTree(tree, (node) => replacements.get(node.key)) as FrameSpec);
    const spec: Omit<ComponentSpec, 'hash'> = {
      key: componentKey,
      name: entry.name,
      group: entry.group,
      description: entry.description,
      source: { export: entry.source.symbol, file: `apps/web/${entry.source.file}` },
      variants,
    };
    components.push({ ...spec, hash: digest(spec) });
  }
  return { components, routes: routes.map((route, at) => ({ ...route, frame: trees[at]! })), instances, frames: reported };
}

const shiftFacts = (facts: FrameFacts | undefined, [x, y]: readonly [number, number]): FrameFacts | undefined =>
  facts ? { ...facts, content: [facts.content[0] - x, facts.content[1] - y, facts.content[2], facts.content[3]] } : undefined;
