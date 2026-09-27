import { describe, expect, it } from 'vitest';
import { frameSize, parseStyles, stylesUrlOf } from './frame';
import { SITE_DIFFUSION } from './params';

describe('frameSize', () => {
  it('sends a display-sized capture as it is', () => {
    expect(frameSize({ width: 1544, height: 712 })).toEqual({ width: 1544, height: 712 });
  });

  it('brings a high-density capture down to the width cap, aspect kept', () => {
    const size = frameSize({ width: 3088, height: 1424 });
    expect(size.width).toBe(SITE_DIFFUSION.frameMaxWidth);
    expect(Math.abs(size.height / size.width - 1424 / 3088)).toBeLessThan(0.002);
  });

  it('keeps a tall capture within the service limit', () => {
    const size = frameSize({ width: 800, height: 5000 });
    expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(SITE_DIFFUSION.frameMaxSide);
  });

  it('is empty for an empty capture', () => {
    expect(frameSize({ width: 0, height: 0 })).toEqual({ width: 0, height: 0 });
  });
});

describe('stylesUrlOf', () => {
  it('maps the socket to its styles endpoint', () => {
    expect(stylesUrlOf('ws://127.0.0.1:8790/ws')).toBe('http://127.0.0.1:8790/styles');
    expect(stylesUrlOf('wss://render.example.org/ws?x=1')).toBe(
      'https://render.example.org/styles'
    );
    expect(stylesUrlOf('not a url')).toBeNull();
  });
});

describe('parseStyles', () => {
  it('keeps well-formed rows only', () => {
    expect(
      parseStyles({
        styles: [
          { id: 'press', label: { he: 'עיתון', en: 'Press' } },
          { id: 'bad' },
          { id: 3, label: { he: 'x', en: 'y' } },
        ],
      })
    ).toEqual([{ id: 'press', label: { he: 'עיתון', en: 'Press' } }]);
    expect(parseStyles(null)).toEqual([]);
    expect(parseStyles({ styles: 'x' })).toEqual([]);
  });

  it('carries a separated style’s print row, and drops a malformed one', () => {
    const label = { he: 'ריסו', en: 'Riso' };
    expect(
      parseStyles({
        styles: [
          { id: 'riso', label, print: { cell: 1, keepLuma: 0.9, ranks: [0, 3, 2, 1] } },
          { id: 'odd', label, print: { cell: -1, keepLuma: 0.9, ranks: [] } },
        ],
      })
    ).toEqual([
      { id: 'riso', label, print: { cell: 1, keepLuma: 0.9, ranks: [0, 3, 2, 1] } },
      { id: 'odd', label },
    ]);
  });
});
