import type { CivicBallot } from '@sync/civic/living-consensus/ballot';
import { loadYoga, type Yoga } from 'yoga-layout/load';
import { beforeAll, describe, expect, it } from 'vitest';
import { theme } from '../components';
import { layout, walk, type Laid } from '../layout';
import { tableMeasurer } from '../text';
import type { Desks } from './desks';
import { HOME_SECTIONS, homePage } from './home';
import { NO_FIELD } from './intro';

let yoga: Yoga;
beforeAll(async () => {
  yoga = await loadYoga();
});

/** A deterministic face: every glyph half an em, a space a quarter. */
const measurer = tableMeasurer({
  advance: (cp) => (cp === 0x20 ? 0.25 : 0.5),
  metrics: { ascent: 0.8, descent: 0.2 },
});
const INK_RATIO = 0.7;
const NOW = Date.parse('2026-09-28T12:00:00Z');

const ballot = (id: string, title: string): CivicBallot => ({
  vote: {
    id,
    title,
    municipality: 'רעננה',
    category: 'safety',
    heat: 3,
    participants: 0,
    endDate: '2026-09-30T07:00:00Z',
  },
  openedAt: '2026-09-16T07:00:00Z',
  summary: 'תושבים דיווחו על פציעות.',
  options: [
    { id: `${id}-a`, label: 'בעד' },
    { id: `${id}-b`, label: 'נגד' },
  ],
  source: null,
});

const withTown: Desks = {
  locality: { town: 'רעננה', detected: null, failed: null, locating: false },
  local: {
    kind: 'ready',
    ballots: [ballot('v1', 'בטיחות מדרכות'), ballot('v2', 'חניה ברחוב הראשי')],
    record: { closed: 0, unanswered: 0, recent: [] },
  },
  national: { kind: 'ready', ballots: [], record: null },
  now: NOW,
};

const asking: Desks = {
  locality: { town: null, detected: null, failed: null, locating: false },
  local: { kind: 'loading' },
  national: { kind: 'loading' },
  now: NOW,
};

/** The box tree as a golden: every named box, its rect rounded. */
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

const sectionsOf = (laid: Laid) =>
  laid.children.map(({ element }) => element.id).filter((id) => id !== undefined);

/** The site's breakpoints as frame widths at this zoom: a phone, a tablet, a laptop. */
const WIDTHS = [720, 1024, 1536] as const;

describe('the homepage', () => {
  it('composes the readable homepage in its order; the town desk only with a town', () => {
    const t = theme('he', INK_RATIO);
    const frame = { width: 1536, height: 960 };
    expect(
      sectionsOf(
        layout(
          homePage(t, frame, { locale: 'he', desks: withTown, field: NO_FIELD, mandate: [] }).root,
          { width: frame.width, direction: 'rtl' },
          yoga,
          measurer
        )
      )
    ).toEqual([...HOME_SECTIONS]);
    expect(
      sectionsOf(
        layout(
          homePage(t, frame, { locale: 'he', desks: asking, field: NO_FIELD, mandate: [] }).root,
          { width: frame.width, direction: 'rtl' },
          yoga,
          measurer
        )
      )
    ).toEqual(HOME_SECTIONS.filter((id) => id !== 'consensus-desk'));
  });

  for (const locale of ['he', 'en'] as const) {
    for (const width of WIDTHS) {
      it(`lays out ${locale} at ${width} as the golden says`, () => {
        const t = theme(locale, INK_RATIO);
        const page = homePage(t, { width, height: 960 }, { locale, desks: withTown, field: NO_FIELD, mandate: [] });
        const laid = layout(page.root, { width, direction: t.direction }, yoga, measurer);
        expect(golden(laid)).toMatchSnapshot();
      });
    }
  }
});
