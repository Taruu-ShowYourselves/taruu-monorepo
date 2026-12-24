/**
 * The home's score section as data (docs/HOME_CANVAS_BUILD.md §4.4): what each body prints,
 * from its read, and the scales the reader's own try-it runs on. Pure: no React, no reads.
 *
 * The Knesset prints its own reading (`government_civic_stats()`). The home is the same page
 * for every reader, so the municipality is the field of authorities (`municipality_civic_stats()`):
 * each score is the median of the authorities measured on it, an unmeasured authority left
 * out rather than counted as zero (`median`). Every figure is read; a score that is not
 * measured is null and prints as unmeasured, never as a sample.
 */
import { KNESSET_SCOPE } from '@sync/shared/constants';
import type { GovernmentCivicStats, MunicipalityCivicStats } from '@sync/shared/contracts';
import { scoreArithmetic } from '@sync/civic/living-consensus/claims';
import { median, scoreBand } from '@sync/civic/living-consensus/score';
import type { Family } from '@sync/design-tokens/uxy/policy';
import type { SignedScore } from '@/components/press/bento/parts';
import type {
  BodyCopy,
  CityAxisKey,
  GovAxisKey,
  ScoreBodyKey,
  ScoreFigureKey,
  ScoreSectionCopy,
} from '@sync/civic/press/ScoreSection.copy';

/* ---- the bodies' methods --------------------------------------------------- */

/** The axes each body prints, in order: what the overall rests on first, then the context. */
export const AXES = {
  gov: ['representation', 'trust', 'engagement', 'agreement'],
  city: ['engagement', 'agreement', 'satisfaction'],
} as const satisfies { gov: readonly GovAxisKey[]; city: readonly CityAxisKey[] };

/**
 * The score's method as the two RPCs compute it: the one table the section prints its weights
 * from and the reader's try-it runs on. The SQL owns every value; each is mirrored from the
 * newest migration that defines its function, named here, and `score-method.contract.test.ts`
 * reads those migrations and fails when a value no longer appears in the formula it mirrors.
 *
 * - `scale`: a 0-to-1 index onto the signed scale, `x * 200 - 100`. Both functions.
 * - `weights.gov`: what the Knesset's overall rests on, `government_civic_stats()`,
 *   20260811000001_government_roster.sql (the `weights` CTE and the overall's sum).
 * - `weights.city`: what an authority's overall rests on, `municipality_civic_stats()`,
 *   20260902000004_civic_score_unmeasured_reach.sql (the `idx` weight and the overall's sum).
 *   Each function reweights over the parts it has measured.
 * - `fullReach`: the registered share of an authority's residents at which reach is full,
 *   `/ 0.10`. 20260902000004.
 * - `engagement`: how an authority's engagement blends its halves,
 *   `0.5 * reach + 0.5 * activity`. 20260902000004.
 * - `rating`: a 1-to-5 rating onto 0 to 1, `(rating - 1) / 4`: the Knesset's trust in
 *   20260811000001, an authority's satisfaction in 20260902000004.
 */
export const SCORE_METHOD = {
  scale: { span: 200, offset: 100 },
  weights: {
    gov: { representation: 0.65, trust: 0.35 },
    city: { engagement: 0.4, agreement: 0.35, satisfaction: 0.25 },
  },
  fullReach: 0.1,
  engagement: { reach: 0.5, activity: 0.5 },
  rating: { floor: 1, span: 4 },
} as const satisfies {
  scale: { span: number; offset: number };
  weights: {
    gov: Partial<Record<GovAxisKey, number>>;
    city: Partial<Record<CityAxisKey, number>>;
  };
  fullReach: number;
  engagement: { reach: number; activity: number };
  rating: { floor: number; span: number };
};

/** The authority's field each city axis reads. */
const CITY_FIELDS = {
  engagement: 'engagementScore',
  agreement: 'cooperationScore',
  satisfaction: 'satisfactionScore',
} as const satisfies Record<CityAxisKey, keyof MunicipalityCivicStats>;

/* ---- the view ------------------------------------------------------------------ */

/** A read figure, as the section prints it; `null` where the axis has nothing measured yet. */
export interface FigureView {
  readonly key: ScoreFigureKey;
  readonly value: number | null;
  /** The value as the locale writes it; null prints the copy's `noFigure`. */
  readonly text: string | null;
}

/** The picture an axis's panel draws from its read, in whole percentages. */
export type PictureView =
  | { readonly kind: 'matched'; readonly alike: number; readonly unlike: number }
  | { readonly kind: 'turnout'; readonly voted: number };

export interface AxisView<Axis extends string> {
  readonly key: Axis;
  readonly score: number | null;
  readonly figures: readonly FigureView[];
  readonly picture: PictureView | null;
}

export interface PartView<Axis extends string> {
  readonly key: Axis;
  /** Its weight in the overall, a whole percentage. */
  readonly percent: number;
  readonly score: number | null;
}

interface BodyBase<Kind extends ScoreBodyKey, Axis extends string> {
  readonly kind: Kind;
  readonly overall: number | null;
  readonly parts: readonly PartView<Axis>[];
  readonly axes: readonly AxisView<Axis>[];
}

export type GovView = BodyBase<'gov', GovAxisKey>;

export interface CityView extends BodyBase<'city', CityAxisKey> {
  /** Authorities with an overall score: the median's population. */
  readonly measured: number;
  readonly authorities: number;
}

export type BodyView = GovView | CityView;

/** A count as the locale writes it. */
export type CountFormat = (value: number) => string;

const figureOf =
  (format: CountFormat) =>
  (key: ScoreFigureKey, value: number): FigureView => ({ key, value, text: format(value) });

/** `part` of `whole` as a whole percentage, 0 to 100; null with no whole. */
export const shareOf = (part: number, whole: number): number | null =>
  whole > 0 ? Math.min(100, Math.max(0, Math.round((part / whole) * 100))) : null;

const partsOf = <Axis extends string>(
  weights: Partial<Record<Axis, number>>,
  scoreOf: (axis: Axis) => number | null
): PartView<Axis>[] =>
  (Object.entries(weights) as [Axis, number][]).map(([key, weight]) => ({
    key,
    percent: Math.round(weight * 100),
    score: scoreOf(key),
  }));

/**
 * The Knesset as the house's read gives it: its scores as `houseAxes` reads them, the
 * representation as `scoreArithmetic` computes it (unmeasured while nothing is matched).
 * `null` stats (no row before the first roster sync) print every axis unmeasured and no figure.
 */
export function govView(
  stats: GovernmentCivicStats | null,
  house: readonly SignedScore[],
  format: CountFormat
): GovView {
  const figure = figureOf(format);
  const scoreOf = (key: string) => house.find((axis) => axis.key === key)?.score ?? null;
  const scores: Record<GovAxisKey, number | null> = {
    representation: scoreArithmetic(stats).representation,
    trust: scoreOf('trust'),
    engagement: scoreOf('engagement'),
    agreement: scoreOf('agreement'),
  };
  const alike = stats ? shareOf(stats.agreedItems, stats.matchedItems) : null;
  const voted = stats ? shareOf(stats.activeParticipants, stats.platformUsers) : null;
  const read = <T>(value: (s: GovernmentCivicStats) => T): T | null =>
    stats === null ? null : value(stats);

  /* Trust is unmeasured exactly when no review is published (the RPC averages the published
     ones), so an unmeasured house has 0 ratings and no average; a measured one's count and
     average are not in the read, and are withheld. */
  const unratedHouse = stats !== null && scores.trust === null;
  const figures: Record<GovAxisKey, readonly FigureView[]> = {
    representation:
      read((s) => [figure('matched', s.matchedItems), figure('agreed', s.agreedItems)]) ?? [],
    trust: unratedHouse ? [{ key: 'average', value: null, text: null }, figure('ratings', 0)] : [],
    engagement:
      read((s) => [figure('registered', s.platformUsers), figure('voted', s.activeParticipants)]) ??
      [],
    agreement:
      read((s) => [figure('open', s.openTopics), figure('ballots', s.ballotsCounted)]) ?? [],
  };
  const pictures: Record<GovAxisKey, PictureView | null> = {
    representation: alike === null ? null : { kind: 'matched', alike, unlike: 100 - alike },
    trust: null,
    engagement: voted === null ? null : { kind: 'turnout', voted },
    agreement: null,
  };

  return {
    kind: 'gov',
    overall: scoreOf('overall'),
    parts: partsOf<GovAxisKey>(SCORE_METHOD.weights.gov, (axis) => scores[axis]),
    axes: AXES.gov.map((key) => ({
      key,
      score: scores[key],
      figures: figures[key],
      picture: pictures[key],
    })),
  };
}

/** The field of authorities: each score the median of those measured on it. */
export function cityView(stats: readonly MunicipalityCivicStats[], format: CountFormat): CityView {
  const figure = figureOf(format);
  const field = stats.filter((authority) => authority.municipality !== KNESSET_SCOPE);
  const measuredOn = (values: readonly (number | null)[]) =>
    values.filter((value) => value !== null).length;
  const column = (axis: CityAxisKey) => field.map((authority) => authority[CITY_FIELDS[axis]]);
  const scores = Object.fromEntries(
    AXES.city.map((axis) => [axis, median(column(axis))])
  ) as Record<CityAxisKey, number | null>;
  const overalls = field.map((authority) => authority.overallScore);

  return {
    kind: 'city',
    overall: median(overalls),
    measured: measuredOn(overalls),
    authorities: field.length,
    parts: partsOf<CityAxisKey>(SCORE_METHOD.weights.city, (axis) => scores[axis]),
    axes: AXES.city.map((key) => ({
      key,
      score: scores[key],
      figures: [figure('measured', measuredOn(column(key))), figure('authorities', field.length)],
      picture: null,
    })),
  };
}

/**
 * Where each body's calls lead (locale-relative paths for `navHref`): deciding opens the
 * ballots that make the score, the profiles open the pages of the people and the places scored.
 */
export const BODY_LINKS = {
  gov: { decide: 'knesset', profiles: 'government' },
  city: { decide: 'votes', profiles: 'explore#muni-index' },
} as const satisfies Record<ScoreBodyKey, { readonly decide: string; readonly profiles: string }>;

/* ---- the panels' colours ----------------------------------------------------------- */

/**
 * The hue family each axis's open panel wears, as the board draws it (`Score-D-s6q3`, its
 * `BODY` and `SUBJECTS` panels): the family's text band as the fill, white words on it.
 * Representation is the board's blue, trust purple, engagement red, agreement amber; an
 * authority's satisfaction is the board's municipal trust, purple. A colour names the axis,
 * never its score: the chips keep the status scale.
 */
export const AXIS_FAMILY = {
  representation: 'blue',
  trust: 'purple',
  engagement: 'red',
  agreement: 'amber',
  satisfaction: 'purple',
} as const satisfies Readonly<Record<GovAxisKey | CityAxisKey, Family>>;

/** The family of an axis's panel. */
export const familyOfAxis = (axis: string): Family => {
  const families: Readonly<Record<string, Family>> = AXIS_FAMILY;
  const family = families[axis];
  if (family === undefined) throw new Error(`score section: no family for the axis ${axis}`);
  return family;
};

/* ---- what the section says about a body ---------------------------------------- */

/** How a score reads at a glance: the sheet's status scale (good, mid, bad), or unmeasured. */
export type Tone = 'good' | 'mid' | 'bad' | 'none';

const TONES = { up: 'good', down: 'bad', flat: 'mid', none: 'none' } as const satisfies Record<
  ReturnType<typeof scoreBand>,
  Tone
>;

/** A score's tone: its band (`scoreBand`; the ±12 dead band is the scale's middle, `mid`). */
export const toneOf = (score: number | null): Tone => TONES[scoreBand(score)];

/** The body's words, typed by its axes. */
export function bodyCopy(view: GovView, copy: ScoreSectionCopy): BodyCopy<GovAxisKey>;
export function bodyCopy(view: CityView, copy: ScoreSectionCopy): BodyCopy<CityAxisKey>;
export function bodyCopy(view: BodyView, copy: ScoreSectionCopy): BodyCopy<string>;
export function bodyCopy(view: BodyView, copy: ScoreSectionCopy): BodyCopy<string> {
  return view.kind === 'gov' ? copy.bodies.gov : copy.bodies.city;
}

/** The words of one axis of a body. */
export const axisCopy = (view: BodyView, axis: string, copy: ScoreSectionCopy) => {
  const words = bodyCopy(view, copy).axes as Readonly<
    Record<string, BodyCopy<string>['axes'][string]>
  >;
  const found = words[axis];
  if (found === undefined)
    throw new Error(`score section: no words for the ${view.kind} axis ${axis}`);
  return found;
};

/**
 * The overall card's note: what the score rests on, then what is still missing. The
 * Knesset names the parts it has not measured; the field says whose median it prints.
 */
export function overallNote(view: BodyView, copy: ScoreSectionCopy): string {
  const words = bodyCopy(view, copy);
  const named = view.parts.map((part) => ({
    name: axisCopy(view, part.key, copy).name,
    percent: part.percent,
    measured: part.score !== null,
  }));
  const restsOn = words.restsOn(named);
  if (view.kind === 'city') {
    return `${restsOn} ${view.measured > 0 ? copy.medianOf(String(view.measured)) : copy.noAuthority}`;
  }
  const missing = named.filter((part) => !part.measured).map((part) => part.name);
  const present = named.filter((part) => part.measured).map((part) => part.name);
  const tail =
    present.length === 0
      ? copy.noneMeasured(named.length)
      : missing.length > 0
        ? copy.partial(missing, present)
        : (words.whole ?? '');
  return `${restsOn} ${tail}`.trim();
}

/* ---- the reader's try-it ---------------------------------------------------------- */

/** One input of a try-it: a range over the axis's measured quantity, in its own unit. */
export interface GaugeInput {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** Where it starts: the value the scale reads as 0. */
  readonly start: number;
}

/** An axis's method as the reader can run it: its inputs and the score they give. */
export interface Gauge {
  readonly inputs: readonly GaugeInput[];
  readonly score: (values: readonly number[]) => number;
}

/** Rounded half away from zero, as Postgres `round()` does; never a negative zero. */
const roundScore = (value: number): number => {
  const rounded = Math.sign(value) * Math.round(Math.abs(value));
  return rounded === 0 ? 0 : rounded;
};

/** A share from 0 to 1 on the signed scale, as both RPCs map it (`SCORE_METHOD.scale`). */
export const onScale = (share: number): number =>
  roundScore(Math.min(1, Math.max(0, share)) * SCORE_METHOD.scale.span - SCORE_METHOD.scale.offset);

/** The reach input's top, in percent of the residents: full reach (`SCORE_METHOD.fullReach`). */
const FULL_REACH_PERCENT = SCORE_METHOD.fullReach * 100;

const at = (values: readonly number[], index: number): number => values[index] ?? 0;

const { floor: RATING_FLOOR, span: RATING_SPAN } = SCORE_METHOD.rating;

const RATING: Gauge = {
  inputs: [
    {
      min: RATING_FLOOR,
      max: RATING_FLOOR + RATING_SPAN,
      step: 0.1,
      start: RATING_FLOOR + RATING_SPAN / 2,
    },
  ],
  score: (values) => onScale((at(values, 0) - RATING_FLOOR) / RATING_SPAN),
};

const MAJORITY: Gauge = {
  inputs: [{ min: 50, max: 100, step: 1, start: 75 }],
  score: (values) => onScale((2 * at(values, 0)) / 100 - 1),
};

/**
 * Every axis's scale, mirrored from its RPC so the reader can move its input and see the
 * score it gives. The anchors the copy states (−100, 0, +100) are held by the tests.
 */
export const GAUGES = {
  gov: {
    representation: {
      inputs: [{ min: 0, max: 10, step: 1, start: 5 }],
      score: (values) => onScale(at(values, 0) / 10),
    },
    trust: RATING,
    engagement: {
      inputs: [{ min: 0, max: 100, step: 1, start: 50 }],
      score: (values) => onScale(at(values, 0) / 100),
    },
    agreement: MAJORITY,
  },
  city: {
    engagement: {
      inputs: [
        { min: 0, max: FULL_REACH_PERCENT, step: 0.5, start: FULL_REACH_PERCENT / 2 },
        { min: 0, max: 100, step: 1, start: 50 },
      ],
      score: (values) =>
        onScale(
          SCORE_METHOD.engagement.reach * Math.min(at(values, 0) / FULL_REACH_PERCENT, 1) +
            SCORE_METHOD.engagement.activity * (at(values, 1) / 100)
        ),
    },
    agreement: MAJORITY,
    satisfaction: RATING,
  },
} as const satisfies {
  gov: Record<GovAxisKey, Gauge>;
  city: Record<CityAxisKey, Gauge>;
};

/** The gauge of one axis of a body. */
export const gaugeOf = (body: ScoreBodyKey, axis: string): Gauge => {
  const gauges: Readonly<Record<string, Gauge>> = GAUGES[body];
  const found = gauges[axis];
  if (found === undefined) throw new Error(`score section: no scale for the ${body} axis ${axis}`);
  return found;
};

/* ---- the pictures -------------------------------------------------------------------- */

export type Direction = 'rtl' | 'ltr';

/** A mark of a picture, in its viewBox's units. */
export interface Dot {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly tone: Tone;
}

/**
 * A hundred marks, one for each percent, in rows of twenty: the picture both panels draw.
 * Not a chamber: the page's hemicycles are the Knesset's seats, and a share is not a seat.
 */
export const PERCENT_GRID = { perRow: 20, marks: 100, pitch: 30, r: 11 } as const;

/** The grid's viewBox. */
export const percentFrame = {
  width: PERCENT_GRID.perRow * PERCENT_GRID.pitch,
  height: (PERCENT_GRID.marks / PERCENT_GRID.perRow) * PERCENT_GRID.pitch,
} as const;

const mirrored = (x: number, direction: Direction): number =>
  direction === 'rtl' ? x : percentFrame.width - x;

/** The marks: `start` good from the reading side, `end` bad from the far end, the rest empty. */
export const percentDots = (start: number, end: number, direction: Direction): readonly Dot[] => {
  const { perRow, marks, pitch, r } = PERCENT_GRID;
  return Array.from({ length: marks }, (_, index) => ({
    x: mirrored(percentFrame.width - pitch / 2 - (index % perRow) * pitch, direction),
    y: pitch / 2 + Math.floor(index / perRow) * pitch,
    r,
    tone: index < start ? 'good' : marks - 1 - index < end ? 'bad' : 'none',
  }));
};

/** The marks a panel's picture draws. */
export const pictureDots = (picture: PictureView, direction: Direction): readonly Dot[] =>
  picture.kind === 'matched'
    ? percentDots(picture.alike, picture.unlike, direction)
    : percentDots(picture.voted, 0, direction);
