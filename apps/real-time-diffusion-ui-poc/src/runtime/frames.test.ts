import { describe, expect, it } from 'vitest';
import { planFrames, wanted, type SectionSpan } from './frames';

const size = { width: 1536, height: 960 };
const sections: SectionSpan[] = [
  { id: 'opening', y: 0, height: 1200, digest: 'a', surface: 'paper' },
  { id: 'desk', y: 1203, height: 2497, digest: 'b', surface: 'paper' },
  { id: 'colophon', y: 3700, height: 300, digest: 'c', surface: 'paper-2' },
];

describe('the frame plan', () => {
  it('gives every section whole frames of its own, clipped to its rows', () => {
    const frames = planFrames(sections, size, 'he', 8);
    expect(frames.map((f) => f.section)).toEqual([
      'opening',
      'opening',
      'desk',
      'desk',
      'desk',
      'colophon',
    ]);
    const [, second, third] = frames;
    expect(second!.rect).toEqual({ x: 0, y: 960, width: 1536, height: 960 });
    expect(second!.clip).toEqual({ top: 960, bottom: 1200 });
    // The desk starts off the grid: its frame's origin snaps down to it, its clip does not.
    expect(third!.rect.y).toBe(1200);
    expect(third!.clip).toEqual({ top: 1203, bottom: 2160 });
  });

  it('keys a frame by its section, place, size, grid offset, material, digest and salt', () => {
    const [frame] = planFrames(sections, size, 'he', 8);
    expect(frame!.key).toBe('opening#0@1536x960+0:paper:a:he');
    const [other] = planFrames([{ ...sections[0]!, digest: 'z' }], size, 'he', 8);
    expect(other!.key).not.toBe(frame!.key);
    // The same section three rows lower is another sketch, though on the same grid row.
    const [lower] = planFrames([{ ...sections[0]!, y: 3 }], size, 'he', 8);
    expect(lower!.key).toBe('opening#0@1536x960+3:paper:a:he');
  });

  it('asks for the frames under the viewport first, then ahead, then behind', () => {
    const frames = planFrames(sections, size, 'he', 8);
    const order = wanted(frames, 1500, 960, 1).map((f) => `${f.section}#${f.index}`);
    expect(order.slice(0, 2)).toEqual(['desk#0', 'desk#1']);
    expect(order[2]).toBe('desk#2');
    expect(order[order.length - 1]).toBe('opening#0');
  });
});
