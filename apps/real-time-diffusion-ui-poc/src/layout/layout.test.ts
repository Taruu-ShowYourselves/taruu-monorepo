import { loadYoga, type Yoga } from 'yoga-layout/load';
import { beforeAll, describe, expect, it } from 'vitest';
import { tableMeasurer } from '../text';
import { find } from './box';
import type { BoxElement, Edges, TextElement } from './element';
import { layout } from './layout';

let yoga: Yoga;
beforeAll(async () => {
  yoga = await loadYoga();
});

const measurer = tableMeasurer({
  advance: (cp) => (cp === 0x20 ? 0.25 : 0.5),
  metrics: { ascent: 0.8, descent: 0.2 },
});
const font = { family: 'Heebo', weight: 400, sizePx: 10 };
const text = (value: string, id?: string): TextElement => ({
  kind: 'text',
  ...(id !== undefined ? { id } : {}),
  style: {},
  runs: [{ text: value, font, key: 'body' }],
  lineHeight: 15,
});

describe('layout', () => {
  it('stacks a column and sizes text by its lines', () => {
    const root: BoxElement = {
      kind: 'box',
      style: { flow: 'column', gap: 10, padding: 5 },
      children: [text('aaaa bbbb', 'a'), text('cccc', 'b')],
    };
    const laid = layout(root, { width: 100, direction: 'rtl' }, yoga, measurer);
    expect(laid.rect).toEqual({ x: 0, y: 0, width: 100, height: 5 + 15 + 10 + 15 + 5 });
    expect(find(laid, 'b')!.rect.y).toBe(5 + 15 + 10);
    expect(find(laid, 'a')!.lines).toHaveLength(1);
  });

  it('wraps text at the width it is given', () => {
    const root: BoxElement = { kind: 'box', style: {}, children: [text('aaaa bbbb cccc', 'p')] };
    const laid = layout(root, { width: 45, direction: 'ltr' }, yoga, measurer);
    expect(find(laid, 'p')!.lines).toHaveLength(2);
    expect(find(laid, 'p')!.rect.height).toBe(30);
  });

  it('lays a row out from the right under RTL', () => {
    const root: BoxElement = {
      kind: 'box',
      style: { flow: 'row', gap: 10 },
      children: [
        { kind: 'box', id: 'first', style: { width: 30, height: 10 }, children: [] },
        { kind: 'box', id: 'second', style: { width: 30, height: 10 }, children: [] },
      ],
    };
    const laid = layout(root, { width: 100, direction: 'rtl' }, yoga, measurer);
    expect(find(laid, 'first')!.rect.x).toBe(70);
    expect(find(laid, 'second')!.rect.x).toBe(30);
  });

  it('places a scaled box as CSS scales one about its origin, its contents with it', () => {
    // Drawn at 1.2: 120 x 60, held by its left and bottom edges, scaled about its top right.
    const scaled = (inset: Edges): BoxElement => ({
      kind: 'box',
      style: { width: 400, height: 300 },
      children: [
        {
          kind: 'box',
          id: 'card',
          style: {
            position: 'absolute',
            inset,
            width: 120,
            height: 60,
            padding: 6,
            scaled: { by: 1.2, origin: { x: 1, y: 0 } },
          },
          children: [{ kind: 'box', id: 'inside', style: { width: 12, height: 12 }, children: [] }],
        },
      ],
    });
    // Unscaled 100 x 50 at left 10, top 300 - 20 - 50: its right (110) and top (230) hold.
    const held = layout(
      scaled({ left: 10, bottom: 20 }),
      { width: 400, direction: 'ltr' },
      yoga,
      measurer
    );
    expect(find(held, 'card')!.rect).toEqual({ x: -10, y: 230, width: 120, height: 60 });
    expect(find(held, 'inside')!.rect).toMatchObject({ x: -4, y: 236 });
    // `end` is the left under RTL: the same box.
    const rtl = layout(
      scaled({ end: 10, bottom: 20 }),
      { width: 400, direction: 'rtl' },
      yoga,
      measurer
    );
    expect(find(rtl, 'card')!.rect).toEqual({ x: -10, y: 230, width: 120, height: 60 });
    // Held by the origin's own corner, it stays where its insets put it.
    const corner = layout(
      scaled({ start: 10, top: 20 }),
      { width: 400, direction: 'rtl' },
      yoga,
      measurer
    );
    expect(find(corner, 'card')!.rect).toEqual({
      x: 400 - 10 - 120,
      y: 20,
      width: 120,
      height: 60,
    });
  });

  it('honours start padding by direction', () => {
    const root: BoxElement = {
      kind: 'box',
      style: { padding: { start: 20 } },
      children: [{ kind: 'box', id: 'child', style: { height: 10 }, children: [] }],
    };
    const rtl = layout(root, { width: 100, direction: 'rtl' }, yoga, measurer);
    const ltr = layout(root, { width: 100, direction: 'ltr' }, yoga, measurer);
    expect(find(rtl, 'child')!.rect).toMatchObject({ x: 0, width: 80 });
    expect(find(ltr, 'child')!.rect).toMatchObject({ x: 20, width: 80 });
  });
});
