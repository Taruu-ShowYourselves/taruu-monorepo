/**
 * The runtime's limits table (docs/REAL_TIME_DIFFUSION_UI.md §7): every
 * duration, share and count the presenter and input use, each row naming
 * what set it. Nothing in the runtime writes a number of its own.
 */
/**
 * The poses feedback takes (docs/RTD_ANIMATION.md §4): the choice the pointer
 * presses or points at, the one the keyboard focuses, and the two a snap
 * transition leaves returning behind a pointer crossing a row of answers.
 */
const FEEDBACK_POSES = 4;
/** The rows an entrance may hold back: the site's largest, the join section's lead and routes; a unit test holds every composed entrance to it. */
const ENTRANCE_ROWS = 7;
/** Entrances a viewport can hold armed at once: the end of one host and the start of the next. */
const ENTRANCES_ON_SCREEN = 2;
/** The faces one change sets leaving: the locality desk's story and its card (LocalityDesk.tsx's two AnimatePresence boxes). */
const PRESENCE_BOXES = 2;

export const RUNTIME = {
  /** Bumped when any row changes: a keyframe made under another version is stale. */
  version: 6,
  boot: {
    /**
     * The picture plates are read with the layout engine before the first
     * page; past this, the page opens without them and they print as hatch
     * blocks (a slow image never holds the page).
     */
    platesWaitMs: 3000,
  },
  model: {
    /**
     * A request unanswered past its frame's model time times this, plus the
     * transfer, is settled as timed out and asked again.
     */
    deadlineHeadroom: 2,
    /** Socket and JPEG transfer for a viewport frame: bench16's round trip over model time, scaled to the frame. */
    transferMs: 500,
    /**
     * No keyframe at all within this many deadlines of the first order: the
     * renderer is not there, and the surface leaves for the readable site
     * (§7, states).
     */
    lostAfter: 3,
  },
  present: {
    /**
     * Keyframes held on the GPU, as bytes: the frame array's layers are what
     * this holds at the frame size (a 1536 x 1536 layer is 9.4 MB), at most
     * `layersMax` (the shader's uniform arrays, three vectors a layer).
     */
    budgetBytes: 256 * 1024 * 1024,
    layersMax: 32,
    /**
     * Layers kept free of the wanted set: a keyframe landing over a held one
     * - a drift successor (§13.4), a hover variant (§13.5) - shows beside its
     * predecessor while it crossfades, so it needs a layer of its own; one
     * request is in flight at a time, so one suffices, and a predecessor
     * still leaving when the next lands gives way first.
     */
    spareLayers: 1,
    /** A frame's newer keyframe crossfades in for this long. */
    crossfadeMs: 220,
    entranceRows: ENTRANCE_ROWS,
    /**
     * Elements posed at once (docs/RTD_ANIMATION.md §4): feedback, the faces
     * leaving, and the rows of the entrances a viewport holds armed at once.
     * Fewer where the device's fragment uniforms hold fewer (ten vectors a
     * pose); ranked, so feedback comes first.
     */
    poses: FEEDBACK_POSES + PRESENCE_BOXES + ENTRANCES_ON_SCREEN * ENTRANCE_ROWS,
    /**
     * Ambient loops drawn at once (docs/RTD_ANIMATION.md §4): the washes -
     * the opening's first viewport holds eight pin pulses, the dock's live
     * dot and the map's halo stand beside it - with room for what a scroll
     * brings in. The fades ride the fade table and the stretches their own.
     */
    loops: 32,
    /**
     * Fade table entries (docs/RTD_ANIMATION.md §4): one for each ground a
     * faded region prints on - the papers and the fills, eight at most - by
     * the ink a veil gives it (none, soft, faint), and room.
     */
    fadeEntries: 32,
    /**
     * Where a fade acts, code values off its paper (the largest channel):
     * past the farthest the model's bare paper strays - 63 on the opening's
     * textured stage at 1440 CSS px, 50 at its 99.9th percentile, where
     * bench31's mean grain is 4 to 10 - and whole from twice that, short of
     * the guide's full-ink glyphs (about 230 off) and the red (222). Bare
     * paper is left as the model painted it, so a region's edge shows no
     * step on it (the fades probe, docs/RTD_ANIMATION.md §4).
     */
    fadeGate: { from: 64, to: 128 },
    /**
     * Sheer papers the fades evaluate (docs/RTD_ANIMATION.md §4): the
     * homepage lays one, the claim's wash; the map's green holds up to seven.
     */
    sheers: 1,
    /**
     * Labelled glyphs (docs/RTD_ANIMATION.md §4): the field's shimmering
     * instruments, one each of the dots, the hatch and the tally; past it a
     * glyph fades whole and is counted.
     */
    labels: 3,
    /**
     * Stretch columns drawn at once (docs/RTD_ANIMATION.md §4): one bars
     * glyph's seven, in whole vectors; past it a column holds still and is
     * counted.
     */
    stretches: 8,
  },
  damage: {
    /**
     * A patch blends into the painting under it over at most this band
     * inside its edge, model px (docs/RTD_ENGINES.md §8a): where a patch departs from
     * its frame most, 21 levels at its edge against 6 to 16 inside and 6.3
     * past 32 px (`scripts/patch-bench.mjs`); under it the blend crosses
     * bare paper only.
     */
    featherPx: 32,
    /**
     * The narrowest blend: one latent cell, the model's own texture step -
     * a ramp narrower than it is a seam to the painting. Between lines set
     * closer than the feather, a patch blends over what paper there is.
     */
    minFeatherPx: 8,
  },
  drift: {
    /**
     * The phase step between a frame's successive paintings, turns of the
     * noise loop (§13.4): the widest step whose mean |Δ| over bare paper
     * stays under the paper's own grain on the tightest paper benched -
     * letterpress, grain 4.07: 3.68 at 1/24, 4.37 at 1/16; riso, grain 9.95,
     * holds to 1/16 (bench31, `drift_bench.py`).
     */
    phaseStep: 1 / 24,
  },
  input: {
    /** The smallest hit target, CSS px (Web Interface Guidelines). */
    hitMinCss: 44,
    /** One wheel line, CSS px (`deltaMode` lines). */
    wheelLineCss: 40,
    /** An arrow key scrolls this many CSS px; a page key this share of the viewport. */
    arrowCss: 40,
    pageShare: 0.9,
    /** Scrolling eases toward its target with this time constant; reduced motion snaps. */
    scrollMs: 120,
    /** The URL takes the scroll position after this long without scrolling. */
    urlIdleMs: 250,
    /** A resize is acted on after this long without another. */
    resizeDebounceMs: 150,
    /** A pointer that travels past this share of the viewport's height is a scroll, not a press. */
    dragShare: 0.02,
  },
} as const;
