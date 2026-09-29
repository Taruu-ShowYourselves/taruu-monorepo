import type { CivicBallot } from '@sync/civic/living-consensus/ballot';
import { loadYoga, type Yoga } from 'yoga-layout/load';
import { beforeAll, describe, expect, it } from 'vitest';
import { entranceOf, theme } from '../components';
import { layout, walk } from '../layout';
import type { Desks } from '../pages/desks';
import { homePage } from '../pages/home';
import { HANDOFF, NO_FIELD } from '../pages/intro';
import { tableMeasurer } from '../text';
import { entrancesOf, unprintedOf } from './entrances';
import { RUNTIME } from './limits';
import { heldBy, stageOf } from './stage';

let yoga: Yoga;
beforeAll(async () => {
  yoga = await loadYoga();
});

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
  locality: { town: 'רעננה', detected: null, failed: null, locating: false, asking: false },
  local: {
    kind: 'ready',
    ballots: [ballot('v1', 'בטיחות מדרכות'), ballot('v2', 'חניה ברחוב הראשי')],
    record: { closed: 0, unanswered: 0, recent: [] },
  },
  national: { kind: 'ready', ballots: [], record: null },
  showing: { local: null, national: null },
  map: { chosen: null },
  now: NOW,
};

/** A phone and a laptop frame. */
const WIDTHS = [720, 1536] as const;

describe('the homepage entrances', () => {
  it.each(WIDTHS)('finds every declared row, within the presenter budget, at %i', (width) => {
    const t = theme('he', INK_RATIO);
    const page = homePage(
      t,
      { width, height: 960 },
      {
        locale: 'he',
        desks: withTown,
        field: NO_FIELD,
        mandate: [],
        version: null,
      }
    );
    const laid = layout(page.root, { width, direction: t.direction }, yoga, measurer);
    const declared = new Map(
      [...walk(laid)].flatMap((box) => {
        const entrance = entranceOf(box.element);
        return entrance && box.element.id !== undefined
          ? [[box.element.id, entrance.rows.map(({ id }) => id)] as const]
          : [];
      })
    );
    const entrances = entrancesOf(laid, t.zoom);
    const { hosts, paintings } = entrances;

    expect(hosts.map(({ id }) => id)).toEqual(
      expect.arrayContaining(['join', 'claim', 'map-desk'])
    );
    for (const host of hosts) {
      expect(host.rows.map(({ id }) => id)).toEqual(declared.get(host.id));
      expect(host.rows.length).toBeGreaterThan(0);
      expect(host.rows.length).toBeLessThanOrEqual(RUNTIME.present.entranceRows);
      for (const row of host.rows) {
        expect(paintings.has(row.id)).toBe(true);
        expect(row.body.y).toBeGreaterThanOrEqual(host.rect.y);
        expect(row.body.y + row.body.height).toBeLessThanOrEqual(
          host.rect.y + host.rect.height + 0.5
        );
      }
      expect(host.rise).toBeGreaterThan(0);
      // A host is its section: its before frame leaves every one of its rows unprinted.
      expect(unprintedOf(entrances, host.id)).toEqual(host.rows.map(({ id }) => id));
    }
    // The opening is the handoff's stage: the site layer starts at its bottom;
    // its content, centred, leaves bare paper above that bottom, and the site
    // layer's first section's padding bare paper below it.
    const stage = stageOf(laid);
    const opening = laid.children.find(({ element }) => element.id === 'opening')!;
    expect(stage).toMatchObject({
      id: 'opening',
      spec: HANDOFF,
      top: opening.rect.y,
      siteTop: opening.rect.y + opening.rect.height,
    });
    expect(stage!.bare.above).toBeGreaterThan(0);
    expect(stage!.bare.above).toBeLessThan(opening.rect.height / 2);
    expect(stage!.bare.below).toBeGreaterThan(0);
    // Below the bottom, only as deep as the stage's frames were painted past it.
    const rect = { x: 0, y: stage!.siteTop - 100, width: 10, height: 130 };
    expect(heldBy(stage!, [{ section: 'opening', rect }]).bare.below).toBe(
      Math.min(stage!.bare.below, 30)
    );
    expect(heldBy(stage!, [{ section: 'desk', rect }]).bare.below).toBe(0);
  });
});
