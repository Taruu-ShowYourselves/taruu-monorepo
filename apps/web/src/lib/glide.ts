/**
 * The glide (docs/UI_DELIGHT.md §5.2, W04): a segmented control's chosen
 * mark is one shape that travels between segments, not a fill that blinks
 * from one to the next.
 *
 * Coordinates are a segment's offset box, physical, from its group's padding
 * edge: the group is the segments' offset parent, and the mark is placed at
 * the group's physical top-left and translated by the box. Right-to-left
 * pages need no flip. A transform on a shared ancestor scales mark and
 * segments together; a transform on one segment is not part of its offset box
 * and is not followed.
 */

export interface GlideBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface OffsetBox {
  readonly offsetLeft: number;
  readonly offsetTop: number;
  readonly offsetWidth: number;
  readonly offsetHeight: number;
}

export const glideBoxOf = (segment: OffsetBox): GlideBox => ({
  x: segment.offsetLeft,
  y: segment.offsetTop,
  width: segment.offsetWidth,
  height: segment.offsetHeight,
});

/** The custom properties the group's stylesheet draws its mark from. */
export const glideVars = (box: GlideBox): Readonly<Record<string, string>> => ({
  '--glide-x': `${box.x}px`,
  '--glide-y': `${box.y}px`,
  '--glide-w': `${box.width}px`,
  '--glide-h': `${box.height}px`,
});

/** Whether two placements are the same box: a remeasure that finds no change does nothing. */
export const sameBox = (a: GlideBox | null, b: GlideBox): boolean =>
  a !== null && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

/**
 * Whether the mark travels to `next` or lands there at once: it travels
 * along a row; a first placement, or a move to another row of a wrapped
 * group (a diagonal across unrelated segments), lands at once.
 */
export const glidesTo = (previous: GlideBox | null, next: GlideBox): boolean =>
  previous !== null && previous.y === next.y;
