/**
 * The opening at parity with the readable site's intro (docs/REAL_TIME_
 * DIFFUSION_UI.md §13.7): one full-height sheet. The wordmark with its red
 * period over the headline and the standfirst, centred and yielding the
 * sheet's column; the mandate sheet on the other column - lead, demo stamp
 * and up to six clauses; behind them the ledger field - eight readings with
 * their instruments, the dust, the motif plates - at the slots and depths
 * `@sync/civic`'s field table pins. The locale switch at the top, the brand
 * and its socials at the bottom. Below the desktop threshold the field is
 * off and the sheet stands under the claim. Pure: copy, readings, the mandate
 * and the theme in, an element tree out; every size is the site's rule at
 * the theme's zoom.
 */

import type { CivicScope } from '@sync/civic/living-consensus/domain';
import { formatCount } from '@sync/civic/living-consensus/civic-format';
import { DEMO_MANDATE } from '@sync/civic/living-consensus/demo-mandate';
import type { MandateDecision } from '@sync/civic/living-consensus/mandate';
import { STAGE_COPY } from '@sync/civic/press/BeatStages.copy';
import {
  atDepth,
  DEPTH_ORIGIN,
  DUST_DEPTH,
  DUST_SLOTS,
  LEDGER_METRICS,
  METRIC_DEPTH,
  METRIC_SLOTS,
  MOTIF_PLATES,
  PLATE_DEPTH,
  type FieldSlot,
  type LedgerMetricKey,
} from '@sync/civic/press/field';
import { INTRO_COPY, type IntroCopy } from '@sync/civic/press/Intro.copy';
import type { LedgerMarkKind } from '@sync/civic/press/ledger-marks';
import type { MapReadings } from '@sync/civic/press/map-pins';
import { NO_SCORES, type ScoreSource } from '@sync/civic/press/score-cards';
import { INTRO_SOCIALS } from '@sync/civic/press/socials';
import { OPENING_COPY } from '@sync/civic/press/thesisBeats';
import {
  box,
  card,
  column,
  dot,
  filled,
  inked,
  instrument,
  mark,
  plate,
  row,
  rule,
  runsOf,
  section,
  text,
  sheer,
  veil,
  type Fade,
  type Handoff,
  type Locale,
  type Sheer,
  type Theme,
  type Wash,
} from '../components';
import type { BoxElement, Edges, Element, Style } from '../layout';
import { CSS_REM, CSS_TIMING, fluid, type Fluid } from '../tokens';
import type { FrameSize } from './home';

/** The field's readings, as the site's public ledger stats and its desks give them. */
export interface FieldReadings {
  readonly municipalities: number | null;
  readonly knessetTopics: number | null;
  readonly municipalTopics: number | null;
  readonly facebookGroups: number | null;
  readonly facebookPosts: number | null;
  readonly peopleInvolved: number | null;
  readonly bestCity: string | null;
  readonly pressingKnesset: string | null;
  /** Town names for the dust, the map's order. */
  readonly dust: readonly string[];
  /** Every town with open votes, the busiest first: the desk's town band. */
  readonly towns: readonly CivicScope[];
  /** The civic scores the claim's cards stand on. */
  readonly scores: ScoreSource;
  /** The live map: every open municipal topic pinned to its town, and the figures; null while the ledger is not read, or could not be. */
  readonly map: MapReadings | null;
}

export const NO_FIELD: FieldReadings = {
  municipalities: null,
  knessetTopics: null,
  municipalTopics: null,
  facebookGroups: null,
  facebookPosts: null,
  peopleInvolved: null,
  bestCity: null,
  pressingKnesset: null,
  dust: [],
  towns: [],
  scores: NO_SCORES,
  map: null,
};

export interface OpeningInput {
  readonly locale: Locale;
  readonly field: FieldReadings;
  /** The ledger's decisions; none prints the stamped demonstration, as the site does. */
  readonly mandate: readonly MandateDecision[];
}

/** The sheet prints at most this many clauses (MandateSheet). */
const CLAUSES_SHOWN = 6;
const PERCENT = 100;

/**
 * The intro's sizes, as CinematicIntro.module.css and BeatStages.module.css
 * write them: fluid clamps in rem, vw and vh, and plain rems. Read here so
 * the canvas sets the same type at the same places.
 */
const SIZES = {
  /** `--beat-step`; the line is step^3 and the mark step^5 of the type ratio. */
  beatStep: { minRem: 1.05, rem: 0.85, vw: 0.95, maxRem: 1.9 },
  beatLine: 1.728,
  beatMark: 2.488,
  /** `.thesisBeat` row gap, in beat steps. */
  beatGap: 0.55,
  /** `.thesisCopy` inline size: min(92vw, 44rem). */
  copyWidth: { minRem: 0, vw: 92, maxRem: 44 },
  /** `.openingRunway .thesisCopy` margin-inline-end: min(26rem, 30vw). */
  copyYield: { minRem: 0, vw: 30, maxRem: 26 },
  /** `.thesisCopy` translateY: clamp(-5rem, -7svh, -2rem). */
  copyLift: { minRem: 2, vh: 7, maxRem: 5 },
  /** `.thesisScene` padding. */
  scenePad: { minRem: 2, vw: 6, maxRem: 6 },
  /** `.thesisCopy::before`, the paper wash behind the claim: how far past it, each axis. */
  washVertical: { minRem: 2, vw: 5, maxRem: 3.5 },
  washHorizontal: { minRem: 2.5, vw: 7, maxRem: 5 },
  headlineCh: 24,
  ledeCh: 36,
  /** `.openingAside` at lg: inset-inline-end, inline size min(24rem, 28vw). */
  asideEnd: { minRem: 3, vw: 9, maxRem: 11 },
  asideWidth: { minRem: 0, vw: 28, maxRem: 24 },
  /** `.openingAside` below lg: min(88vw, 21rem), margin-block-start 1.4rem. */
  asideNarrowWidth: { minRem: 0, vw: 88, maxRem: 21 },
  asideNarrowGap: 1.4,
  /** `.localeSwitch`: top, left, font. */
  localeTop: { minRem: 1.4, vh: 3.5, maxRem: 2.6 },
  localeLeft: { minRem: 1.25, vw: 4.5, maxRem: 5 },
  localeFont: { minRem: 0.62, vw: 0.78, maxRem: 0.76 },
  localeRulePx: 1.5,
  localePad: 0.24,
  /** `.introBrand`: inset-inline-start, inset-block-end, gap; `.introLogo` font. */
  brandStart: { minRem: 1.5, vw: 4.5, maxRem: 5 },
  brandBottom: { minRem: 3.4, vh: 6, maxRem: 5.4 },
  brandGap: { minRem: 0.9, vw: 1.5, maxRem: 1.5 },
  logoFont: { minRem: 2, vw: 3.2, maxRem: 4 },
  /** `.introSocials`: ring side and gap; the ring's border at 24% ink. */
  socialSide: 1.35,
  socialGap: 0.42,
  socialRing: 0.24,
  /** `.thesisMetricMap`: block insets and inline size min(100% - 4rem, 86rem). */
  mapTop: { minRem: 5, vh: 11, maxRem: 7.5 },
  mapBottom: { minRem: 2.5, vh: 7, maxRem: 5 },
  mapGutter: 4,
  mapMaxRem: 86,
  /** `.ledgerMetric`: inline size min(17vw, 15rem), padding-block-start. */
  metricWidth: { minRem: 0, vw: 17, maxRem: 15 },
  metricPad: 1.45,
  /** The pin head and its leader. */
  pinSide: 0.6,
  pinStart: 0.1,
  leaderTop: 0.68,
  leaderStart: 0.38,
  leaderHeight: 0.62,
  leaderVeil: 0.38,
  /** `.ledgerMetric dt`, at 86% of the soft ink. */
  labelFont: { minRem: 0.58, vw: 0.72, maxRem: 0.75 },
  labelWeight: 750,
  labelVeil: 0.86,
  labelGap: 0.28,
  /** `.ledgerMarkGlyph`: min(9.5vw, 6.4rem), 72% ink. */
  markWidth: { minRem: 0, vw: 9.5, maxRem: 6.4 },
  markVeil: 0.72,
  markGap: 0.42,
  /** `.thesisLedgerMotif .ledgerMetric dd`, and a feature's. */
  figureFont: { minRem: 1.1, vw: 1.75, maxRem: 1.9 },
  figureLead: 0.96,
  featureFont: { minRem: 0.98, vw: 1.35, maxRem: 1.45 },
  featureLead: 1.08,
  featureCh: 20,
  /** `.dustMark`: mono, its red dot, its gap. */
  dustFont: 0.55,
  dustDot: 0.4,
  dustGap: 0.32,
  /** `.motifPlate`. */
  plateWidth: { minRem: 7, vw: 13, maxRem: 11.5 },
  plateHeight: { minRem: 5, vw: 9, maxRem: 8 },
  /** The mandate sheet (BeatStages.module.css `.openingAside .mandateSheet`). */
  sheetGap: 0.7,
  sheetPad: { vertical: 1.1, horizontal: 1.2 },
  leadFont: 0.6,
  leadPad: 0.5,
  stampFont: 0.5,
  stampPad: { vertical: 0.05, horizontal: 0.32 },
  stampGap: 0.4,
  clauseGap: 0.7,
  clausePad: 0.55,
  clauseRuleVeil: 0.3,
  shareWidth: 3,
  shareFont: 1.15,
  shareUnitFont: 0.5,
  bodyGap: 0.3,
  positionFont: 0.92,
  positionLead: 1.14,
  figuresFont: 0.54,
  trackHeight: 0.28,
  trackVeil: 0.12,
} as const;

/** The site's `.introLogo`, `.thesisWordmark` and `.clauseShare b` weight. */
const WORDMARK_WEIGHT = 900;
const WORDMARK_LEAD = 1.18;
const LOGO_LEAD = 1;
const LEDE_LEAD = 1.5;
const LEAD_WEIGHT = 800;
const SHARE_UNIT_WEIGHT = 700;

/** The copy's string members: a reading's label is one of them. */
type CopyLine = {
  [K in keyof IntroCopy]: IntroCopy[K] extends string ? K : never;
}[keyof IntroCopy];

const LABELS: Record<LedgerMetricKey, CopyLine> = {
  municipalities: 'metricMunicipalities',
  knessetTopics: 'metricKnessetTopics',
  municipalTopics: 'metricMunicipalTopics',
  facebookGroups: 'metricFacebookGroups',
  facebookPosts: 'metricFacebookPosts',
  peopleInvolved: 'metricPeopleInvolved',
  bestCity: 'metricBestCity',
  pressingKnesset: 'metricPressingKnesset',
};

/** A page's rulers for one frame: CSS px to model px, rem and fluid clamps. */
export interface Rulers {
  readonly t: Theme;
  readonly rem: (n: number) => number;
  readonly fl: (size: Fluid) => number;
  readonly css: { readonly width: number; readonly height: number };
}

export const rulers = (t: Theme, frame: FrameSize): Rulers => {
  const css = { width: frame.width / t.zoom, height: frame.height / t.zoom };
  return {
    t,
    css,
    rem: (n) => n * CSS_REM * t.zoom,
    fl: (size) => fluid(size, css) * t.zoom,
  };
};

/** A slot's insets in a box of `width` × `height`: shares from its edges. */
export const slotInset = (slot: FieldSlot, width: number, height: number): Edges => ({
  [slot.from]: slot.x * width,
  [slot.edge]: slot.y * height,
});

const mono = (r: Rulers, cssPx: number, weight?: number) => r.t.fontPx(cssPx, 'meta', weight);

/** A line of the meta face at a CSS px size. */
const metaLine = (r: Rulers, copy: string, cssPx: number, weight?: number, plain?: 'red') => {
  const font = mono(r, cssPx, weight);
  return text(runsOf(copy, font, plain ?? 'body'), { lineHeight: r.t.lineHeight(font) });
};

function motifs(r: Rulers, width: number, height: number): BoxElement {
  return box(
    { position: 'absolute', inset: { all: 0 } },
    MOTIF_PLATES.map((slot) =>
      veil(
        atDepth(PLATE_DEPTH.opacity, slot.depth),
        { position: 'absolute', inset: slotInset(slot, width, height) },
        [plate(slot.kind, { width: r.fl(SIZES.plateWidth), height: r.fl(SIZES.plateHeight) })]
      )
    ),
    { id: 'field:motifs' }
  );
}

function dust(r: Rulers, towns: readonly string[], width: number, height: number): BoxElement {
  const marks = DUST_SLOTS.flatMap((slot, index) => {
    const town = towns[index];
    if (town === undefined) return [];
    const scale = atDepth(DUST_DEPTH.scale, slot.depth);
    const font = mono(r, SIZES.dustFont * CSS_REM * scale, SHARE_UNIT_WEIGHT);
    return [
      veil(
        atDepth(DUST_DEPTH.opacity, slot.depth),
        {
          position: 'absolute',
          inset: slotInset(slot, width, height),
          scaled: { by: scale, origin: DEPTH_ORIGIN },
        },
        [
          row({ align: 'center', gap: r.rem(SIZES.dustGap * scale) }, [
            dot(r.rem(SIZES.dustDot * scale), 'red'),
            inked('soft', {}, [text(runsOf(town, font), { lineHeight: r.t.lineHeight(font) })]),
          ]),
        ]
      ),
    ];
  });
  return box({ position: 'absolute', inset: { all: 0 } }, marks, { id: 'field:dust' });
}

/** `.openingRunway .thesisLedger`: the field stands back at this opacity (CinematicIntro.module.css). */
const LEDGER_GROUND = 0.62;

/**
 * `thesis-metric-pulse` (CinematicIntro.module.css): a ring spreads from each
 * pin head over 2.8 s ease-out, 0.26 of the red to none by 70%, the head's
 * own shadow at 0.22 between; each reading's 0.13 s behind the one before
 * (`--metric-delay`, CinematicIntro.tsx).
 */
const PIN_PULSE = {
  ms: 2800,
  delayStepMs: 130,
  spreadRem: 0.75,
  alpha: 0.26,
  baseAlpha: 0.22,
  spreadAt: 0.7,
} as const;

/** A pin head's pulse: a shadow about the head, in the red, under the reading's veil and the field's fade. */
const pinPulse = (r: Rulers, key: string, index: number, side: number, scale: number): Wash => {
  const spread = r.rem(PIN_PULSE.spreadRem * scale);
  const out = { spread, scale: 1, alpha: 0 };
  return {
    kind: 'wash',
    id: `field:${key}:pulse`,
    tint: 'red',
    shape: 'shadow',
    radius: side / 2,
    width: 0,
    loop: {
      ms: PIN_PULSE.ms,
      delayMs: index * PIN_PULSE.delayStepMs,
      timing: CSS_TIMING.easeOut,
      alternate: false,
      base: { spread: 0, scale: 1, alpha: PIN_PULSE.baseAlpha },
      frames: [
        { at: 0, values: { spread: 0, scale: 1, alpha: PIN_PULSE.alpha } },
        { at: PIN_PULSE.spreadAt, values: out },
        { at: 1, values: out },
      ],
    },
    held: null,
  };
};

/**
 * `ledger-gauge-pulse` (CinematicIntro.module.css): the ring and the trace
 * dim as wholes - their strokes carry the reading - to 0.68 at 55% and back,
 * over 3.1 s ease-in-out, from mount; the other instruments keep still here.
 */
const GAUGE_PULSE = { ms: 3100, at: 0.55, alpha: 0.68 } as const;
const GAUGES: ReadonlySet<LedgerMarkKind> = new Set(['ring', 'trace']);

/** A gauge's pulse: a fade over its instrument, under the reading's veil and the field's. */
const gaugePulse = (key: string): Fade => ({
  kind: 'fade',
  id: `field:${key}:gauge`,
  alpha: 1,
  loop: {
    ms: GAUGE_PULSE.ms,
    delayMs: 0,
    timing: CSS_TIMING.easeInOut,
    alternate: false,
    base: { alpha: 1 },
    frames: [{ at: GAUGE_PULSE.at, values: { alpha: GAUGE_PULSE.alpha } }],
  },
});

function reading(
  r: Rulers,
  words: IntroCopy,
  field: FieldReadings,
  metric: (typeof LEDGER_METRICS)[number],
  index: number,
  slot: FieldSlot,
  width: number,
  height: number
): BoxElement {
  const scale = atDepth(METRIC_DEPTH.scale, slot.depth);
  const opacity = atDepth(METRIC_DEPTH.opacity, slot.depth);
  const value = field[metric.key];
  const feature = metric.kind === 'plate';
  const figureFont = r.t.fontPx(
    (r.fl(feature ? SIZES.featureFont : SIZES.figureFont) * scale) / r.t.zoom,
    'display',
    WORDMARK_WEIGHT
  );
  const labelFont = r.t.fontPx(
    (r.fl(SIZES.labelFont) * scale) / r.t.zoom,
    'body',
    SIZES.labelWeight
  );
  const shown =
    value === null ? '-' : typeof value === 'number' ? formatCount(value, r.t.locale) : value;
  const counted = typeof value === 'number' ? value : null;
  const pinSide = r.rem(SIZES.pinSide * scale);
  const pin = dot(
    pinSide,
    'red',
    { position: 'absolute', inset: { top: 0, start: r.rem(SIZES.pinStart * scale) } },
    { motion: { loop: pinPulse(r, metric.key, index, pinSide, scale) } }
  );
  const leader = veil(
    SIZES.leaderVeil,
    {
      position: 'absolute',
      inset: { top: r.rem(SIZES.leaderTop * scale), start: r.rem(SIZES.leaderStart * scale) },
    },
    [rule(r.t, 'hair', { width: r.t.rule('hair'), height: r.rem(SIZES.leaderHeight * scale) })]
  );
  return veil(
    opacity,
    {
      position: 'absolute',
      inset: slotInset(slot, width, height),
      scaled: { by: scale, origin: DEPTH_ORIGIN },
      width: r.fl(SIZES.metricWidth) * scale,
      padding: { top: r.rem(SIZES.metricPad * scale) },
      align: 'start',
    },
    [
      pin,
      leader,
      inked('soft', { margin: { bottom: r.rem(SIZES.labelGap * scale) } }, [
        veil(SIZES.labelVeil, {}, [
          text(runsOf(words[LABELS[metric.key]], labelFont), {
            lineHeight: r.t.lineHeight(labelFont),
          }),
        ]),
      ]),
      veil(SIZES.markVeil, { margin: { bottom: r.rem(SIZES.markGap * scale) } }, [
        instrument(
          r.fl(SIZES.markWidth) * scale,
          metric.kind,
          counted,
          {},
          {
            id: `field:${metric.key}:mark`,
            live: true,
            ...(GAUGES.has(metric.kind) ? { motion: { fade: gaugePulse(metric.key) } } : {}),
          }
        ),
      ]),
      text(runsOf(shown, figureFont), {
        lineHeight: figureFont.sizePx * (feature ? SIZES.featureLead : SIZES.figureLead),
        ...(feature ? { style: { maxWidth: r.t.ch(figureFont, SIZES.featureCh) } } : {}),
      }),
    ],
    { id: `field:${metric.key}` }
  );
}

/** The ledger field behind the claim: plates, dust, then the readings in their map. */
function ledgerField(
  r: Rulers,
  words: IntroCopy,
  field: FieldReadings,
  frame: FrameSize
): BoxElement {
  const top = r.fl(SIZES.mapTop);
  const bottom = r.fl(SIZES.mapBottom);
  const mapWidth = Math.min(frame.width - r.rem(SIZES.mapGutter), r.rem(SIZES.mapMaxRem));
  const mapHeight = Math.max(0, frame.height - top - bottom);
  const side = (frame.width - mapWidth) / 2;
  const map = box(
    { position: 'absolute', inset: { top, bottom, left: side, right: side } },
    LEDGER_METRICS.flatMap((metric, index) => {
      const slot = METRIC_SLOTS.at(index);
      return slot ? [reading(r, words, field, metric, index, slot, mapWidth, mapHeight)] : [];
    }),
    { id: 'field:map' }
  );
  // The site's ground opacity on the whole field (0.62) is a fade, not a
  // veil: under it every reading would fall below the floor (bench29).
  return box(
    { position: 'absolute', inset: { all: 0 } },
    [motifs(r, frame.width, frame.height), dust(r, field.dust, frame.width, frame.height), map],
    { id: 'field', motion: { fade: { kind: 'fade', id: 'field:ground', alpha: LEDGER_GROUND } } }
  );
}

/** The wordmark: the brand's name, its period in the red. */
const wordmark = (r: Rulers, words: IntroCopy, cssPx: number, lead: number, id: string) => {
  const font = r.t.fontPx(cssPx, 'display', WORDMARK_WEIGHT);
  return text(
    [
      { text: words.brandName, font, key: 'body' },
      { text: '.', font, key: 'red' },
    ],
    { lineHeight: font.sizePx * lead, textAlign: 'center' },
    { id }
  );
};

/**
 * `.thesisCopy::before`: the paper at 0.74 behind the claim, its edges
 * dissolving over 13% of its width and 15% of its height (two linear-gradient
 * masks intersected), so the field shows through it.
 */
const CLAIM_WASH: Sheer = { alpha: 0.74, feather: { x: 0.13, y: 0.15 } };

/** The claim: wordmark, headline, standfirst, centred on the beat step, on its sheer paper wash. */
function claim(r: Rulers, locale: Locale, words: IntroCopy, wide: boolean): BoxElement {
  const opening = OPENING_COPY[locale];
  const step = r.fl(SIZES.beatStep) / r.t.zoom;
  const line = r.t.fontPx(step * SIZES.beatLine, 'display');
  const lede = r.t.fontPx(step, 'body');
  const washV = r.fl(SIZES.washVertical);
  const washH = r.fl(SIZES.washHorizontal);
  return column(
    {
      align: 'center',
      gap: r.t.zoom * step * SIZES.beatGap,
      width: r.fl(SIZES.copyWidth),
      maxWidth: '100%',
      position: 'relative',
      ...(wide
        ? {
            margin: { end: r.fl(SIZES.copyYield) },
            inset: { top: -r.fl(SIZES.copyLift) },
          }
        : {}),
    },
    [
      ...(wide
        ? [
            sheer(
              CLAIM_WASH,
              {
                position: 'absolute',
                inset: { top: -washV, bottom: -washV, left: -washH, right: -washH },
              },
              [],
              { id: 'claim:wash' }
            ),
          ]
        : []),
      wordmark(r, words, step * SIZES.beatMark, WORDMARK_LEAD, 'wordmark'),
      text(
        runsOf(opening.headline, line),
        {
          lineHeight: line.sizePx * WORDMARK_LEAD,
          textAlign: 'center',
          balance: 0.5,
          style: { maxWidth: r.t.ch(line, SIZES.headlineCh) },
        },
        { id: 'headline' }
      ),
      inked('soft', { maxWidth: r.t.ch(lede, SIZES.ledeCh) }, [
        text(
          runsOf(opening.standfirst, lede),
          { lineHeight: lede.sizePx * LEDE_LEAD, textAlign: 'center', balance: 0.5 },
          { id: 'standfirst' }
        ),
      ]),
    ],
    { id: 'claim' }
  );
}

/** One clause of the mandate: the share in red over its unit, the position, the figures, the track. */
function clause(r: Rulers, locale: Locale, decision: MandateDecision, first: boolean): BoxElement {
  const stage = STAGE_COPY[locale];
  const shareFont = r.t.fontPx(SIZES.shareFont * CSS_REM, 'display', WORDMARK_WEIGHT);
  const positionFont = r.t.fontPx(SIZES.positionFont * CSS_REM, 'display', WORDMARK_WEIGHT);
  const share = Math.min(1, Math.max(0, decision.share / PERCENT));
  const trackHeight = r.rem(SIZES.trackHeight);
  const track = box({ height: trackHeight, alignSelf: 'stretch' }, [
    veil(SIZES.trackVeil, { position: 'absolute', inset: { all: 0 } }, [
      rule(r.t, 'hair', { height: trackHeight }),
    ]),
    filled('red', { width: `${Math.round(share * PERCENT)}%`, height: trackHeight }, []),
  ]);
  return column(
    { padding: { vertical: r.rem(SIZES.clausePad) }, alignSelf: 'stretch' },
    [
      ...(first
        ? []
        : [
            veil(
              SIZES.clauseRuleVeil,
              { position: 'absolute', inset: { top: 0, left: 0, right: 0 } },
              [rule(r.t, 'hair')]
            ),
          ]),
      row({ gap: r.rem(SIZES.clauseGap), align: 'start' }, [
        column({ align: 'center', minWidth: r.rem(SIZES.shareWidth), shrink: 0 }, [
          text(runsOf(`${decision.share}%`, shareFont, 'red'), { lineHeight: shareFont.sizePx }),
          inked('soft', {}, [
            metaLine(r, stage.mandateShareUnit, SIZES.shareUnitFont * CSS_REM, SHARE_UNIT_WEIGHT),
          ]),
        ]),
        column({ gap: r.rem(SIZES.bodyGap), grow: 1, shrink: 1, minWidth: 0 }, [
          text(runsOf(decision.position, positionFont), {
            lineHeight: positionFont.sizePx * SIZES.positionLead,
          }),
          inked('soft', {}, [
            metaLine(
              r,
              `${formatCount(decision.ballots, locale)} ${stage.ballotsUnit} · ${decision.municipality}`,
              SIZES.figuresFont * CSS_REM
            ),
          ]),
          track,
        ]),
      ]),
    ],
    { id: `mandate:${decision.voteId}` }
  );
}

/** The mandate sheet: the lead, the stamp when demonstrated, the clauses ruled apart. */
function mandateSheet(
  r: Rulers,
  locale: Locale,
  mandate: readonly MandateDecision[],
  style: Style
): BoxElement {
  const stage = STAGE_COPY[locale];
  const demo = mandate.length === 0;
  const shown = (demo ? DEMO_MANDATE : mandate).slice(0, CLAUSES_SHOWN);
  const stampFont = mono(r, SIZES.stampFont * CSS_REM, LEAD_WEIGHT);
  const lead = column({ alignSelf: 'stretch', padding: { bottom: r.rem(SIZES.leadPad) } }, [
    row({ align: 'center', gap: r.rem(SIZES.stampGap) }, [
      metaLine(r, stage.mandateLead, SIZES.leadFont * CSS_REM, LEAD_WEIGHT, 'red'),
      ...(demo
        ? [
            filled(
              'red',
              {
                padding: {
                  vertical: r.rem(SIZES.stampPad.vertical),
                  horizontal: r.rem(SIZES.stampPad.horizontal),
                },
              },
              [text(runsOf(stage.demoStamp, stampFont), { lineHeight: r.t.lineHeight(stampFont) })],
              { id: 'mandate:stamp' }
            ),
          ]
        : []),
    ]),
    rule(r.t, 'rule', { margin: { top: r.rem(SIZES.leadPad) } }),
  ]);
  return card(
    r.t,
    'rule',
    {
      flow: 'column',
      gap: r.rem(SIZES.sheetGap),
      padding: {
        vertical: r.rem(SIZES.sheetPad.vertical),
        horizontal: r.rem(SIZES.sheetPad.horizontal),
      },
      ...style,
    },
    [
      lead,
      column(
        { alignSelf: 'stretch' },
        shown.map((decision, index) => clause(r, locale, decision, index === 0))
      ),
    ],
    { id: 'mandate' }
  );
}

/** The locale switch at the top left: the other locale's label over a red rule. */
function localeSwitch(r: Rulers, locale: Locale, words: IntroCopy): BoxElement {
  const font = mono(r, r.fl(SIZES.localeFont) / r.t.zoom, LEAD_WEIGHT);
  const other: Locale = locale === 'he' ? 'en' : 'he';
  return column(
    {
      position: 'absolute',
      inset: { top: r.fl(SIZES.localeTop), left: r.fl(SIZES.localeLeft) },
      padding: { bottom: r.rem(SIZES.localePad) },
    },
    [
      text(runsOf(words.localeSwitchLabel.toUpperCase(), font), {
        lineHeight: r.t.lineHeight(font),
      }),
      filled('red', { height: SIZES.localeRulePx * r.t.zoom, alignSelf: 'stretch' }, []),
    ],
    {
      id: 'locale',
      meta: { role: 'choice', target: { kind: 'acts', act: 'locale', locale: other } },
    }
  );
}

/** The brand at the bottom start: the small wordmark and the social rings. */
function brand(r: Rulers, words: IntroCopy): BoxElement {
  const side = r.rem(SIZES.socialSide);
  const socials = row(
    { align: 'center', gap: r.rem(SIZES.socialGap) },
    INTRO_SOCIALS.map((social) =>
      box({ width: side, height: side }, [veil(SIZES.socialRing, {}, [mark(r.t, 'circle', 0)])], {
        id: `social:${social.icon}`,
        meta: { role: 'choice', target: { kind: 'visits', url: social.href } },
      })
    ),
    { id: 'socials' }
  );
  return row(
    {
      position: 'absolute',
      inset: { start: r.fl(SIZES.brandStart), bottom: r.fl(SIZES.brandBottom) },
      align: 'center',
      gap: r.fl(SIZES.brandGap),
    },
    [wordmark(r, words, r.fl(SIZES.logoFont) / r.t.zoom, LOGO_LEAD, 'brand:wordmark'), socials],
    { id: 'brand' }
  );
}

/**
 * The homepage's handoff (HomepageExperience.tsx:119-155): the site layer
 * rises over the opening scaled from 0.985 to 1 with its shadow from
 * `0 -28px 70px` at 0.16 to `0 -12px 38px` at 0, both on a 0.75 s scrub
 * over the layer's `top bottom` to `top top`, eased none, in rgb(20, 17, 14).
 */
export const HANDOFF: Handoff = {
  scrubMs: 750,
  scaleFrom: 0.985,
  shadowFrom: { y: -28, blur: 70, alpha: 0.16 },
  shadowTo: { y: -12, blur: 38, alpha: 0 },
  shade: 'shade',
};

/** The opening: one full-height sheet, the field behind the claim and the sheet at lg. */
export function opening(t: Theme, frame: FrameSize, input: OpeningInput): BoxElement {
  const r = rulers(t, frame);
  const { locale } = input;
  const words = INTRO_COPY[locale];
  const wide = t.breakpoint(frame.width) === 'lg' || t.breakpoint(frame.width) === 'xl';
  const pad = r.fl(SIZES.scenePad);
  const sheet = wide
    ? column(
        {
          position: 'absolute',
          inset: { top: 0, bottom: 0, end: r.fl(SIZES.asideEnd) },
          justify: 'center',
          width: r.fl(SIZES.asideWidth),
        },
        [mandateSheet(r, locale, input.mandate, {})],
        { id: 'aside' }
      )
    : mandateSheet(r, locale, input.mandate, {
        width: r.fl(SIZES.asideNarrowWidth),
        maxWidth: '100%',
        margin: { top: r.rem(SIZES.asideNarrowGap) },
      });
  const children: Element[] = [
    ...(wide ? [ledgerField(r, words, input.field, frame)] : []),
    claim(r, locale, words, wide),
    sheet,
    localeSwitch(r, locale, words),
    brand(r, words),
  ];
  return section(
    t,
    {
      id: 'opening',
      full: true,
      frameHeight: frame.height,
      style: { padding: pad, justify: 'center', align: 'center', maxWidth: '100%' },
      handoff: HANDOFF,
    },
    children
  );
}
