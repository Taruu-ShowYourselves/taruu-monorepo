/**
 * The riso screen (docs/SITE_DIFFUSION.md §3a). The service defines it - its
 * `screen_ranks` - and publishes the ranks with the style; the client only
 * turns them into thresholds, never recomputes them (another maths library
 * breaks the spot function's ties differently). Threshold = (rank + 1/2) / T²
 * in float32, T = 2·cell: exactly the service's `screen_tile`.
 */

/** The tile, row-major T × T; null when `ranks` is not a permutation of the tile. */
export function tileOf(ranks: readonly number[], cell: number): Float32Array | null {
  const period = 2 * cell;
  const size = period * period;
  if (!Number.isInteger(cell) || cell < 1 || ranks.length !== size) return null;
  const seen = new Uint8Array(size);
  const tile = new Float32Array(size);
  for (let index = 0; index < size; index += 1) {
    const rank = ranks[index] ?? -1;
    if (!Number.isInteger(rank) || rank < 0 || rank >= size || seen[rank]) return null;
    seen[rank] = 1;
    tile[index] = (rank + 0.5) / size;
  }
  return tile;
}
