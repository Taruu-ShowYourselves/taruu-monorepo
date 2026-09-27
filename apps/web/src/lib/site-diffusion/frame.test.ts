import { describe, expect, it } from 'vitest';
import {
  frameSize,
  parseStyles,
  stylesUrlOf,
  textureEventOf,
  textureRequestOf,
  textureSize,
} from './frame';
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

describe('texture terms', () => {
  const label = { he: 'ריסו', en: 'Riso' };
  const row = (extra: object) => ({
    styles: [
      { id: 'riso', label, print: { cell: 1, keepLuma: 0.9, ranks: [0, 3, 2, 1], ...extra } },
    ],
  });

  it('asks for a texture only under the contract this client prints', () => {
    expect(parseStyles(row({ contract: 2, textureWidth: 256 }))[0]?.print?.texture).toEqual({
      width: 256,
    });
    expect(parseStyles(row({ contract: 3, textureWidth: 256 }))[0]?.print?.texture).toBeUndefined();
    expect(parseStyles(row({ contract: 2 }))[0]?.print?.texture).toBeUndefined();
    expect(parseStyles(row({}))[0]?.print?.texture).toBeUndefined();
  });

  it('sizes the texture frame to the width, aspect kept', () => {
    expect(textureSize({ width: 1600, height: 900 }, 256)).toEqual({ width: 256, height: 144 });
    expect(textureSize({ width: 0, height: 900 }, 256)).toEqual({ width: 0, height: 0 });
  });
});

describe('texture wire', () => {
  it('names the contract a texture is printed under', () => {
    expect(textureRequestOf(7, 'riso', 0.25)).toEqual({
      type: 'texture',
      revision: 7,
      style: 'riso',
      phase: 0.25,
      contract: SITE_DIFFUSION.printContract,
    });
  });

  it('takes a texture only under this contract', () => {
    const frame = { type: 'frame', revision: 4, latencyMs: 52.5, kind: 'texture' };
    expect(textureEventOf({ ...frame, contract: SITE_DIFFUSION.printContract })).toEqual({
      kind: 'texture',
      revision: 4,
      latencyMs: 52.5,
    });
    expect(textureEventOf({ ...frame, contract: SITE_DIFFUSION.printContract + 1 })).toEqual({
      kind: 'settled',
      revision: 4,
    });
    expect(textureEventOf({ type: 'frame', revision: 4, latencyMs: 52.5 })).toEqual({
      kind: 'settled',
      revision: 4,
    });
  });

  it('settles dropped and failed requests, and stops on a refused shape', () => {
    expect(textureEventOf({ type: 'dropped', revision: 3 })).toEqual({
      kind: 'settled',
      revision: 3,
    });
    expect(textureEventOf({ type: 'error', reason: 'render', revision: 5 })).toEqual({
      kind: 'settled',
      revision: 5,
    });
    expect(textureEventOf({ type: 'error', reason: 'print contract 2 is served' })).toEqual({
      kind: 'refused',
    });
    expect(textureEventOf({ type: 'frame' })).toEqual({ kind: 'ignored' });
    expect(textureEventOf(null)).toEqual({ kind: 'ignored' });
  });
});
