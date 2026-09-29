/**
 * A pose (docs/RTD_ANIMATION.md §4): what the presenter can do to an
 * element's painted pixels - move, scale and rotate its body about its
 * centre, fade it toward the surface's paper, and print it in another
 * palette. A painted element is its paper (`back`), its ink (`fore`) and its
 * accent: a pose names the palette it shows in, and the presenter maps every
 * pixel from the palette painted onto the palette posed (palette.ts) - the
 * site's `:hover` fill (ink back, paper fore), its red link (the fore to
 * red), its `:active` red. Rest is the identity: the palette painted, nothing
 * moved. Pure data.
 */

import type { Rgb } from './mix';
import type { Palette } from './palette';

export interface Pose {
  /** Model px. */
  readonly x: number;
  readonly y: number;
  /** About the body's centre; 1 is rest. */
  readonly scale: number;
  /** Degrees. */
  readonly rotate: number;
  /** 1 is the painted pixel; 0 the surface's paper. */
  readonly opacity: number;
  /** The paper it shows on. */
  readonly back: Rgb;
  /** The ink it shows in. */
  readonly fore: Rgb;
  /** The accent its marks show in. */
  readonly accent: Rgb;
}

/** The numeric properties a pose moves, each a live value. */
export const POSE_NUMBERS = ['x', 'y', 'scale', 'rotate', 'opacity'] as const;
export type PoseNumber = (typeof POSE_NUMBERS)[number];

/** The colours a pose moves, each travelling in OKLab. */
export const POSE_COLOURS = ['back', 'fore', 'accent'] as const;
export type PoseColour = (typeof POSE_COLOURS)[number];

/** The rest pose of an element painted in `palette`. */
export const restPose = (palette: Palette): Pose => ({
  x: 0,
  y: 0,
  scale: 1,
  rotate: 0,
  opacity: 1,
  back: palette.back,
  fore: palette.fore,
  accent: palette.accent,
});

/** The palette a pose prints in. */
export const paletteOf = (pose: Pose): Palette => ({
  back: pose.back,
  fore: pose.fore,
  accent: pose.accent,
});

/**
 * Colours within half a code value of each other print the same on the
 * canvas's eight bits a channel, so a colour back from its OKLab round trip
 * is its rest.
 */
const SAME_COLOUR = 0.5;
const sameRgb = (a: Rgb, b: Rgb) =>
  a.every((channel, i) => Math.abs(channel - (b[i] ?? 0)) < SAME_COLOUR);

/** Whether `pose` is `rest`: nothing moved, the rest pair shown. */
export const isRestOf = (pose: Pose, rest: Pose): boolean =>
  POSE_NUMBERS.every((key) => pose[key] === rest[key]) &&
  POSE_COLOURS.every((key) => sameRgb(pose[key], rest[key]));
