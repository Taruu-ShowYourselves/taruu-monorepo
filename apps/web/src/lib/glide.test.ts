import { describe, expect, it } from 'vitest';
import { glideBoxOf, glidesTo, glideVars, sameBox } from './glide';

const segment = { offsetLeft: 4, offsetTop: 4, offsetWidth: 96, offsetHeight: 36 };

describe('glide', () => {
  it('reads a segment as its offset box', () => {
    expect(glideBoxOf(segment)).toEqual({ x: 4, y: 4, width: 96, height: 36 });
  });

  it('writes the box as the custom properties the mark is drawn from', () => {
    expect(glideVars({ x: 4, y: 4, width: 96, height: 36 })).toEqual({
      '--glide-x': '4px',
      '--glide-y': '4px',
      '--glide-w': '96px',
      '--glide-h': '36px',
    });
  });

  it('knows a remeasure that found no change', () => {
    expect(sameBox(glideBoxOf(segment), glideBoxOf(segment))).toBe(true);
    expect(sameBox(null, glideBoxOf(segment))).toBe(false);
    expect(sameBox({ x: 4, y: 4, width: 97, height: 36 }, glideBoxOf(segment))).toBe(false);
  });

  it('lands the first placement at once', () => {
    expect(glidesTo(null, glideBoxOf(segment))).toBe(false);
  });

  it('travels along a row', () => {
    expect(glidesTo({ x: 104, y: 4, width: 80, height: 36 }, glideBoxOf(segment))).toBe(true);
  });

  it('lands at once on another row of a wrapped group', () => {
    expect(glidesTo({ x: 4, y: 44, width: 80, height: 36 }, glideBoxOf(segment))).toBe(false);
  });
});
