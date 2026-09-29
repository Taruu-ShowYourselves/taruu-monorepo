/**
 * The motion engine's spring (docs/RTD_ANIMATION.md §3, §4): a damped harmonic
 * oscillator solved in closed form, so a spring is a pure function of time -
 * seekable, replayable, the same on every frame rate - rather than a value
 * stepped each frame. Every library's spring maps onto it: physical
 * (stiffness, damping, mass, initial velocity: Motion, anime.js
 * `createSpring`) and perceptual (a visual duration and a bounce: Motion),
 * with the rest thresholds that end it. Units: the value's own, time in ms,
 * velocity in units per second (as Motion states velocity).
 */

export interface SpringPhysics {
  readonly stiffness: number;
  readonly damping: number;
  readonly mass: number;
  /** The value's own velocity at the start, units per second (Motion's convention). */
  readonly velocity: number;
  /** At rest once within this of the target... */
  readonly restDelta: number;
  /** ...and slower than this, units per second. */
  readonly restSpeed: number;
}

export interface SpringSample {
  readonly value: number;
  /** Units per second. */
  readonly velocity: number;
  readonly done: boolean;
}

const MS = 1000;

/**
 * Motion's perceptual spring: the time to visually reach the target and how
 * much it overshoots, mapped to stiffness and damping at unit mass (Motion's
 * own conversion: the period is the visual duration by 1.2, the damping
 * ratio one less the bounce, clamped).
 */
export function perceptual(
  visualDurationMs: number,
  bounce: number
): Pick<SpringPhysics, 'stiffness' | 'damping' | 'mass'> {
  const root = (2 * Math.PI) / ((visualDurationMs / MS) * PERCEPTUAL.periodPerDuration);
  const stiffness = root * root;
  const ratio = Math.max(PERCEPTUAL.minRatio, Math.min(1, 1 - bounce));
  return { stiffness, damping: 2 * ratio * Math.sqrt(stiffness), mass: 1 };
}

/** Motion's conversion constants (motion.dev `spring`: visualDuration). */
export const PERCEPTUAL = { periodPerDuration: 1.2, minRatio: 0.05 } as const;

/**
 * The spring from `from` to `to`, as a function of elapsed ms: its value,
 * velocity, and whether it has come to rest (and stays at the target from
 * then on).
 */
export function springAt(
  from: number,
  to: number,
  physics: SpringPhysics
): (elapsedMs: number) => SpringSample {
  const { stiffness: k, damping: c, mass: m, restDelta, restSpeed } = physics;
  const w0 = Math.sqrt(k / m);
  const zeta = c / (2 * Math.sqrt(k * m));
  // Displacement from the target and its rate, per second.
  const x0 = from - to;
  const v0 = physics.velocity;
  const displacement = (t: number): { x: number; v: number } => {
    if (zeta < 1) {
      const wd = w0 * Math.sqrt(1 - zeta * zeta);
      const e = Math.exp(-zeta * w0 * t);
      const a = x0;
      const b = (v0 + zeta * w0 * x0) / wd;
      const cos = Math.cos(wd * t);
      const sin = Math.sin(wd * t);
      const x = e * (a * cos + b * sin);
      const v = e * ((b * wd - zeta * w0 * a) * cos - (a * wd + zeta * w0 * b) * sin);
      return { x, v };
    }
    if (zeta === 1) {
      const e = Math.exp(-w0 * t);
      const b = v0 + w0 * x0;
      return { x: e * (x0 + b * t), v: e * (b - w0 * (x0 + b * t)) };
    }
    const s = Math.sqrt(zeta * zeta - 1);
    const r1 = -w0 * (zeta - s);
    const r2 = -w0 * (zeta + s);
    const c1 = (v0 - r2 * x0) / (r1 - r2);
    const c2 = x0 - c1;
    const e1 = Math.exp(r1 * t);
    const e2 = Math.exp(r2 * t);
    return { x: c1 * e1 + c2 * e2, v: c1 * r1 * e1 + c2 * r2 * e2 };
  };
  const settled = settleMs(displacement, k / m, restDelta, restSpeed);
  return (elapsedMs) => {
    if (elapsedMs >= settled) return { value: to, velocity: 0, done: true };
    const { x, v } = displacement(Math.max(0, elapsedMs) / MS);
    return { value: to + x, velocity: v, done: false };
  };
}

/**
 * The scan's resolution, and its ceiling: a spring with no damping never
 * rests, and ends there.
 */
const SETTLE = { stepMs: 1, ceilingMs: 20_000 } as const;

/**
 * When the spring comes to rest for good. A damped spring's energy never
 * rises, so once its energy-equivalent amplitude (`sqrt(x² + v²/w0²)`) is
 * within `restDelta` and its energy-equivalent speed (`sqrt(v² + w0²x²)`)
 * within `restSpeed`, both stay there: the first such moment is the end.
 * Found once, by a scan over the closed form (pure).
 */
function settleMs(
  displacement: (t: number) => { x: number; v: number },
  w0Squared: number,
  restDelta: number,
  restSpeed: number
): number {
  for (let ms = 0; ms <= SETTLE.ceilingMs; ms += SETTLE.stepMs) {
    const { x, v } = displacement(ms / MS);
    const amplitude = Math.sqrt(x * x + (v * v) / w0Squared);
    const speed = Math.sqrt(v * v + w0Squared * x * x);
    if (amplitude <= restDelta && speed <= restSpeed) return ms;
  }
  return SETTLE.ceilingMs;
}
