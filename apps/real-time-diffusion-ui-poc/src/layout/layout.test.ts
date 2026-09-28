import { loadYoga, type Yoga } from 'yoga-layout/load';
import { beforeAll, describe, expect, it } from 'vitest';
import { tableMeasurer } from '../text';
import { find } from './box';
import type { BoxElement, TextElement } from './element';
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
