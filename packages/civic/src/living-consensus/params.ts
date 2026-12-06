import { easings } from '@sync/design-tokens/animations';
/**
 * Living Consensus - product parameters.
 *
 * Every tunable of the scene and its layout, in one place. These are product
 * decisions, documented in docs/LIVING_CONSENSUS_ARCHITECTURE.md; nothing in
 * the scene, layout or renderer carries a literal of its own.
 */

export const SCENE = {
  /** Regions on the field, including the overflow region when there is one. */
  maxRegions: 8,
  /** Phones read fewer, larger regions (spec §20: 3-6 dominant clusters). */
  maxRegionsCompact: 6,
  /** Field width below which the compact cap applies, CSS px. */
  compactWidth: 600,
  /**
   * `logScale(openCount, reference)`: a group reaches full size at `reference`
   * open topics. Absolute, so one group growing never resizes another; the log
   * keeps a 2-topic group and a 40-topic group visibly different.
   */
  sizeReference: 60,
} as const;

export const LAYOUT = {
  /** Inner padding of the field, CSS px. */
  padding: 16,
  /** Region radius bounds as a fraction of the field's shorter side. */
  radiusMin: 0.05,
  radiusMax: 0.17,
  /** Ellipse the anchors sit on, as a fraction of the half-width / half-height. */
  ringX: 0.6,
  ringY: 0.56,
  /** Label measure used for collision bounds. */
  labelFontPx: 15,
  /**
   * Glyph advance as a fraction of the font size, for collision bounds. Set
   * for the display face at weight 800 and rounded up: an estimate that runs
   * short lets a wrapped label spill onto its neighbour.
   */
  labelAdvance: 0.66,
  labelLineHeight: 1.25,
  labelGap: 8,
  /** The scope hub at the field's centre: name type size and inner padding. */
  hubFontPx: 28,
  hubPadding: 12,
  /** Widest a label may run before wrapping, CSS px. */
  labelMaxWidth: 168,
  /** Deterministic separation pass. */
  separationIterations: 80,
  /** How far a surviving region may move when the scene's membership changes, CSS px. */
  maxShift: 28,
  /** Grid fallback region radius, as a fraction of the cell's shorter side. */
  gridRadiusBase: 0.14,
  gridRadiusScale: 0.14,
  /** Below this width the field is laid out as a column grid, CSS px. */
  minFieldWidth: 280,
} as const;

export const MOTION = {
  /** Standard focus transition (spec §14.5). */
  transitionMs: 320,
  /** The one easing curve, as cubic-bezier control points (x1, y1, x2, y2). */
  easingPoints: easings.emphasized,
  /** Reduced motion replaces transitions with a fade no longer than this. */
  reducedFadeMs: 100,
  /** Ambient breathing period range, seconds; sub-pixel amplitude. */
  ambientPeriodMin: 8,
  ambientPeriodMax: 20,
  ambientAmplitudePx: 0.9,
} as const;

export const RENDER = {
  /** Weight of the newest frame in the debug overlay's draw-time average. */
  metricsSmoothing: 0.1,
  /** Live pulse: how far the ring travels out as it fades, and its ink. */
  pulseSpreadPx: 12,
  pulseAlpha: 0.7,
  pulseWidth: 1.5,
  /** Under reduced motion the ring holds still at this fraction of the spread. */
  pulseStillAt: 0.35,
  /** Backing-store caps. */
  maxDpr: 2,
  maxBackingPixels: 2_500_000,
  /** Vertices of a region's irregular outline. */
  outlineVertices: 28,
  /** Outline irregularity as a fraction of the radius. */
  outlineJitter: 0.13,
  /** One dot per open topic inside its region, sized by heat. */
  topicDotsMax: 60,
  topicDotMin: 1.4,
  topicDotMax: 4.2,
  /** Fraction of the radius the dots may occupy. */
  topicDotSpread: 0.74,
  topicDotAlpha: 0.55,
  /** Hairlines from the scope centre to each region. */
  spokeAlpha: 0.35,
  spokeDash: [2, 5],
  /** Regions not selected while another one is. */
  dimmedAlpha: 0.45,
  /** Region fill opacity: resting, hovered, selected. */
  fillAlpha: { rest: 0.035, hover: 0.07, selected: 0.1 },
  /** Region stroke width, CSS px: resting, hovered, selected. */
  strokeWidth: { rest: 1, hover: 1.5, selected: 2 },
  /** The overflow region is dashed - it stands for groups, not a group. */
  overflowDash: [4, 4],
} as const;

/** Live activity (spec §17): cadence and decay, never weight or order. */
export const LIVE = {
  /** A region's activity halves over this long without new events. */
  activityHalfLifeMs: 4000,
  /** Activity below this is treated as none (the pulse has faded). */
  activityFloor: 0.02,
  /** Visual activity updates at most this often (spec: 2-4 Hz). */
  activityFrameMs: 250,
  /** Quiet period after the last structural signal before the scene is re-read. */
  refetchDebounceMs: 5000,
  /** Never re-read the scene more often than its edge-cache window. */
  refetchMinIntervalMs: 30_000,
  /** Re-read on this cadence while visible, for closes and counts no event reports. */
  safetyRefetchMs: 60_000,
  /** Values per realtime `in` filter: Supabase's documented cap. */
  filterMaxValues: 100,
  /**
   * Characters per realtime filter string. The realtime server rejects long
   * `in` filters well before the value cap - measured against realtime
   * v2.135: 70 UUIDs (2,602 chars) subscribe, 75 (2,787) fail with "Unable to
   * subscribe to changes". The budget keeps a margin under the measured edge.
   */
  filterMaxChars: 2400,
  /** Reconnect backoff: doubling from the base, capped. */
  reconnectBaseMs: 1000,
  reconnectMaxMs: 30_000,
} as const;

/** Diffusion layer (spec §15): the guide sketch, the stream and the blend. */
export const DIFFUSION = {
  /** Guide sketch width, px; height follows the field's aspect. SDXS is a 512 model. */
  guideWidth: 640,
  /** Guide sketch height bounds, px (multiples of 8; the latent grid is 8 px). */
  guideMinHeight: 192,
  guideMaxHeight: 512,
  /** Sketch strokes, in guide pixels: regions, the selected region, paths, hub. */
  strokeRegion: 2.5,
  strokeSelected: 4.5,
  strokePath: 1.2,
  strokeHub: 2,
  /** Interface frames (hub, panel, dock) and rules (labels, rows). */
  strokeChrome: 2,
  strokeRule: 1.2,
  /** Pressure hatching inside story frames: at most this many lines, this weight. */
  hatchMax: 14,
  strokeHatch: 0.8,
  /** Heat relief: rings at most, each this fraction of the radius further in. */
  strokeContour: 0.9,
  contoursMax: 4,
  contourStep: 0.16,
  /** Topic marks: at most this many per region, radius range in guide px. */
  marksMax: 60,
  markMinPx: 1.4,
  markMaxPx: 4.2,
  /** Marks fill this fraction of the region's radius. */
  markSpread: 0.78,
  /** A live ring starts this far outside the outline and settles onto it, field px. */
  activityRingPx: 10,
  /** How strongly a frame follows the sketch (ControlNet scale). */
  controlScale: 0.9,
  /** A new frame fades in over this long - never a hard cut (spec §15.6). */
  crossfadeMs: 220,
  /** Procedural ink kept over a live generated frame, so outlines stay exact. */
  proceduralOverlayAlpha: 0.55,
  /**
   * Guides in flight at once. Two overlap the round trip with the render; the
   * service keeps only the newest waiting request, so this never queues.
   */
  maxInFlight: 2,
  /** One full turn of the noise loop, seconds: how fast the texture drifts. */
  driftPeriodS: 24,
  /** Under reduced motion the stream refines at most this often, and never drifts. */
  idleRefineMs: 1000,
  /** Reconnect backoff to the frame service. */
  reconnectBaseMs: 1000,
  reconnectMaxMs: 30_000,
} as const;

/**
 * How pressing an open topic is (`pressure.ts`). Structural facts only: the
 * desk's heat and how soon the ballot closes. Weights are normalised, so only
 * their ratio matters. Live activity is ballot timing - it pulses a story,
 * never moves it (§4).
 */
export const PRESSURE = {
  heatWeight: 0.6,
  urgencyWeight: 0.4,
  /** Urgency halves for every this many hours left before the ballot closes. */
  urgencyHalfLifeHours: 48,
} as const;

/** The front-page compositions (`front-page.ts`). */
export const FRONT = {
  /** Broadsheet: stories per tier; the rest run in the index below the fold. */
  broadsheet: { leads: 1, features: 2, briefs: 6 },
  /**
   * Columns: a story sits under the first horizon its ballot closes within,
   * hours; past the last horizon it runs under "later".
   */
  columnHorizonsHours: [24, 24 * 7],
  /** Columns: stories printed in full per column; the rest are index lines. */
  columnStories: 5,
  /** Collage: type steps, largest first; step k holds 2^k stories. */
  collageSteps: 5,
  /** Collage: stories set at all; the rest run in the index. */
  collageMax: 31,
  /** Urgency re-read interval, ms - how often "closes in" can change rank. */
  clockMs: 60_000,
} as const;

/** The civic votes section's compositions (`civic-votes.ts`, docs/CIVIC_VOTES_SECTION.md). */
export const CIVIC_VOTES = {
  /** Next Question: topics in one day's queue; the rest are reached by search. */
  queueLength: 12,
  /** Closing Board: rows printed per horizon; the rest are counted, not listed. */
  boardRows: 6,
  /** There / Here: topics set side by side. */
  pairs: 8,
  /** My Concerns: topics on the personal docket. */
  docket: 8,
  /** Headline Ballot: stories per tier (lead, features, briefs). */
  headline: { leads: 1, features: 2, briefs: 6 },
  /** Residents' Agenda: chapters (categories) set, and items printed per chapter. */
  agenda: { chapters: 6, items: 3 },
  /** What Was Decided: the window read, days, and closures listed per scope. */
  record: { windowDays: 30, recent: 6 },
  /**
   * Since You Were Here: the window a first visit reads, days, and topics
   * previewed per band (new, closed). The rest is counted, one step away.
   */
  since: { firstVisitDays: 7, preview: 3 },
  /**
   * The Noticeboard: notices pinned from the head of the day's queue, and at
   * most this many side by side - a divisor of `notices`, so a full board
   * fills its rows.
   */
  noticeboard: { notices: 6, columns: 3 },
  /** Search: results shown for a query. */
  searchResults: 20,
  /** Towns set as direct links in the scope bar; the rest open from "all". */
  scopeLinks: 8,
  /** Next Question: a swipe turns the card past this share of its width. */
  swipeShare: 0.18,
} as const;

/**
 * The live ledger (docs/SITE_BENTO_LIVE.md §3-4): the readout's short
 * window, days; the map's window, which is the closed record's; the
 * dispatch's length; and how often a page polls it, seconds, which is also
 * how long the server keeps one reading.
 */
export const LEDGER = {
  weekDays: 7,
  mapDays: CIVIC_VOTES.record.windowDays,
  dispatch: 8,
  /** The newest heard topics the chrome's ticker runs between its figures. */
  tickerHeard: 3,
  pollSeconds: 30,
  /** A failing poll waits twice as long each time, up to this. */
  pollMaxSeconds: 240,
} as const;

/** A desk with nothing open leads with the record (docs/SITE_BENTO_LIVE.md §2). */
export const RECORD_DESK = {
  /** The latest closures it prints: two rows of the desk's three. */
  closures: 6,
  /** The most discussed closures it prints. */
  discussed: 4,
  /**
   * How many it reads for them: the pipeline filed some topics twice, the
   * same town, title and discussion, so it reads past the duplicates.
   */
  discussedRead: 24,
} as const;

/**
 * The national status board (docs/HOME_SHEETS.md §3.6): the dots in one of
 * a town card's meters, the rail's most in that state lighting them all.
 */
export const NATIONAL_BOARD = {
  meterDots: 10,
} as const;

/** The closed record's pages (/votes/archive): eight rows of the record's three. */
export const RECORD_ARCHIVE = {
  pageSize: 24,
} as const;

/**
 * How often the shared reading of the record is refreshed (`sharedRead`,
 * docs/SITE_BENTO_LIVE.md §3); a refresh interval, not a bound on a
 * reading's age. Open votes refresh on the ledger's poll, so the figures and
 * the desks beside them move together; the closed record changes when the
 * hourly resolve sweep closes votes, and refreshes on the pages'
 * regeneration window. A vote's breakdown moves only when its release job
 * runs, every five minutes (pg_cron `vote-breakdown-release`,
 * docs/LIVE_TALLY.md §4.3), and refreshes on that cadence, so a release
 * prints within one more.
 */
export const RECORD_READ = {
  openSeconds: LEDGER.pollSeconds,
  closedSeconds: 300,
  breakdownSeconds: 300,
} as const;

/**
 * The spotlight (docs/HOME_SPOTLIGHT.md §3.2): how many votes stand beside
 * it on each side at most (a phone shows one peeking), and the record's
 * clock as a card's meta line reads it: a window opened within `freshHours`
 * says when it opened, one closing within `closingHours` says its hours
 * left in the accent. Both read the vote's own dates, never a guess.
 */
export const SPOTLIGHT = {
  reach: 2,
  freshHours: 24,
  closingHours: 24,
} as const;

/** A desk of heard topics (docs/SITE_BENTO_LIVE.md §2): four rows of the record's three. */
export const HEARD_DESK = {
  topics: 12,
} as const;

/**
 * The plenum day order (/knesset, docs/SITE_BENTO_LIVE.md §2): every sitting
 * with an open item, and the newest closed sittings beside them.
 */
export const KNESSET_DESK = {
  /** How many of the national record's latest closures the page reads. */
  closedRead: 96,
  /** The closed sittings it prints, newest first. */
  closedSittings: 3,
} as const;

/** The investor edition's evidence (/pitchdeck, docs/SITE_BENTO_LIVE.md backlog 15). */
export const DECK_EVIDENCE = {
  /** The plenum's latest roll calls it sets beside the public's answer. */
  houseRows: 4,
} as const;
