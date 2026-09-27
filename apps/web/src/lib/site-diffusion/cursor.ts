/**
 * The ink cursor's motion (docs/SITE_DIFFUSION.md, Cursor): pure, time-stepped,
 * no DOM. The component feeds it the pointer, the element under it and the
 * clock; it answers where every mark is.
 */

/** One table: every size, rate and duration the ink cursor uses. */
export const CURSOR = {
  /** The ink cursor's dot, px radius; its image is twice this plus the stroke, square. */
  dotRadiusPx: 3.5,
  /** Resting ring around the dot, px radius. */
  ringRadiusPx: 14,
  /** The ring's spring, rad/s: critically damped, so it trails and never overshoots. */
  ringOmega: 26,
  /** Crop-mark arm length and the gap they keep from the element's box, px. */
  markArmPx: 9,
  markGapPx: 5,
  /** How far the marks close in while the pointer is pressed (fraction of the gap). */
  pressTighten: 1,
  /** Mark and ring stroke, px. */
  strokePx: 1.5,
  /** Ink splash on click: how far it spreads and how long it takes. */
  splashRadiusPx: 34,
  splashMs: 460,
  /** Longest frame step the spring integrates at once (tab switch, stall). */
  maxStepS: 1 / 20,
  /** Below this distance and speed the ring is at rest, px and px/s. */
  restPx: 0.25,
  restSpeed: 2,
} as const;

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** A box in viewport px: the ring at rest is a box too, so one morph serves both. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Spring {
  readonly position: number;
  readonly velocity: number;
}

/**
 * One exact step of a critically damped spring toward `target` - stable at
 * any frame time, so a slow frame never makes the ring overshoot.
 */
export function springStep(state: Spring, target: number, omega: number, dt: number): Spring {
  const offset = state.position - target;
  const decay = Math.exp(-omega * dt);
  const slope = state.velocity + omega * offset;
  return {
    position: target + (offset + slope * dt) * decay,
    velocity: (slope - omega * (offset + slope * dt)) * decay,
  };
}

/** The four sides of a box as springs, stepped together toward `target`. */
export interface BoxSpring {
  readonly left: Spring;
  readonly top: Spring;
  readonly right: Spring;
  readonly bottom: Spring;
}

const still = (position: number): Spring => ({ position, velocity: 0 });

export const boxSpringAt = (box: Box): BoxSpring => ({
  left: still(box.x),
  top: still(box.y),
  right: still(box.x + box.width),
  bottom: still(box.y + box.height),
});

export function stepBox(state: BoxSpring, target: Box, omega: number, dt: number): BoxSpring {
  const step = Math.min(Math.max(dt, 0), CURSOR.maxStepS);
  return {
    left: springStep(state.left, target.x, omega, step),
    top: springStep(state.top, target.y, omega, step),
    right: springStep(state.right, target.x + target.width, omega, step),
    bottom: springStep(state.bottom, target.y + target.height, omega, step),
  };
}

export const boxOf = (state: BoxSpring): Box => ({
  x: state.left.position,
  y: state.top.position,
  width: state.right.position - state.left.position,
  height: state.bottom.position - state.top.position,
});

export function boxAtRest(state: BoxSpring, target: Box): boolean {
  const sides: readonly [Spring, number][] = [
    [state.left, target.x],
    [state.top, target.y],
    [state.right, target.x + target.width],
    [state.bottom, target.y + target.height],
  ];
  return sides.every(
    ([spring, goal]) =>
      Math.abs(spring.position - goal) < CURSOR.restPx &&
      Math.abs(spring.velocity) < CURSOR.restSpeed
  );
}

/** The resting ring around the pointer, as a box. */
export const ringAround = (pointer: Point, radius: number = CURSOR.ringRadiusPx): Box => ({
  x: pointer.x - radius,
  y: pointer.y - radius,
  width: radius * 2,
  height: radius * 2,
});

/** The box the crop marks frame: the element's, opened by the gap, closed by a press. */
export function markBox(element: Box, pressed: boolean): Box {
  const gap = CURSOR.markGapPx * (pressed ? 1 - CURSOR.pressTighten : 1);
  return {
    x: element.x - gap,
    y: element.y - gap,
    width: element.width + gap * 2,
    height: element.height + gap * 2,
  };
}

/** How far a box has become marks rather than ring, 0-1 - from its shape alone. */
export function markness(box: Box): number {
  const ring = CURSOR.ringRadiusPx * 2;
  const excess = Math.max(box.width, box.height) - ring;
  return Math.max(0, Math.min(1, excess / ring));
}

export interface Splash {
  readonly at: Point;
  readonly startedMs: number;
}

/** A splash's radius and remaining ink at `nowMs`; null once it has faded. */
export function splashAt(splash: Splash, nowMs: number): { radius: number; alpha: number } | null {
  const t = (nowMs - splash.startedMs) / CURSOR.splashMs;
  if (t < 0 || t >= 1) return null;
  const eased = 1 - (1 - t) ** 3;
  return { radius: CURSOR.splashRadiusPx * eased, alpha: 1 - t };
}

/**
 * What the pointer can act on - matched with `closest`. The ARIA widget roles
 * a reader can press, and anything the page made focusable on purpose.
 */
export const INTERACTIVE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'summary',
  'label[for]',
  '[role="button"]',
  '[role="link"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="option"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * The CSS ink cursor, as a `cursor` value (image, hotspot, fallback). An ink
 * dot haloed in paper, so it reads on ink and paper alike; over something
 * pressable the dot takes the accent. The system keeps text, resize and drag
 * cursors - only the arrow and the hand are replaced.
 */
export function inkCursor(
  kind: 'default' | 'pointer',
  palette: { readonly ink: string; readonly paper: string; readonly accent: string }
): string {
  const radius = CURSOR.dotRadiusPx;
  const halo = CURSOR.strokePx;
  const size = Math.ceil((radius + halo) * 2);
  const centre = size / 2;
  const fill = kind === 'pointer' ? palette.accent : palette.ink;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
    `<circle cx="${centre}" cy="${centre}" r="${radius}" fill="${fill}" stroke="${palette.paper}" stroke-width="${halo}"/>` +
    `</svg>`;
  const hotspot = Math.round(centre);
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${hotspot} ${hotspot}, ${kind}`;
}
