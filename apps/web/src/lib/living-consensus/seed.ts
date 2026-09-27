/**
 * Deterministic seeds. Same string in, same number out, on every platform -
 * the whole of the canvas's spatial memory rests on this.
 */

/** FNV-1a, 32-bit. */
export function hash32(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** A value in [0, 1) derived from a string. */
export function unitHash(input: string): number {
  return hash32(input) / 0x1_0000_0000;
}

/** mulberry32: a seeded generator of values in [0, 1). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 0x1_0000_0000;
  };
}
