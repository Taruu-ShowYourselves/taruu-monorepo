/**
 * The motion engine's driver (docs/RTD_ANIMATION.md §4): a pure reducer.
 * Each tick it takes every posed element's target pose - chosen by the
 * caller from the interaction state and the element's motion sheet - and
 * retargets the live values whose targets changed, from where they are, on
 * the element's transition; then it samples every pose that is not at rest.
 * The colours travel in OKLab, so a fill that turns from ink to red passes
 * through no grey. An element back at rest and settled is dropped.
 */

import { oklabOf, rgbOf, type Rgb } from './mix';
import {
  isRestOf,
  POSE_COLOURS,
  POSE_NUMBERS,
  type Pose,
  type PoseColour,
  type PoseNumber,
} from './pose';
import { at, isMoving, retarget, valueOf, type Track, type Transition } from './value';

type Channels = readonly [Track, Track, Track];

/** An element's live pose: a track per number, and each colour in OKLab, a track per channel. */
export interface LivePose {
  /** Where it returns when no longer aimed, and on what. */
  readonly rest: Pose;
  readonly transition: Transition;
  readonly numbers: Readonly<Record<PoseNumber, Track>>;
  readonly colours: Readonly<Record<PoseColour, Channels>>;
}

export type Motion = ReadonlyMap<string, LivePose>;

export const NO_MOTION: Motion = new Map();

/** What the caller wants of an element this tick. */
export interface Aim {
  readonly id: string;
  readonly pose: Pose;
  /** Its rest, where it starts the first time it is aimed. */
  readonly rest: Pose;
  readonly transition: Transition;
}

const channelsOf = (colour: Rgb, now: number): Channels => {
  const [l, a, b] = oklabOf(colour);
  return [at(l, now), at(a, now), at(b, now)];
};

const byNumber = <T>(f: (key: PoseNumber) => T) =>
  Object.fromEntries(POSE_NUMBERS.map((key) => [key, f(key)])) as Record<PoseNumber, T>;
const byColour = <T>(f: (key: PoseColour) => T) =>
  Object.fromEntries(POSE_COLOURS.map((key) => [key, f(key)])) as Record<PoseColour, T>;

const liveOf = (pose: Pose, transition: Transition, now: number): LivePose => ({
  rest: pose,
  transition,
  numbers: byNumber((key) => at(pose[key], now)),
  colours: byColour((key) => channelsOf(pose[key], now)),
});

const retargetChannels = (
  tracks: Channels,
  colour: Rgb,
  now: number,
  transition: Transition
): Channels => {
  const target = oklabOf(colour);
  return [
    retarget(tracks[0], target[0], now, transition),
    retarget(tracks[1], target[1], now, transition),
    retarget(tracks[2], target[2], now, transition),
  ];
};

const colourAt = (tracks: Channels, now: number): Rgb =>
  rgbOf([valueOf(tracks[0], now), valueOf(tracks[1], now), valueOf(tracks[2], now)]);

/** An element's pose now. */
export const poseAt = (live: LivePose, now: number): Pose => ({
  ...byNumber((key) => valueOf(live.numbers[key], now)),
  ...byColour((key) => colourAt(live.colours[key], now)),
});

const moving = (live: LivePose, now: number): boolean =>
  POSE_NUMBERS.some((key) => isMoving(live.numbers[key], now)) ||
  POSE_COLOURS.some((key) => live.colours[key].some((track) => isMoving(track, now)));

const toward = (live: LivePose, pose: Pose, transition: Transition, now: number): LivePose => ({
  ...live,
  transition,
  numbers: byNumber((key) => retarget(live.numbers[key], pose[key], now, transition)),
  colours: byColour((key) => retargetChannels(live.colours[key], pose[key], now, transition)),
});

/**
 * The motion after this tick's aims: every aimed element retargeted, every
 * element no longer aimed sent back to its rest on its last transition, and
 * every element at rest and settled dropped.
 */
export function drive(motion: Motion, aims: readonly Aim[], now: number): Motion {
  const next = new Map<string, LivePose>();
  const aimed = new Map(aims.map((aim) => [aim.id, aim]));
  for (const id of new Set([...motion.keys(), ...aimed.keys()])) {
    const aim = aimed.get(id);
    const current = motion.get(id);
    const live = current ?? (aim ? liveOf(aim.rest, aim.transition, now) : null);
    if (!live) continue;
    const pose = aim?.pose ?? live.rest;
    const moved = toward(
      aim ? { ...live, rest: aim.rest } : live,
      pose,
      aim?.transition ?? live.transition,
      now
    );
    if (isRestOf(pose, moved.rest) && !moving(moved, now)) continue;
    next.set(id, moved);
  }
  return next;
}

/** A sampled pose, with its element and its rest. */
export interface Posed {
  readonly id: string;
  readonly pose: Pose;
  readonly rest: Pose;
}

/** Every pose that shows now, in the order `rank` gives (the presenter's budget takes the first). */
export function posesAt(motion: Motion, now: number, rank: (id: string) => number): Posed[] {
  return [...motion]
    .map(([id, live]) => ({ id, pose: poseAt(live, now), rest: live.rest }))
    .filter(({ pose, rest }) => !isRestOf(pose, rest))
    .sort((a, b) => rank(a.id) - rank(b.id));
}
