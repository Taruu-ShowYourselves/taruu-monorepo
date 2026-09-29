import { describe, expect, it } from 'vitest';
import { drawOrder, type Shown } from './present';

const frame = (layer: number, stack: number, covers = stack > 0): Shown => ({
  held: { layer },
  rect: { x: 0, y: 0, width: 10, height: 10 },
  clip: { top: 0, bottom: 10 },
  weight: 1,
  covers,
  stack,
});

describe('the draw order', () => {
  it('reads the highest stack first, whatever order the keyframes arrived in', () => {
    const order = drawOrder([frame(0, 0), frame(1, 2), frame(2, 1), frame(3, 0), frame(4, 2)]);
    expect(order.map(({ held }) => held.layer)).toEqual([1, 4, 2, 0, 3]);
  });

  it('keeps the order given within a stack: a predecessor before the successor over it', () => {
    const order = drawOrder([frame(5, 1), frame(6, 1)]);
    expect(order.map(({ held }) => held.layer)).toEqual([5, 6]);
  });
});
