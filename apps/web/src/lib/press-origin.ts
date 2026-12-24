/**
 * Where a press lands in the box it pressed (docs/UI_DELIGHT.md §5.1, M05):
 * a fill or a menu grows from there, not from an arbitrary centre. Physical
 * coordinates on both sides, so right-to-left pages need no flip; a ratio of
 * the box, so a scaled box (the press scale, a scene's zoom) gives the same
 * answer as its layout box.
 */

export interface PressOrigin {
  /** Across the box from its left edge, 0-100. */
  readonly x: number;
  /** Down the box from its top edge, 0-100. */
  readonly y: number;
}

export interface PressBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface PressPoint {
  readonly clientX: number;
  readonly clientY: number;
}

/** A press with no point (a key, an assistive click) grows from the middle. */
export const CENTRE: PressOrigin = { x: 50, y: 50 };

const share = (offset: number, length: number): number =>
  length > 0 ? Math.min(100, Math.max(0, (offset / length) * 100)) : 50;

/** The press's place in the box, clamped to it; `null` = no pointer, the centre. */
export function pressOrigin(box: PressBox, point: PressPoint | null): PressOrigin {
  if (point === null) return CENTRE;
  return {
    x: share(point.clientX - box.left, box.width),
    y: share(point.clientY - box.top, box.height),
  };
}

/** The origin as the custom properties a stylesheet reads (`--press-x`, `--press-y`). */
export const pressOriginVars = (origin: PressOrigin): Readonly<Record<string, string>> => ({
  '--press-x': `${origin.x}%`,
  '--press-y': `${origin.y}%`,
});

/**
 * Writes a press's origin on the element pressed, before the state it
 * answers renders: call it on pointer-down with the pointer, and on a click
 * with no pointer (`detail === 0`: a key or an assistive press) with `null`.
 */
export function markPressOrigin(element: HTMLElement, point: PressPoint | null): void {
  const vars = pressOriginVars(pressOrigin(element.getBoundingClientRect(), point));
  for (const [name, value] of Object.entries(vars)) element.style.setProperty(name, value);
}
