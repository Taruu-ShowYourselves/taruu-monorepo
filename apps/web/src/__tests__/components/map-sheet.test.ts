/**
 * What the home's map sheet prints beside the country (docs/HOME_SHEETS.md
 * §3.5).
 *
 * What breaks if this fails: an unread registration count prints as a zero,
 * a ballots figure of zero stands as if counting had begun, or the docket
 * prints a ballot count for a topic nobody has voted on.
 */

import { describe, expect, it } from 'vitest';
import { MAP_COPY } from '@sync/civic/press/IsraelMap.copy';
import type { MapPin, MapStats } from '@sync/civic/press/map-pins';
import { docketRows, mapFigures } from '@/components/press/home/map-sheet';

const t = MAP_COPY.en;
const stats = (over: Partial<MapStats>): MapStats => ({
  signups: 3,
  topics: 0,
  towns: 0,
  ballots: 0,
  ...over,
});

describe('mapFigures', () => {
  it('prints registered, open and towns, and keeps an unread count unread', () => {
    expect(mapFigures(stats({ signups: null }), t).map((f) => [f.key, f.value])).toEqual([
      ['signups', null],
      ['topics', 0],
      ['towns', 0],
    ]);
  });

  it('adds the ballots only once any were cast', () => {
    expect(mapFigures(stats({ ballots: 12 }), t).map((f) => f.key)).toContain('ballots');
    expect(mapFigures(stats({ ballots: 0 }), t).map((f) => f.key)).not.toContain('ballots');
  });
});

describe('docketRows', () => {
  const pin: MapPin = {
    name: 'Haifa',
    x: 0,
    y: 0,
    heat: 50,
    count: 2,
    topics: [
      { title: 'Bus lane on Herzl', ballots: 4 },
      { title: 'Park hours', ballots: 0 },
    ],
  };

  it('prints each topic, its ballots only when it has any, and no address it does not carry', () => {
    const rows = docketRows(pin, t, String);
    expect(rows.map((row) => [row.label, row.side, row.href])).toEqual([
      ['Bus lane on Herzl', t.ballotsUnit('4'), undefined],
      ['Park hours', undefined, undefined],
    ]);
  });
});
