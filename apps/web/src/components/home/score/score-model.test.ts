import { describe, expect, it } from 'vitest';
import { KNESSET_SCOPE } from '@sync/shared';
import type { GovernmentCivicStats, MunicipalityCivicStats } from '@sync/shared/contracts';
import { SCORE_SECTION_COPY } from '@sync/civic/press/ScoreSection.copy';
import { GOV_COPY } from '@/components/press/government/copy';
import { houseAxes } from '@/components/press/home/score-sheet';
import {
  AXES,
  AXIS_FAMILY,
  axisCopy,
  cityView,
  GAUGES,
  gaugeOf,
  govView,
  onScale,
  overallNote,
  percentDots,
  percentFrame,
  pictureDots,
  familyOfAxis,
  shareOf,
  toneOf,
} from './score-model';

const format = (value: number) => `#${value}`;

/** The house as the section reads it: its stats, the axes `houseAxes` takes from them. */
const house = (stats: GovernmentCivicStats | null) =>
  govView(stats, houseAxes(stats, GOV_COPY.he), format);

const HOUSE: GovernmentCivicStats = {
  knessetNum: 25,
  members: 120,
  factions: 13,
  openTopics: 210,
  decidedTopics: 392,
  ballotsCounted: 0,
  platformUsers: 3,
  activeParticipants: 0,
  matchedItems: 0,
  agreedItems: 0,
  representationScore: null,
  engagementScore: -100,
  cooperationScore: null,
  trustScore: null,
  overallScore: null,
};

const authority = (overrides: Partial<MunicipalityCivicStats>): MunicipalityCivicStats => ({
  municipality: 'עיר',
  kind: 'municipality',
  residents: null,
  platformUsers: 0,
  activeParticipants: 0,
  openTopics: 0,
  engagementScore: null,
  cooperationScore: null,
  satisfactionScore: null,
  overallScore: null,
  ...overrides,
});

describe('govView', () => {
  it('prints the house as read: an unmatched house has no representation and no picture', () => {
    const view = house(HOUSE);
    expect(view.overall).toBeNull();
    expect(view.axes.map((axis) => axis.key)).toEqual(AXES.gov);
    const [representation, trust, engagement, agreement] = view.axes;
    expect(representation?.score).toBeNull();
    expect(representation?.picture).toBeNull();
    expect(representation?.figures).toEqual([
      { key: 'matched', value: 0, text: '#0' },
      { key: 'agreed', value: 0, text: '#0' },
    ]);
    expect(trust?.figures).toEqual([
      { key: 'average', value: null, text: null },
      { key: 'ratings', value: 0, text: '#0' },
    ]);
    expect(engagement?.score).toBe(-100);
    expect(engagement?.picture).toEqual({ kind: 'turnout', voted: 0 });
    expect(agreement?.figures.map((figure) => figure.key)).toEqual(['open', 'ballots']);
  });

  it('draws the matched items as shares once there are any', () => {
    const view = house({ ...HOUSE, matchedItems: 3, agreedItems: 2, representationScore: 33 });
    expect(view.axes[0]?.score).toBe(33);
    expect(view.axes[0]?.picture).toEqual({ kind: 'matched', alike: 67, unlike: 33 });
  });

  it("withholds trust's figures once the house is rated: the read has no count or average", () => {
    expect(house({ ...HOUSE, trustScore: 20 }).axes[1]?.figures).toEqual([]);
  });

  it('withholds every figure with no house row, and measures nothing', () => {
    const view = house(null);
    expect(view.axes.every((axis) => axis.score === null && axis.figures.length === 0)).toBe(true);
    expect(view.axes.every((axis) => axis.picture === null)).toBe(true);
  });

  it('rests the overall on representation and trust at the RPC weights', () => {
    expect(house(HOUSE).parts).toEqual([
      { key: 'representation', percent: 65, score: null },
      { key: 'trust', percent: 35, score: null },
    ]);
  });
});

describe('cityView', () => {
  it('prints the median of the authorities measured, an unmeasured one left out', () => {
    const view = cityView(
      [
        authority({ municipality: 'א', overallScore: 10, engagementScore: -40 }),
        authority({ municipality: 'ב', overallScore: 30, engagementScore: 20 }),
        authority({ municipality: 'ג' }),
        authority({ municipality: KNESSET_SCOPE, overallScore: 90 }),
      ],
      format
    );
    expect(view.overall).toBe(20);
    expect(view.measured).toBe(2);
    expect(view.authorities).toBe(3);
    expect(view.axes[0]).toMatchObject({ key: 'engagement', score: -10 });
    expect(view.axes[0]?.figures).toEqual([
      { key: 'measured', value: 2, text: '#2' },
      { key: 'authorities', value: 3, text: '#3' },
    ]);
    expect(view.axes[1]?.score).toBeNull();
  });

  it('measures nothing in an empty field', () => {
    const view = cityView([], format);
    expect(view.overall).toBeNull();
    expect(view.measured).toBe(0);
    expect(view.parts.map((part) => part.percent)).toEqual([40, 35, 25]);
  });
});

describe('overallNote', () => {
  const he = SCORE_SECTION_COPY.he;

  it("says neither of the Knesset's parts is measured, in the canvas's words", () => {
    expect(overallNote(house(HOUSE), he)).toBe(
      'נשען רק על שני המקצועות שעוסקים בכנסת עצמה: ייצוגיות (65%) ואמון (35%). שניהם עוד לא נמדדו.'
    );
  });

  it('names the part still missing and what the score rests on meanwhile', () => {
    const view = house({ ...HOUSE, trustScore: 20, overallScore: 20 });
    expect(overallNote(view, he)).toContain(
      'עוד אין ציון לייצוגיות, ולכן הציון נשען כרגע על אמון בלבד.'
    );
  });

  it('says why engagement and agreement stay out once both parts are measured', () => {
    const view = house({
      ...HOUSE,
      matchedItems: 4,
      agreedItems: 3,
      representationScore: 50,
      trustScore: 10,
    });
    expect(overallNote(view, he)).toContain('מעורבות והסכמה מודדות את הציבור');
  });

  it('says whose median the field prints, or that no authority is measured', () => {
    expect(overallNote(cityView([], format), he)).toMatch(/אף רשות עוד לא נמדדה\.$/);
    const measured = cityView([authority({ overallScore: 5 })], format);
    expect(overallNote(measured, he)).toContain('החציון של 1 הרשויות שנמדדו');
  });
});

describe('toneOf', () => {
  it('reads the band: good above the dead band, bad below, mid inside, none unmeasured', () => {
    expect(toneOf(40)).toBe('good');
    expect(toneOf(-13)).toBe('bad');
    expect(toneOf(12)).toBe('mid');
    expect(toneOf(0)).toBe('mid');
    expect(toneOf(null)).toBe('none');
  });
});

describe('the gauges', () => {
  it('maps a share onto the signed scale, rounding half away from zero like Postgres', () => {
    expect(onScale(0)).toBe(-100);
    expect(onScale(0.5)).toBe(0);
    expect(onScale(1)).toBe(100);
    expect(onScale(0.4375)).toBe(-13);
    expect(onScale(0.5625)).toBe(13);
    expect(Object.is(onScale(0.4999), 0)).toBe(true);
    expect(onScale(2)).toBe(100);
  });

  it.each([
    ['gov', 'representation', [[0], [5], [10]]],
    ['gov', 'trust', [[1], [3], [5]]],
    ['gov', 'engagement', [[0], [50], [100]]],
    ['gov', 'agreement', [[50], [75], [100]]],
    [
      'city',
      'engagement',
      [
        [0, 0],
        [5, 50],
        [10, 100],
      ],
    ],
    ['city', 'agreement', [[50], [75], [100]]],
    ['city', 'satisfaction', [[1], [3], [5]]],
  ] as const)('%s %s holds the anchors its scale line states', (body, axis, anchors) => {
    const gauge = gaugeOf(body, axis);
    expect(anchors.map((values) => gauge.score(values))).toEqual([-100, 0, 100]);
  });

  it('starts every input at the value the scale reads as 0, inside its range', () => {
    for (const [body, gauges] of Object.entries(GAUGES)) {
      for (const gauge of Object.values(gauges)) {
        expect(gauge.score(gauge.inputs.map((input) => input.start)), body).toBe(0);
        for (const input of gauge.inputs) {
          expect(input.start).toBeGreaterThanOrEqual(input.min);
          expect(input.start).toBeLessThanOrEqual(input.max);
        }
      }
    }
  });

  it('saturates reach at a tenth of the residents', () => {
    expect(GAUGES.city.engagement.score([10, 0])).toBe(0);
    expect(GAUGES.city.engagement.score([20, 0])).toBe(0);
    expect(GAUGES.city.engagement.score([5, 0])).toBe(-50);
  });

  it('has an input sentence for every input of every gauge', () => {
    for (const locale of ['he', 'en'] as const) {
      const copy = SCORE_SECTION_COPY[locale];
      for (const axis of AXES.gov) {
        expect(copy.bodies.gov.axes[axis].inputs).toHaveLength(GAUGES.gov[axis].inputs.length);
      }
      for (const axis of AXES.city) {
        expect(copy.bodies.city.axes[axis].inputs).toHaveLength(GAUGES.city[axis].inputs.length);
      }
    }
  });
});

describe('axisCopy', () => {
  it("finds the words of a body's own axis", () => {
    const view = house(HOUSE);
    expect(axisCopy(view, 'representation', SCORE_SECTION_COPY.he).name).toBe('ייצוגיות');
    expect(() => axisCopy(view, 'satisfaction', SCORE_SECTION_COPY.he)).toThrow();
  });
});

describe('the pictures', () => {
  it('lays a hundred marks inside the frame', () => {
    const dots = percentDots(0, 0, 'rtl');
    expect(dots).toHaveLength(100);
    for (const dot of dots) {
      expect(dot.x - dot.r).toBeGreaterThanOrEqual(0);
      expect(dot.x + dot.r).toBeLessThanOrEqual(percentFrame.width);
      expect(dot.y - dot.r).toBeGreaterThanOrEqual(0);
      expect(dot.y + dot.r).toBeLessThanOrEqual(percentFrame.height);
    }
  });

  it('fills alike from the reading side and unlike from the far end', () => {
    const dots = pictureDots({ kind: 'matched', alike: 60, unlike: 40 }, 'rtl');
    expect(dots.filter((dot) => dot.tone === 'good')).toHaveLength(60);
    expect(dots.filter((dot) => dot.tone === 'bad')).toHaveLength(40);
    expect(dots[0]?.tone).toBe('good');
    expect(dots[99]?.tone).toBe('bad');
  });

  it('fills one mark for each percent who voted, from the reading side', () => {
    const rtl = pictureDots({ kind: 'turnout', voted: 3 }, 'rtl');
    expect(rtl.filter((dot) => dot.tone === 'good')).toHaveLength(3);
    expect(rtl.filter((dot) => dot.tone === 'bad')).toHaveLength(0);
    expect(rtl[0]?.x).toBeGreaterThan(rtl[1]?.x ?? Infinity);
    const ltr = pictureDots({ kind: 'turnout', voted: 3 }, 'ltr');
    expect(ltr[0]?.x).toBeLessThan(ltr[1]?.x ?? -Infinity);
  });

  it('gives no share without a whole', () => {
    expect(shareOf(0, 0)).toBeNull();
    expect(shareOf(1, 3)).toBe(33);
  });
});

describe("the panels' families", () => {
  it("wears the board's colour on every axis of both bodies", () => {
    expect(AXES.gov.map(familyOfAxis)).toEqual(['blue', 'purple', 'red', 'amber']);
    expect(AXES.city.map(familyOfAxis)).toEqual(['red', 'amber', 'purple']);
    expect(Object.keys(AXIS_FAMILY).sort()).toEqual(
      [...new Set([...AXES.gov, ...AXES.city])].sort()
    );
    expect(() => familyOfAxis('execution')).toThrow();
  });
});
