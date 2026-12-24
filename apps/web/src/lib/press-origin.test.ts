import { describe, expect, it } from 'vitest';
import { CENTRE, pressOrigin, pressOriginVars } from './press-origin';

const box = { left: 100, top: 40, width: 200, height: 50 };

describe('pressOrigin', () => {
  it('places a press as a share of the box', () => {
    expect(pressOrigin(box, { clientX: 150, clientY: 65 })).toEqual({ x: 25, y: 50 });
  });

  it('grows from the middle when no pointer pressed', () => {
    expect(pressOrigin(box, null)).toBe(CENTRE);
  });

  it('clamps a press that lands past the box (a scaled or moving box)', () => {
    expect(pressOrigin(box, { clientX: 20, clientY: 400 })).toEqual({ x: 0, y: 100 });
  });

  it('reads a box with no size as its middle', () => {
    expect(pressOrigin({ left: 0, top: 0, width: 0, height: 0 }, { clientX: 3, clientY: 3 })).toEqual(
      { x: 50, y: 50 }
    );
  });

  it('writes the custom properties a stylesheet reads', () => {
    expect(pressOriginVars({ x: 12.5, y: 80 })).toEqual({ '--press-x': '12.5%', '--press-y': '80%' });
  });
});
