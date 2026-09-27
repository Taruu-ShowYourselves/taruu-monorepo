/**
 * The renderer contract (spec §32). Every implementation - the procedural
 * Canvas 2D renderer now, an optional diffusion enhancer later - satisfies it,
 * and none of them draws text, numbers or controls: those are DOM.
 */

import type { CivicSceneState, SceneLayout, Viewport } from './domain';
import type { RegionKey } from './layout';

export interface RenderOptions {
  readonly selectedKey: RegionKey | null;
  readonly hoveredKey: RegionKey | null;
  readonly reducedMotion: boolean;
  /**
   * Live activity per region in [0, 1] (see live.ts). Drawn as a pulse only;
   * it never changes a region's size, order or place.
   */
  readonly activity: ReadonlyMap<RegionKey, number>;
}

/** Draw cost, for the dev-only debug overlay. */
export interface RenderMetrics {
  readonly frames: number;
  /** Exponential moving average of one frame's draw time, ms. */
  readonly drawMsAvg: number;
  readonly drawMsMax: number;
}

export interface CivicRenderer {
  mount(target: HTMLCanvasElement): void;
  resize(viewport: Viewport): void;
  render(scene: CivicSceneState, layout: SceneLayout, options: RenderOptions): void;
  /** Stop or resume ambient motion (offscreen, hidden tab, inactive panel). */
  setActive(active: boolean): void;
  destroy(): void;
  metrics?(): RenderMetrics;
}
