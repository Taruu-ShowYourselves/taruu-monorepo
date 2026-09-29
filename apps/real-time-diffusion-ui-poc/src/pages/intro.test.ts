import type { MandateDecision } from '@sync/civic/living-consensus/mandate';
import { LEDGER_METRICS } from '@sync/civic/press/field';
import { NO_MAP } from '@sync/civic/press/map-pins';
import { NO_SCORES } from '@sync/civic/press/score-cards';
import { loadYoga, type Yoga } from 'yoga-layout/load';
import { beforeAll, describe, expect, it } from 'vitest';
import { metaOf, theme } from '../components';
import { layout, walk, type Laid } from '../layout';
import { tableMeasurer } from '../text';
import { NO_FIELD, opening, type FieldReadings } from './intro';

let yoga: Yoga;
beforeAll(async () => {
  yoga = await loadYoga();
});

const measurer = tableMeasurer({
  advance: (cp) => (cp === 0x20 ? 0.25 : 0.5),
  metrics: { ascent: 0.8, descent: 0.2 },
});
const INK_RATIO = 0.7;

const field: FieldReadings = {
  scores: NO_SCORES,
  map: NO_MAP,
  municipalities: 207,
  knessetTopics: 12,
  municipalTopics: 46,
  facebookGroups: 7013,
  facebookPosts: 67783,
  peopleInvolved: null,
  bestCity: 'בת ים',
  pressingKnesset: null,
  dust: ['בת ים', 'חיפה', 'עכו'],
  towns: [],
};

const decided: MandateDecision = {
  voteId: 'v-shade',
  title: 'הצללה',
  scope: 'municipal',
  municipality: 'חיפה',
  position: 'בעד הצללה בכל תחנה',
  share: 87,
  margin: 74,
  ballots: 1240,
  standing: 'decided',
  endDate: '2026-07-19T21:00:00.000Z',
};

const ids = (laid: Laid) =>
  [...walk(laid)].map(({ element }) => element.id).filter((id) => id !== undefined);

const golden = (laid: Laid) =>
  [...walk(laid)]
    .filter((box) => box.element.id !== undefined)
    .map((box) => [
      box.element.id,
      Math.round(box.rect.x),
      Math.round(box.rect.y),
      Math.round(box.rect.width),
      Math.round(box.rect.height),
    ]);

/** A laptop and a phone, as CSS px at this zoom. */
const laid = (
  locale: 'he' | 'en',
  cssWidth: number,
  cssHeight: number,
  mandate: MandateDecision[]
) => {
  const t = theme(locale, INK_RATIO);
  const frame = { width: cssWidth * t.zoom, height: cssHeight * t.zoom };
  const root = opening(t, frame, { locale, field, mandate });
  return layout(root, { width: frame.width, direction: t.direction }, yoga, measurer);
};

describe('the opening', () => {
  it('fills the frame, and at a laptop width stands the field behind the claim and the sheet beside it', () => {
    const wide = laid('he', 1536, 960, []);
    expect(wide.rect.height).toBeCloseTo(960 * theme('he', INK_RATIO).zoom, 0);
    const named = ids(wide);
    for (const metric of LEDGER_METRICS) expect(named).toContain(`field:${metric.key}`);
    expect(named).toContain('field:motifs');
    expect(named).toContain('field:dust');
    expect(named).toContain('aside');
    expect(named.indexOf('field')).toBeLessThan(named.indexOf('claim'));
    // The sheet on the far side of the claim's yield: the headline never reaches it.
    const boxes = new Map([...walk(wide)].map((box) => [box.element.id, box.rect]));
    const headline = boxes.get('headline')!;
    const sheet = boxes.get('mandate')!;
    expect(sheet.x + sheet.width).toBeLessThanOrEqual(headline.x);
  });

  it('at a phone width stacks the sheet under the claim and prints no field', () => {
    const narrow = laid('he', 720, 1200, []);
    const named = ids(narrow);
    expect(named).not.toContain('field');
    expect(named).not.toContain('aside');
    const boxes = new Map([...walk(narrow)].map((box) => [box.element.id, box.rect]));
    expect(boxes.get('mandate')!.y).toBeGreaterThanOrEqual(
      boxes.get('claim')!.y + boxes.get('claim')!.height
    );
  });

  it('stamps the demonstration only when the ledger holds no decision', () => {
    const demo = laid('he', 1536, 960, []);
    expect(ids(demo)).toContain('mandate:stamp');
    expect(ids(demo).filter((id) => id.startsWith('mandate:demo-'))).toHaveLength(6);
    const counted = laid('he', 1536, 960, [decided]);
    expect(ids(counted)).not.toContain('mandate:stamp');
    expect(ids(counted)).toContain('mandate:v-shade');
  });

  it('offers the other locale and the socials as choices', () => {
    const wide = laid('he', 1536, 960, []);
    const targets = [...walk(wide)].flatMap((box) => {
      const meta = metaOf(box.element);
      return meta?.role === 'choice' ? [[box.element.id, meta.target]] : [];
    });
    expect(targets).toContainEqual(['locale', { kind: 'acts', act: 'locale', locale: 'en' }]);
    expect(
      targets.filter(([id]) => typeof id === 'string' && id.startsWith('social:'))
    ).toHaveLength(3);
  });

  it('prints an empty field as dashes and empty instruments', () => {
    const t = theme('he', INK_RATIO);
    const frame = { width: 1536 * t.zoom, height: 960 * t.zoom };
    const root = opening(t, frame, { locale: 'he', field: NO_FIELD, mandate: [] });
    const bare = layout(root, { width: frame.width, direction: 'rtl' }, yoga, measurer);
    const instruments = [...walk(bare)].flatMap((box) => {
      const meta = metaOf(box.element);
      return meta?.role === 'instrument' ? [meta.value] : [];
    });
    expect(instruments).toHaveLength(LEDGER_METRICS.length);
    expect(new Set(instruments)).toEqual(new Set([null]));
    expect(ids(bare)).not.toContain('field:dust:0');
  });

  for (const locale of ['he', 'en'] as const) {
    it(`lays out ${locale} at a laptop as the golden says`, () => {
      expect(golden(laid(locale, 1536, 960, []))).toMatchSnapshot();
    });
  }
});
