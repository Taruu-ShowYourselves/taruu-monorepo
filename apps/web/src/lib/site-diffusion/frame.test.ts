import { describe, expect, it } from 'vitest';
import {
  frameSize,
  parseRequests,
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
      { id: 'riso', label, print: { kind: 'separate', cell: 1, keepLuma: 0.9, ranks: [0, 3, 2, 1] } },
      { id: 'odd', label },
    ]);
  });

  it('carries a blend style’s terms only with a texture this client can print', () => {
    const label = { he: 'חימר', en: 'Clay' };
    const terms = { kind: 'blend', keepLuma: 0.15, keepChroma: 0.5, chromaHeadroom: 18 };
    const served = { contract: SITE_DIFFUSION.printContract, textureWidth: 256 };
    const styles = (print: object) => parseStyles({ styles: [{ id: 'clay', label, print }] });
    expect(styles({ ...terms, ...served })[0]?.print).toEqual({ ...terms, texture: { width: 256 } });
    // An older contract, no texture width, a bad share, an unknown kind: the service prints it.
    expect(styles({ ...terms, ...served, contract: 2 })[0]?.print).toBeUndefined();
    expect(styles({ ...terms, contract: SITE_DIFFUSION.printContract })[0]?.print).toBeUndefined();
    expect(styles({ ...terms, ...served, keepChroma: 2 })[0]?.print).toBeUndefined();
    expect(styles({ ...terms, ...served, kind: 'etching' })[0]?.print).toBeUndefined();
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
    const contract = SITE_DIFFUSION.printContract;
    expect(parseStyles(row({ contract, textureWidth: 256 }))[0]?.print?.texture).toEqual({
      width: 256,
    });
    // A contract 2 service's riso still prints here, model-free.
    const older = parseStyles(row({ contract: contract - 1, textureWidth: 256 }))[0]?.print;
    expect(older).toMatchObject({ kind: 'separate', cell: 1 });
    expect(older?.texture).toBeUndefined();
    expect(parseStyles(row({ contract }))[0]?.print?.texture).toBeUndefined();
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
      tone: null,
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

  it('carries a blend texture’s tone, and settles one whose tone is malformed (phase F)', () => {
    const frame = {
      type: 'frame',
      revision: 7,
      latencyMs: 40,
      kind: 'texture',
      contract: SITE_DIFFUSION.printContract,
    };
    expect(textureEventOf({ ...frame, tone: [144, 164, 131] })).toEqual({
      kind: 'texture',
      revision: 7,
      latencyMs: 40,
      tone: [144, 164, 131],
    });
    for (const tone of [[144, 164], [144, 164, 256], [144, 164.5, 131], '144,164,131', null])
      expect(textureEventOf({ ...frame, tone })).toEqual({
        kind: 'settled',
        revision: 7,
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

describe('parseRequests', () => {
  it('reads what a restyle request may carry', () => {
    expect(
      parseRequests({
        styles: [],
        requests: { maxHeaderBytes: 65_895, maxMapBoxes: 1024, marks: true },
      })
    ).toEqual({ maxHeaderBytes: 65_895, maxMapBoxes: 1024, marks: true });
  });

  it('answers null for a service that says nothing, or nonsense', () => {
    expect(parseRequests({ styles: [] })).toBeNull();
    expect(parseRequests({ requests: { maxHeaderBytes: -1, maxMapBoxes: 1024 } })).toBeNull();
    expect(parseRequests(null)).toBeNull();
  });
});
