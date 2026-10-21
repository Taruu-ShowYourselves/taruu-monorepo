/**
 * A carousel's snaps, as Embla reports them (each a scroll progress from 0
 * to 1). Pure: the track's geometry in, an index out.
 */

/**
 * The snap nearest what is painted now, `progress` being where the track
 * stands. On a loop the distance is taken the short way round the ring.
 */
export function nearestSnap(snaps: readonly number[], progress: number, loop: boolean): number {
  let nearest = 0;
  let best = Number.POSITIVE_INFINITY;
  snaps.forEach((snap, index) => {
    const gap = Math.abs(snap - progress);
    const distance = loop ? Math.min(gap, 1 - gap) : gap;
    if (distance < best) {
      best = distance;
      nearest = index;
    }
  });
  return nearest;
}
