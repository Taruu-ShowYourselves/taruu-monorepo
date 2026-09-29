import { describe, expect, it } from 'vitest';
import { pointForMunicipality } from './israel-map';
import { homePick, mapPins, NO_MAP, openedTown, pinRadius, type MapSignal } from './map-pins';

const NATIONAL = 'כנסת ישראל';
const vote = (
  title: string,
  municipality: string | null,
  ballots = 0,
  source: MapSignal['source'] = null
): MapSignal => ({ title, municipality, ballots, source });

describe('the live map', () => {
  it('pins one town per municipality with its topics hottest first, the hottest town first', () => {
    const { pins, stats } = mapPins(
      [
        vote('quiet', 'חיפה', 2),
        vote('national', NATIONAL, 9),
        vote('hot', 'בת ים', 5, { commentsCount: 40, reactionsTotal: 100 }),
        vote('warm', 'בת ים', 1, { commentsCount: 4 }),
        vote('nowhere', 'אין כזה יישוב', 3),
        vote('unplaced', null, 3),
      ],
      pointForMunicipality,
      NATIONAL,
      7
    );
    expect(pins.map((pin) => pin.name)).toEqual(['בת ים', 'חיפה']);
    expect(pins[0]?.topics.map((topic) => topic.title)).toEqual(['hot', 'warm']);
    expect(pins[0]?.count).toBe(2);
    expect(pins[0]?.heat).toBeGreaterThan(pins[1]?.heat ?? 0);
    // The national row and the unplaceable ones stay off the map and out of the count.
    expect(stats).toEqual({ signups: 7, topics: 3, towns: 2, ballots: 8 });
    // A pin sits where the projection puts its town.
    expect({ x: pins[1]?.x, y: pins[1]?.y }).toEqual(pointForMunicipality('חיפה'));
  });

  it('opens on the reader’s town, the nearest active one, or the hottest', () => {
    const { pins } = mapPins(
      [vote('a', 'חיפה'), vote('b', 'תל אביב-יפו', 0, { commentsCount: 10 })],
      pointForMunicipality,
      NATIONAL,
      0
    );
    expect(homePick(pins, 'חיפה')).toBe('חיפה');
    // Bat Yam has no pin; Tel Aviv is next door.
    expect(homePick(pins, 'בת ים')).toBe('תל אביב-יפו');
    expect(homePick(pins, null)).toBeNull();
    expect(openedTown(pins, null, null)?.name).toBe('תל אביב-יפו');
    expect(openedTown(pins, 'חיפה', null)?.name).toBe('חיפה');
    expect(openedTown([], null, 'חיפה')).toBeNull();
    expect(NO_MAP.pins).toHaveLength(0);
  });

  it('grows a pin with its count, capped', () => {
    expect(pinRadius(1)).toBeLessThan(pinRadius(3));
    expect(pinRadius(10)).toBe(pinRadius(100));
  });
});
