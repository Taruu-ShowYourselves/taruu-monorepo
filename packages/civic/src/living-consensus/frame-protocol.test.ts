import { describe, expect, it } from 'vitest';
import { packMessage, unpackMessage } from './frame-protocol';

const toBuffer = (bytes: Uint8Array) =>
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

describe('frame protocol', () => {
  it('round-trips a header and its image bytes', () => {
    const packed = packMessage(
      { type: 'frame', revision: 4, latencyMs: 110 },
      new Uint8Array([1, 2, 3])
    );
    const message = unpackMessage(toBuffer(packed));
    expect(message?.header).toEqual({
      type: 'frame',
      revision: 4,
      latencyMs: 110,
    });
    expect([...(message?.payload ?? [])]).toEqual([1, 2, 3]);
  });

  it('matches the service layout: big-endian length, then JSON', () => {
    const packed = packMessage({ a: 1 }, new Uint8Array());
    expect([...packed.slice(0, 4)]).toEqual([0, 0, 0, 7]);
    expect(new TextDecoder().decode(packed.slice(4))).toBe('{"a":1}');
  });

  it('reads a dropped notice', () => {
    const packed = packMessage({ type: 'dropped', revision: 9 }, new Uint8Array());
    expect(unpackMessage(toBuffer(packed))?.header).toEqual({
      type: 'dropped',
      revision: 9,
    });
  });

  it('refuses truncated, lying or unknown messages', () => {
    expect(unpackMessage(new ArrayBuffer(2))).toBeNull();
    expect(unpackMessage(toBuffer(new Uint8Array([0, 0, 0, 99, 123])))).toBeNull();
    expect(unpackMessage(toBuffer(packMessage({ type: 'other' }, new Uint8Array())))).toBeNull();
  });
});
