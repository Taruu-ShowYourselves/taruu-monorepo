/**
 * The zero-DOM surface's limits table (docs/ZERO_DOM.md §2): every size, scale
 * and duration the surface uses, each row naming what measured or set it.
 * Nothing else in the surface writes a number of its own; code derives from
 * these rows.
 */

/** One neutral answer mark, named by its authoring index (§5). */
export const ANSWER_SYMBOLS = [
  'circle',
  'triangle',
  'diamond',
  'hexagon',
  'double-bar',
  'semicircle',
  'three-dots',
  'wave',
  'vertical-bars',
  'lens',
] as const;

export type AnswerSymbol = (typeof ANSWER_SYMBOLS)[number];

/**
 * The surface's versions: each sets one of the civic section's variants
 * (docs/CIVIC_VOTES_SECTION.md §5) as a day of screens, on one material the
 * model paints (a surface style row of services/diffusion-renderer
 * surfaces.py, bench13 and bench14), with its headlines at `titleScale` times
 * the type floor.
 */
export const VERSIONS = [
  { id: 'board', variant: 'next', style: 'letterpress', titleScale: 1 },
  { id: 'poster', variant: 'headline', style: 'poster', titleScale: 1.5 },
  { id: 'front', variant: 'record', style: 'newsprint', titleScale: 1.25 },
  { id: 'receipt', variant: 'closing', style: 'receipt', titleScale: 1 },
  { id: 'wall', variant: 'noticeboard', style: 'wall', titleScale: 1.5 },
  { id: 'pick', variant: 'duel', style: 'poster', titleScale: 1 },
] as const;

export type Version = (typeof VERSIONS)[number];

export const ZERO_DOM_LIMITS = {
  /** Bumped when any row changes: a snapshot made under another version is stale. */
  version: 5,
  model: {
    /**
     * Pixels per model frame: the largest 16:10 frame inside the service's
     * longest side (768 x 480). bench16, the glyph path on the reference M2
     * Pro, fp16 on MPS, one step: 324 ms model time, 419 ms round trip - a
     * keyframe, prefetched, not a presented frame. At the ink floor it holds
     * about nine lines on a desktop and fifteen on a phone, so a question, its
     * line and its answers share a screen.
     */
    pixelBudget: 368_640,
    /** The latent grid: frame sides are multiples of it (the VAE's factor). */
    grid: 8,
    /** The model's smallest side (services/diffusion-renderer pipeline `SNAP_MIN`). */
    minSide: 64,
    /** The service's longest accepted side (services/diffusion-renderer config `max_side`). */
    maxSide: 768,
    /**
     * A request unanswered this long is settled as timed out and asked again:
     * bench6's slowest render in the budget (202 ms) with room for one queued
     * request ahead of it and the socket.
     */
    deadlineMs: 1_000,
  },
  type: {
    /**
     * Glyph ink height in model px. The glyphs reach the frame as their own
     * latent difference (the service's `render_glyphs`); at 32 px they read
     * crisply on the paper prompt (bench11); at 24 px strokes smear.
     */
    inkFloor: 32,
    /** Regular: bold glyphs merge into ink blots (bench3). */
    weight: 400,
    /** Line pitch over ink height. */
    leading: 1.5,
    /** The alphabet whose glyph bounds define ink height. */
    inkSample: 'אבגדהוזחטיכלמנסעפצקרשת',
  },
  layout: {
    /** Frame margin, in ink heights. */
    margin: 0.5,
    /** Space between blocks, in ink heights. */
    gap: 0.5,
    /**
     * A mark's side over its panel's height, and its stroke over its side:
     * bench7 "big" (no panel outline, mark two thirds of the panel), where all
     * ten marks classify as themselves across eight noise phases.
     */
    symbol: 2 / 3,
    stroke: 0.1,
    /** A result bar's thickness, in ink heights. */
    bar: 0.5,
    /**
     * The day's rail, over every page: how far through the day this screen
     * is, as a filled part over a track, in ink heights - the fill half a
     * result bar, the track the marks' stroke (bench7), which the model keeps.
     */
    rail: { fill: 0.25, track: 0.1 },
    /**
     * V5's tiers: a feature carries this share of the lead's lift above the
     * floor, the lead all of it, a brief none (docs/ZERO_DOM.md §4 Versions).
     */
    featureLift: 0.5,
  },
  present: {
    /** A step between screens slides for this long. */
    slideMs: 420,
    /** A new keyframe of the screen on display crossfades in for this long. */
    crossfadeMs: 220,
    /** Hover and focus magnify the element's own pixels by up to this share. */
    lift: 0.06,
    /** A press presses them in by this share. */
    press: -0.04,
    /** Lift and press ease toward their target with this time constant. */
    liftMs: 90,
    /** Keyframes kept for steps back and forth. */
    retained: 12,
  },
  input: {
    /** Wheel travel (px) that makes one step; a gesture steps at most once. */
    wheelStep: 60,
    /** A wheel gesture ends after this long without events. */
    wheelIdleMs: 180,
    /** A swipe steps past this share of the viewport's height. */
    swipe: 0.12,
  },
} as const;
