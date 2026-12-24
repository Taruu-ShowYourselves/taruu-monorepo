import { describe, expect, it } from 'vitest';
import { KNESSET_SCOPE } from '@sync/shared';
import { ballotField, HEARD_LINE_DAYS, heardDays, scoreArithmetic, tallyHeard } from './claims';

describe('the listening ledger', () => {
  const rows = [
    { town: 'חיפה', heardAt: '2026-12-01T08:00:00Z', category: 'safety' },
    { town: 'חיפה', heardAt: '2026-12-01T09:00:00Z', category: 'safety' },
    { town: 'עכו', heardAt: '2026-12-03T10:00:00Z', category: 'traffic' },
    { town: null, heardAt: '2026-12-03T11:00:00Z', category: 'not-a-category' },
  ];

  it('counts every topic, ranks the named towns and the categories, the most first', () => {
    const ledger = tallyHeard(rows, '2026-12-04');
    expect(ledger.total).toBe(4);
    expect(ledger.towns).toEqual([
      { key: 'חיפה', count: 2, leading: { key: 'safety', count: 2 } },
      { key: 'עכו', count: 1, leading: { key: 'traffic', count: 1 } },
    ]);
    expect(ledger.categories).toEqual([
      { key: 'safety', count: 2 },
      { key: 'traffic', count: 1 },
      { key: 'other', count: 1 },
    ]);
  });

  it("names each town's leading category, a tie going to the taxonomy's order", () => {
    const tied = [
      { town: 'אילת', heardAt: '2026-12-01T08:00:00Z', category: 'traffic' },
      { town: 'אילת', heardAt: '2026-12-01T09:00:00Z', category: 'infrastructure' },
      { town: 'אילת', heardAt: '2026-12-02T09:00:00Z', category: null },
    ];
    // infrastructure stands before traffic in CIVIC_CATEGORIES; an unknown category counts as other.
    expect(tallyHeard(tied, '2026-12-02').towns).toEqual([
      { key: 'אילת', count: 3, leading: { key: 'infrastructure', count: 1 } },
    ]);
  });

  it('runs its line from the first day heard to today, an empty day included', () => {
    expect(tallyHeard(rows, '2026-12-04').days).toEqual([
      { day: '2026-12-01', count: 2 },
      { day: '2026-12-02', count: 0 },
      { day: '2026-12-03', count: 2 },
      { day: '2026-12-04', count: 0 },
    ]);
  });

  it('has no line before anything is heard, and never runs backwards', () => {
    expect(tallyHeard([], '2026-12-04')).toEqual({ total: 0, towns: [], categories: [], days: [] });
    expect(heardDays(new Map([['2026-12-05', 1]]), '2026-12-05', '2026-12-05')).toEqual([
      { day: '2026-12-05', count: 1 },
    ]);
    expect(tallyHeard([rows[0]], '2026-11-30').days).toEqual([{ day: '2026-12-01', count: 1 }]);
  });

  it('crosses a month end and a leap day as calendar days', () => {
    expect(heardDays(new Map(), '2028-02-28', '2028-03-01').map((day) => day.day)).toEqual([
      '2028-02-28',
      '2028-02-29',
      '2028-03-01',
    ]);
  });

  it('ranks a tie the same whatever order the rows were read in', () => {
    const tied = [
      { town: 'עכו', heardAt: '2026-12-01T08:00:00Z', category: 'traffic' },
      { town: 'אילת', heardAt: '2026-12-01T09:00:00Z', category: 'safety' },
      { town: 'בית שאן', heardAt: '2026-12-01T10:00:00Z', category: 'education' },
    ];
    const forwards = tallyHeard(tied, '2026-12-01');
    const backwards = tallyHeard([...tied].reverse(), '2026-12-01');
    expect(backwards).toEqual(forwards);
    // Towns in their Hebrew name order; categories in the taxonomy's (CIVIC_CATEGORIES).
    expect(forwards.towns.map((town) => town.key)).toEqual(['אילת', 'בית שאן', 'עכו']);
    expect(forwards.categories.map((category) => category.key)).toEqual([
      'safety',
      'traffic',
      'education',
    ]);
  });

  it(`keeps its line to the last ${HEARD_LINE_DAYS} days, an older topic still counted`, () => {
    const ledger = tallyHeard(
      [
        { town: 'חיפה', heardAt: '1970-01-01T00:00:00Z', category: 'safety' },
        { town: 'חיפה', heardAt: '2026-12-04T08:00:00Z', category: 'safety' },
      ],
      '2026-12-04'
    );
    expect(ledger.total).toBe(2);
    expect(ledger.towns).toEqual([{ key: 'חיפה', count: 2, leading: { key: 'safety', count: 2 } }]);
    expect(ledger.days).toHaveLength(HEARD_LINE_DAYS);
    expect(ledger.days.at(0)?.day).toBe('2025-12-04');
    expect(ledger.days.at(-1)).toEqual({ day: '2026-12-04', count: 1 });
  });

  it('draws no line between malformed dates', () => {
    expect(heardDays(new Map(), 'not-a-day', '2026-12-04')).toEqual([]);
    expect(heardDays(new Map(), '2026-12-01', 'not-a-day')).toEqual([]);
  });
});

describe('the ballot field', () => {
  it('fills each ballot toward the floor, solid at it, the most votes first', () => {
    const field = ballotField(
      [
        { id: 'a', municipality: KNESSET_SCOPE, votes: [0, 0, 0] },
        { id: 'b', municipality: 'חיפה', votes: [2, 1] },
        { id: 'c', municipality: KNESSET_SCOPE, votes: [4, 3] },
      ],
      5
    );
    expect(field.ballots).toEqual([
      { id: 'c', cast: 7, fill: 1, carried: true },
      { id: 'b', cast: 3, fill: 0.6, carried: false },
      { id: 'a', cast: 0, fill: 0, carried: false },
    ]);
    expect(field).toMatchObject({ knesset: 2, local: 1, cast: 10, carried: 1 });
  });

  it('is empty, not absent, with nothing open', () => {
    expect(ballotField([], 5)).toEqual({ ballots: [], knesset: 0, local: 0, cast: 0, carried: 0 });
  });
});

describe("the score's arithmetic", () => {
  it('reads agreed over matched and the representation score the house gives them', () => {
    expect(scoreArithmetic({ matchedItems: 40, agreedItems: 30, representationScore: 50 })).toEqual(
      { agreed: 30, matched: 40, representation: 50 }
    );
  });

  it('is unmeasured while nothing is matched, and unread without a reading', () => {
    expect(scoreArithmetic({ matchedItems: 0, agreedItems: 0, representationScore: 12 })).toEqual({
      agreed: 0,
      matched: 0,
      representation: null,
    });
    expect(scoreArithmetic(null)).toEqual({ agreed: null, matched: null, representation: null });
  });
});
