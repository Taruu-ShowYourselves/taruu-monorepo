/**
 * The texture clock's layers (docs/SITE_DIFFUSION.md §3a, phase B): which
 * model textures a print mixes in, and how. The printer holds two texture
 * slots. A texture that lands goes into the slot the newest layer is not in,
 * and fades in over it before the print, never as a whole printed frame. A layer
 * contributes only while it is fresh: its pixels captured within
 * `textureMaxAgeMs`, and after the last resize or route change. Pure.
 */

import type { Size } from './frame';
import { SITE_DIFFUSION } from './params';

export interface TextureLayer<Pose> {
  readonly slot: 0 | 1;
  readonly revision: number;
  /** How the page stood when the texture's frame was captured. */
  readonly pose: Pose;
  /** The texture's own size, model px. */
  readonly size: Size;
  /** When the frame's pixels were captured (page clock). */
  readonly pixelsAt: number;
  /** When the texture landed: its fade starts here. */
  readonly landedAt: number;
}

export interface TextureLayers<Pose> {
  readonly current: TextureLayer<Pose> | null;
  /** The layer `current` fades in over. */
  readonly previous: TextureLayer<Pose> | null;
  /** Pixels captured at or before this show a layout that is gone. */
  readonly staleAt: number;
}

/** What a print mixes in now; `mix` 0 is `previous` alone, 1 is `current` alone. */
export interface ShownLayers<Pose> {
  readonly current: TextureLayer<Pose> | null;
  readonly previous: TextureLayer<Pose> | null;
  readonly mix: number;
}

export const noLayers = <Pose>(): TextureLayers<Pose> => ({
  current: null,
  previous: null,
  staleAt: -Infinity,
});

const fresh = <Pose>(layer: TextureLayer<Pose> | null, staleAt: number, now: number) =>
  layer !== null &&
  layer.pixelsAt > staleAt &&
  now - layer.pixelsAt < SITE_DIFFUSION.textureMaxAgeMs;

/** Whether a texture is still worth decoding: newer than the newest layer, of the layout now. */
export const isWanted = <Pose>(
  layers: TextureLayers<Pose>,
  revision: number,
  pixelsAt: number
): boolean =>
  pixelsAt > layers.staleAt && (layers.current === null || revision > layers.current.revision);

/** The slot a landing texture is uploaded to: the one the newest layer is not in. */
export const nextSlot = <Pose>(layers: TextureLayers<Pose>): 0 | 1 =>
  layers.current?.slot === 0 ? 1 : 0;

/** A texture landed in `nextSlot`; it fades in over the newest layer when `fade` and that is fresh. */
export function landed<Pose>(
  layers: TextureLayers<Pose>,
  texture: Omit<TextureLayer<Pose>, 'slot'>,
  fade: boolean
): TextureLayers<Pose> {
  const outgoing = fresh(layers.current, layers.staleAt, texture.landedAt) ? layers.current : null;
  return {
    ...layers,
    current: { ...texture, slot: nextSlot(layers) },
    previous: fade ? outgoing : null,
  };
}

/** The layout changed at `at` (resize, route): no layer captured before it contributes. */
export const staled = <Pose>(at: number): TextureLayers<Pose> => ({
  current: null,
  previous: null,
  staleAt: at,
});

/** The fresh layers and the fade between them at `now`; null when the model contributes nothing. */
export function shownLayers<Pose>(
  layers: TextureLayers<Pose>,
  now: number
): ShownLayers<Pose> | null {
  const current = fresh(layers.current, layers.staleAt, now) ? layers.current : null;
  const mix = current
    ? Math.min(1, Math.max(0, (now - current.landedAt) / SITE_DIFFUSION.crossfadeMs))
    : 1;
  const previous = mix < 1 && fresh(layers.previous, layers.staleAt, now) ? layers.previous : null;
  if (!current && !previous) return null;
  return { current, previous, mix: previous ? mix : 1 };
}

/**
 * Whether a fade is under way at `now`. A texture that lands then waits for it
 * to finish (the newest waiting only): a fade cut short would jump from the
 * mixture on screen to the texture it was fading toward.
 */
export const fading = <Pose>(layers: TextureLayers<Pose>, now: number): boolean =>
  (shownLayers(layers, now)?.previous ?? null) !== null;
