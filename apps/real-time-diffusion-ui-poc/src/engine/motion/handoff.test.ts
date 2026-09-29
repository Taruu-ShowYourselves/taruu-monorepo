import { describe, expect, it } from 'vitest';
import {
  bandsAt,
  documentAt,
  handoffPose,
  handoffProgress,
  normalCdf,
  SCRUB_EASE,
  shadowAt,
  siteAt,
  stageAt,
  type HandoffScene,
  type HandoffSpec,
} from './handoff';

/** The site's handoff (HomepageExperience.tsx:119-155). */
const SPEC: HandoffSpec = {
  scrubMs: 750,
  scaleFrom: 0.985,
  shadowFrom: { y: -28, blur: 70, alpha: 0.16 },
  shadowTo: { y: -12, blur: 38, alpha: 0 },
};
const SCENE: HandoffScene = {
  siteTop: 1000,
  width: 1600,
  height: 1000,
  zoom: 2,
  bare: { above: 100, below: 60 },
};

describe('the handoff', () => {
  it("runs as the site layer's top rises from the viewport's bottom to its top", () => {
    expect(handoffProgress(SCENE, -50)).toBe(0);
    expect(handoffProgress(SCENE, 0)).toBe(0);
    expect(handoffProgress(SCENE, 250)).toBe(0.25);
    expect(handoffProgress(SCENE, 1000)).toBe(1);
    expect(handoffProgress(SCENE, 4000)).toBe(1);
  });

  it("scrubs as GSAP's numeric scrub does: an expo out", () => {
    expect(SCRUB_EASE(0)).toBe(0);
    expect(SCRUB_EASE(0.5)).toBeCloseTo(1 - 2 ** -5, 9);
    expect(SCRUB_EASE(1)).toBe(1);
  });

  it('starts at the declared scale and shadow, lagging by what the scrub has not caught up', () => {
    const start = handoffPose(SPEC, SCENE, 0, 0);
    expect(start.lag).toBe(0);
    expect(start.scale).toBe(0.985);
    expect(start.pivot).toEqual({ x: 800, y: 1000 });
    expect(start.shadow.alpha).toBe(0.16);
    expect(start.shadow.offset).toBeCloseTo(-28 * 2 * 0.985, 9);
    expect(start.shadow.sigma).toBeCloseTo(35 * 2 * 0.985, 9);
    // Scrolled halfway with the scrub a quarter in: the stage lags a quarter viewport.
    const behind = handoffPose(SPEC, SCENE, 500, 0.25);
    expect(behind.lag).toBe(250);
    expect(behind.pivot.y).toBe(500);
    // Caught up at the end: none of it.
    const end = handoffPose(SPEC, SCENE, 1000, 1);
    expect(end).toMatchObject({ lag: 0, scale: 1, shadow: { alpha: 0 } });
  });

  it('maps a screen point to the layer drawn there: the scaled site layer, else the lagging stage', () => {
    const pose = handoffPose(SPEC, SCENE, 500, 0.25);
    // The site layer's top centre is fixed by its scale.
    expect(siteAt(pose, SCENE, 500, { x: 800, y: 500 })).toEqual({ x: 800, y: 1000 });
    // Its gutters, beyond the scaled box, and above its top are the stage's.
    expect(siteAt(pose, SCENE, 500, { x: 1, y: 900 })).toBeNull();
    expect(siteAt(pose, SCENE, 500, { x: 800, y: 499 })).toBeNull();
    expect(stageAt(pose, SCENE, 500, { x: 800, y: 400 })).toEqual({ x: 800, y: 650 });
    expect(documentAt(pose, SCENE, 500, { x: 800, y: 400 }).layer).toBe('stage');
    expect(documentAt(pose, SCENE, 500, { x: 800, y: 900 }).layer).toBe('site');
  });

  it('fills the gap under a stage lagging above the site layer with the bare strip about its bottom', () => {
    // Scrolled back to a quarter with the scrub still at the half: the stage
    // is drawn a quarter viewport high, its bottom 250 px above the layer's top.
    const pose = handoffPose(SPEC, SCENE, 250, 0.5);
    expect(pose.lag).toBe(-250);
    const at = (y: number) => stageAt(pose, SCENE, 250, { x: 800, y }).y;
    expect(at(400)).toBe(900);
    // Past its bottom the stage's frames as painted, through the strip's 60 px below it...
    expect(at(500)).toBe(1000);
    expect(at(540)).toBe(1040);
    // ...then folded back into the strip, 160 px from 900 to 1060.
    expect(at(580)).toBe(1040);
    expect(at(700)).toBe(920);
    expect(at(760)).toBe(940);
    expect(at(559.9)).toBeLessThan(1060);
    expect(documentAt(pose, SCENE, 250, { x: 800, y: 600 }).layer).toBe('stage');
  });

  it('shades the stage with the Gaussian of a box shadow, fading out with the scrub', () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 7);
    expect(normalCdf(1.959964)).toBeCloseTo(0.975, 6);
    expect(normalCdf(-1.959964)).toBeCloseTo(0.025, 6);
    const pose = handoffPose(SPEC, SCENE, 500, 0);
    // At the shadow's moved edge, half its alpha; far above it, none.
    expect(shadowAt(pose, SCENE, { x: 800, y: 500 + pose.shadow.offset })).toBeCloseTo(0.08, 6);
    expect(shadowAt(pose, SCENE, { x: 800, y: 0 })).toBeLessThan(1e-4);
    expect(shadowAt(handoffPose(SPEC, SCENE, 1000, 1), SCENE, { x: 800, y: 990 })).toBe(0);
  });

  it("gives each layer's document band: the stage's lowered, the site layer's stretched by its scale", () => {
    const pose = handoffPose(SPEC, SCENE, 500, 0.25);
    const bands = bandsAt(pose, SCENE, 500);
    // The stage from 250, through the scaled layer's gutters to the viewport's bottom.
    expect(bands.stage).toEqual({ top: 250, bottom: 1250 });
    // At its size the site layer cuts the stage at its top on screen.
    const caught = handoffPose({ ...SPEC, scaleFrom: 1 }, SCENE, 500, 0.25);
    expect(bandsAt(caught, SCENE, 500).stage).toEqual({ top: 250, bottom: 750 });
    // The site layer from its top, its 500 px on screen standing for 500 / scale of the page.
    expect(bands.site.top).toBe(1000);
    expect(bands.site.bottom).toBeCloseTo(1000 + 500 / pose.scale, 9);
  });
});
