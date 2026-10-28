/**
 * The component census (docs/FIGMA_PRINT.md §7) on planned trees built by
 * hand: which occurrences become instances, of which variant, and the
 * overrides that turn each main into its occurrence.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { KitEntry } from '../kit.mts';
import { census, type PlannedRoute } from './components.mts';
import type { RawElement } from './raw.mts';
import type { Box, EffectSpec, FrameSpec, InstanceSpec, NodeSpec, TextSpec } from './schema.mts';

const FIXED = { h: 'FIXED', v: 'FIXED' } as const;
const SHADOW: EffectSpec = { type: 'DROP_SHADOW', color: { rgba: [0, 0, 0, 0.25] }, offset: [0, 2], radius: 8, spread: 0 };

const frame = (key: string, box: Box, children: NodeSpec[] = [], extra: Partial<FrameSpec> = {}): FrameSpec => ({
  type: 'FRAME',
  key,
  name: key.split('/').pop()!,
  box,
  abs: box,
  sizing: FIXED,
  layout: { mode: 'NONE' },
  fills: [],
  strokes: [],
  clips: false,
  children,
  ...extra,
});

const text = (key: string, box: Box, characters: string): TextSpec => ({
  type: 'TEXT',
  key,
  name: key.split('/').pop()!,
  box,
  abs: box,
  sizing: FIXED,
  characters,
  style: 'type|Assistant|400|n|16|24|0||',
  fills: [],
  align: 'RIGHT',
  resize: 'NONE',
  lines: 1,
});

/** A subtree with each child's box made relative to its parent, as the planner writes it; built with page boxes. */
function relative(spec: NodeSpec, parent: Box = [0, 0, 0, 0]): NodeSpec {
  const box: Box = [spec.abs[0] - parent[0], spec.abs[1] - parent[1], spec.abs[2], spec.abs[3]];
  return spec.type === 'FRAME' ? { ...spec, box, children: spec.children.map((child) => relative(child, spec.abs)) } : { ...spec, box };
}

/** A route of one page frame, and the elements that name each layer's CSS-module part. */
function routeOf(children: NodeSpec[], parts: Readonly<Record<string, string>>): { routes: PlannedRoute[]; elements: Map<string, RawElement> } {
  const elements = new Map<string, RawElement>(
    Object.entries(parts).map(([key, part]) => {
      const [module, local] = part.split('.');
      return [key, { id: key, parent: null, index: 0, at: 0, tag: 'div', cls: [`${module}_${local}__abcde`], data: {}, attrs: {}, box: [0, 0, 0, 0] }];
    })
  );
  return { routes: [{ key: 'r|wide', viewport: 'wide', frame: relative(frame('r', [0, 0, 1000, 1000], children)) as FrameSpec }], elements };
}

const entry = (name: string, root: string, extra: Partial<KitEntry> = {}): KitEntry => ({ name, group: 'molecule', description: name, source: { file: 'x.tsx', symbol: name, kind: 'export' }, root, axes: [], ...extra });

const instances = (spec: NodeSpec): InstanceSpec[] => (spec.type === 'INSTANCE' ? [spec] : spec.type === 'FRAME' ? spec.children.flatMap(instances) : []);

describe('shape', () => {
  it('leaves effects to an override: a card without the shadow is an instance that removes it', () => {
    const card = (key: string, x: number, shadow: boolean): FrameSpec => frame(key, [x, 0, 100, 50], [text(`${key}/title`, [x + 10, 10, 80, 24], 'כותרת')], shadow ? { effects: [SHADOW] } : {});
    const { routes, elements } = routeOf([card('r/a', 0, true), card('r/b', 200, true), card('r/c', 400, false)], { 'r/a': 'Kit.card', 'r/b': 'Kit.card', 'r/c': 'Kit.card' });
    const kit = census(routes, elements, new Map(), [entry('Card', 'Kit.card')]);
    assert.deepEqual(kit.frames, []);
    const placed = instances(kit.routes[0]!.frame);
    assert.equal(placed.length, 3);
    assert.deepEqual(placed.find((one) => one.key === 'r/c')?.overrides, [{ part: '', effects: [] }]);
  });
});

describe('containers', () => {
  it('hold the length an occurrence hugs, as the main only fills its slot', () => {
    const column = { mode: 'VERTICAL', padding: [{ value: 8 }, { value: 8 }, { value: 8 }, { value: 8 }], gap: { value: 0 }, primary: 'MIN', counter: 'MIN', strokesIncluded: false, reverseZ: false } as const;
    const tile = (key: string, x: number, lines: number): FrameSpec =>
      frame(key, [x, 0, 200, 16 + lines * 24], [text(`${key}/body`, [x + 8, 8, 184, lines * 24], 'שורה')], { layout: column, sizing: { h: 'FILL', v: 'HUG' } });
    const { routes, elements } = routeOf([tile('r/a', 0, 1), tile('r/b', 300, 3)], { 'r/a': 'Kit.tile', 'r/b': 'Kit.tile' });
    const kit = census(routes, elements, new Map(), [entry('Tile', 'Kit.tile', { container: true })]);
    assert.deepEqual(
      instances(kit.routes[0]!.frame).map((one) => [one.key, one.sizing.h, one.sizing.v, one.box[3]]),
      [
        ['r/a', 'FILL', 'FIXED', 40],
        ['r/b', 'FILL', 'FIXED', 88],
      ]
    );
  });
});

describe('derived variants', () => {
  it('split a group whose shapes one part tells apart, named after the part', () => {
    const pill = (key: string, x: number, live: boolean): FrameSpec =>
      frame(key, [x, 0, 80, 30], [text(`${key}/label`, [x + 10, 3, 40, 24], 'דף'), ...(live ? [frame(`${key}/dot`, [x + 60, 11, 8, 8])] : [])]);
    const parts = { 'r/a': 'Kit.pill', 'r/b': 'Kit.pill', 'r/c': 'Kit.pill', 'r/c/dot': 'Kit.dot' };
    const { routes, elements } = routeOf([pill('r/a', 0, false), pill('r/b', 100, false), pill('r/c', 200, true)], parts);
    const kit = census(routes, elements, new Map(), [entry('Pill', 'Kit.pill')]);
    assert.deepEqual(kit.frames, []);
    assert.deepEqual(kit.derived, { Pill: 'dot' });
    assert.deepEqual(
      kit.components[0]!.variants.map((variant) => variant.values).sort((a, b) => String(a['dot']).localeCompare(String(b['dot']))),
      [{ dot: 'false' }, { dot: 'true' }]
    );
  });

  it('name shapes no part tells apart by their signature, and keep a frame past the bound', () => {
    // Five rows, each its own padding: four shapes print as variants, the fifth stays a frame.
    const row = (key: string, y: number, pad: number): FrameSpec =>
      frame(key, [0, y, 300, 40], [text(`${key}/label`, [pad, y + 8, 100, 24], 'שורה')], {
        layout: { mode: 'HORIZONTAL', padding: [{ value: 8 }, { value: pad }, { value: 8 }, { value: pad }], gap: { value: 0 }, primary: 'MAX', counter: 'MIN', strokesIncluded: false, reverseZ: false },
      });
    const keys = ['r/a', 'r/b', 'r/c', 'r/d', 'r/e'];
    const { routes, elements } = routeOf(
      keys.map((key, at) => row(key, at * 50, 10 + at * 2)),
      Object.fromEntries(keys.map((key) => [key, 'Kit.row']))
    );
    const kit = census(routes, elements, new Map(), [entry('Row', 'Kit.row')]);
    assert.deepEqual(kit.derived, { Row: 'form' });
    assert.equal(kit.components[0]!.variants.length, 4);
    assert.ok(kit.components[0]!.variants.every((variant) => /^[0-9a-f]{6}$/.test(variant.values['form'] ?? '')));
    assert.equal(kit.frames.length, 1);
  });
});

describe('nested overrides', () => {
  it('undo a swap the main’s nested instance carries, where the occurrence shows the default', () => {
    // A glyph in two shapes, an atom holding one, and a molecule holding an atom. The atom's main shows a star; the
    // molecule's main is built from an occurrence whose atom shows a dot, so it carries that swap.
    const glyph = (key: string, x: number): FrameSpec => frame(key, [x, 5, 10, 10]);
    const atom = (key: string, x: number): FrameSpec => frame(key, [x, 0, 60, 20], [glyph(`${key}/glyph`, x + 5)]);
    const molecule = (key: string, x: number): FrameSpec => frame(key, [x, 0, 100, 30], [atom(`${key}/atom`, x + 20)]);
    const shapes: Record<string, string> = { 'r/z/glyph': 'star', 'r/a/atom/glyph': 'dot', 'r/b/atom/glyph': 'dot', 'r/c/atom/glyph': 'star' };
    const parts: Record<string, string> = { 'r/z': 'Kit.atom', ...Object.fromEntries(Object.keys(shapes).map((key) => [key, 'Kit.glyph'])) };
    for (const key of ['r/a', 'r/b', 'r/c']) Object.assign(parts, { [key]: 'Kit.molecule', [`${key}/atom`]: 'Kit.atom' });
    const { routes, elements } = routeOf([atom('r/z', 600), molecule('r/a', 0), molecule('r/b', 200), molecule('r/c', 400)], parts);
    for (const [key, shape] of Object.entries(shapes)) elements.set(key, { ...elements.get(key)!, data: { shape } });
    const kit = census(routes, elements, new Map(), [
      entry('Glyph', 'Kit.glyph', { axes: [{ name: 'shape', from: { data: 'shape' }, fallback: 'star' }] }),
      entry('Atom', 'Kit.atom'),
      entry('Molecule', 'Kit.molecule'),
    ]);
    assert.deepEqual(kit.frames, []);
    const star = kit.components.find((component) => component.name === 'Glyph')!.variants.find((variant) => variant.values['shape'] === 'star')!;
    const plain = instances(kit.routes[0]!.frame).find((one) => one.key === 'r/c')!;
    assert.equal(plain.overrides.length, 1, JSON.stringify(plain.overrides));
    assert.equal(plain.overrides[0]!.swap, star.key);
    assert.match(plain.overrides[0]!.part, / > /);
  });
});
