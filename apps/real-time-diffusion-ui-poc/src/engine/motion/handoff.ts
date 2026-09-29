/**
 * The handoff (docs/RTD_ANIMATION.md §4; the site's `HomepageExperience`):
 * the stage - the opening - under the site layer, every section after it.
 * As the site layer's top rises from the viewport's bottom to its top, a
 * progress runs 0 to 1 and a scrub follows it; the stage is drawn at the
 * scroll the scrub stands for, so it lags, and the site layer, stacked
 * above it, is scaled toward 1 about its top centre and casts its box
 * shadow onto the stage. Pure geometry in model px: the presenter draws it
 * and the pointer is mapped through it, so what is hit is what is shown.
 */

import type { Rect } from '../../layout';
import { parseEase, type Ease } from './easing';

/** A CSS box shadow's vertical offset and blur (CSS px) and its alpha. */
export interface Shadow {
  readonly y: number;
  readonly blur: number;
  readonly alpha: number;
}

/** What a stage declares: its scrub's span, the site layer's scale and shadow at the start and the end. */
export interface HandoffSpec {
  readonly scrubMs: number;
  readonly scaleFrom: number;
  readonly shadowFrom: Shadow;
  readonly shadowTo: Shadow;
}

/** GSAP's numeric scrub: an `expo` (out) tween of the scrub's span, retargeted from where it is. */
export const SCRUB_EASE: Ease = parseEase('expo') ?? ((t) => t);

/** The page it is drawn over: where the site layer starts in the document, the viewport, the zoom. */
export interface HandoffScene {
  readonly siteTop: number;
  readonly width: number;
  readonly height: number;
  /** Model px per site CSS px. */
  readonly zoom: number;
  /**
   * The bare strip about `siteTop`, model px above and below it: the paper
   * no box prints on, which the stage's frames hold painted on both sides of
   * its bottom. A gap a lagging stage leaves reads it, where the site shows
   * its stage's paper.
   */
  readonly bare: { readonly above: number; readonly below: number };
}

/** What the presenter draws at a tick, in model px of the screen. */
export interface HandoffPose {
  /** How far below its scrolled place the stage is drawn. */
  readonly lag: number;
  readonly scale: number;
  /** The site layer's top centre on screen: what it scales about. */
  readonly pivot: { readonly x: number; readonly y: number };
  readonly shadow: { readonly offset: number; readonly sigma: number; readonly alpha: number };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** ScrollTrigger's `top bottom` to `top top` on the site layer: 0 as its top meets the viewport's bottom, 1 its top. */
export const handoffProgress = (scene: HandoffScene, scroll: number): number =>
  clamp01((scroll + scene.height - scene.siteTop) / scene.height);

/** The handoff at a scroll, its progress and the scrub's shown progress. */
export function handoffPose(
  spec: HandoffSpec,
  scene: HandoffScene,
  scroll: number,
  shown: number
): HandoffPose {
  const progress = handoffProgress(scene, scroll);
  const scale = mix(spec.scaleFrom, 1, shown);
  // A box shadow is part of the layer's painting: the layer's scale takes it too.
  const toModel = scene.zoom * scale;
  return {
    lag: (progress - shown) * scene.height,
    scale,
    pivot: { x: scene.width / 2, y: scene.siteTop - scroll },
    shadow: {
      offset: mix(spec.shadowFrom.y, spec.shadowTo.y, shown) * toModel,
      // CSS: a blur radius is two standard deviations of its Gaussian.
      sigma: (mix(spec.shadowFrom.blur, spec.shadowTo.blur, shown) / 2) * toModel,
      alpha: mix(spec.shadowFrom.alpha, spec.shadowTo.alpha, shown),
    },
  };
}

/** The site layer's box on screen, scaled about its top centre. */
export const siteBox = (pose: HandoffPose, scene: HandoffScene): Rect => ({
  x: pose.pivot.x - pose.pivot.x * pose.scale,
  y: pose.pivot.y,
  width: scene.width * pose.scale,
  height: Math.max(0, scene.height - pose.pivot.y),
});

/** The document point the site layer shows at a screen point; null where the scaled layer does not reach. */
export function siteAt(
  pose: HandoffPose,
  scene: HandoffScene,
  scroll: number,
  screen: { readonly x: number; readonly y: number }
): { x: number; y: number } | null {
  const x = pose.pivot.x + (screen.x - pose.pivot.x) / pose.scale;
  const y = pose.pivot.y + (screen.y - pose.pivot.y) / pose.scale;
  return x < 0 || x >= scene.width || y < pose.pivot.y ? null : { x, y: y + scroll };
}

/** A distance folded back and forth into [0, band]: a mirror's reads, repeated. */
const folded = (distance: number, band: number) => band - Math.abs((distance % (2 * band)) - band);

/**
 * The document point the stage shows at a screen point: lowered by its lag.
 * Past its bottom - the gap a stage lagging above the site layer leaves -
 * the bare strip about the bottom as the stage's frames painted it, folded
 * back into the strip beyond its end.
 */
export function stageAt(
  pose: HandoffPose,
  scene: HandoffScene,
  scroll: number,
  screen: { readonly x: number; readonly y: number }
): { x: number; y: number } {
  const y = screen.y + scroll - pose.lag;
  const { above, below } = scene.bare;
  const strip = above + below;
  if (y < scene.siteTop || strip <= 0) return { x: screen.x, y };
  const start = scene.siteTop - above;
  return { x: screen.x, y: Math.min(start + folded(y - start, strip), start + strip - 0.5) };
}

/** The document point under a screen point: the site layer's where it reaches, else the stage's. */
export const documentAt = (
  pose: HandoffPose,
  scene: HandoffScene,
  scroll: number,
  screen: { readonly x: number; readonly y: number }
): { x: number; y: number; readonly layer: 'site' | 'stage' } => {
  const site = siteAt(pose, scene, scroll, screen);
  return site
    ? { ...site, layer: 'site' }
    : { ...stageAt(pose, scene, scroll, screen), layer: 'stage' };
};

/** The standard normal's distribution: Abramowitz and Stegun 7.1.26, within 1.5e-7. */
export function normalCdf(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly =
    t *
    (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erf = 1 - poly * Math.exp(-x * x);
  return z >= 0 ? (1 + erf) / 2 : (1 - erf) / 2;
}

/**
 * The shadow's alpha over the stage at a screen point: the site layer's box
 * moved by the offset, blurred by the Gaussian (a large box: its bottom edge
 * never reaches the view), at the shadow's alpha.
 */
export function shadowAt(
  pose: HandoffPose,
  scene: HandoffScene,
  screen: { readonly x: number; readonly y: number }
): number {
  const { offset, sigma, alpha } = pose.shadow;
  if (alpha <= 0) return 0;
  const box = siteBox(pose, scene);
  const vertical = normalCdf((screen.y - (box.y + offset)) / sigma);
  const across =
    normalCdf((screen.x - box.x) / sigma) - normalCdf((screen.x - (box.x + box.width)) / sigma);
  return alpha * vertical * across;
}

/**
 * The document band each layer shows at a scroll: the stage's, lowered by
 * its lag and cut at the site layer's top unless the layer's gutters show it
 * further; the site layer's, from its top to what its scale brings up to the
 * viewport's bottom.
 */
export function bandsAt(
  pose: HandoffPose,
  scene: HandoffScene,
  scroll: number
): { readonly stage: Band; readonly site: Band } {
  const top = Math.max(0, pose.pivot.y);
  return {
    // Scaled under 1, the site layer leaves gutters the stage shows through to the viewport's bottom.
    stage: {
      top: scroll - pose.lag,
      bottom: scroll - pose.lag + (pose.scale < 1 ? scene.height : Math.min(scene.height, top)),
    },
    site: {
      top: scene.siteTop,
      bottom: scene.siteTop + Math.max(0, scene.height - top) / pose.scale,
    },
  };
}

export interface Band {
  readonly top: number;
  readonly bottom: number;
}
