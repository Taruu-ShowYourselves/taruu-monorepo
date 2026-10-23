import { describe, expect, it } from 'vitest';
import { pressureOf } from '@sync/civic/living-consensus/pressure';
import { KNESSET_SCOPE } from '@sync/shared';
import {
  BENTO_LIMITS,
  BENTO_VARIANTS,
  bentoFiguresOf,
  boothOf,
  isBentoVariant,
  type BentoStatsRow,
  type BentoVoteRow,
  type BoothRow,
} from './home-bento';
import { MUNICIPALITY_MIN_COHORT } from './stats';

const vote = (id: string, place: string, createdAt: string, ballots = 0): BentoVoteRow => ({
  id,
  title: `title ${id}`,
  municipality_id: place,
  participant_count: ballots,
  created_at: createdAt,
});

const stat = (municipality: string, activeParticipants: number): BentoStatsRow => ({
  municipality,
  activeParticipants,
});

describe('isBentoVariant', () => {
  it('admits the registry and nothing else', () => {
    for (const variant of BENTO_VARIANTS) expect(isBentoVariant(variant)).toBe(true);
    expect(isBentoVariant('broadsheet')).toBe(false);
    expect(isBentoVariant('')).toBe(false);
  });
});

describe('bentoFiguresOf', () => {
  it('prints a read that came back empty as zero: zero is a measurement', () => {
    expect(bentoFiguresOf({ votes: [], stats: [], registered: 0 })).toEqual({
      openVotes: 0,
      authorities: 0,
      registered: 0,
      latest: [],
      leaders: [],
    });
  });

  it('withholds what could not be read, never printing a failure as zero', () => {
    expect(bentoFiguresOf({ votes: null, stats: [], registered: null })).toEqual({
      openVotes: null,
      authorities: null,
      registered: null,
      latest: null,
      leaders: [],
    });
  });

  it('counts open votes in every scope and authorities without the Knesset', () => {
    const figures = bentoFiguresOf({
      votes: [
        vote('a', 'חיפה', '2026-10-01'),
        vote('b', 'חיפה', '2026-10-02'),
        vote('c', 'אילת', '2026-10-03'),
        vote('d', KNESSET_SCOPE, '2026-10-04'),
      ],
      stats: [],
      registered: 1200,
    });
    expect(figures.openVotes).toBe(4);
    expect(figures.authorities).toBe(2);
    expect(figures.registered).toBe(1200);
  });

  it('lists the newest votes first, breaking ties by id', () => {
    const figures = bentoFiguresOf({
      votes: [
        vote('b', 'חיפה', '2026-10-02', 9),
        vote('z', 'אילת', '2026-10-05', 3),
        vote('a', 'חיפה', '2026-10-02', 7),
        vote('q', 'אילת', '2026-09-01', 1),
      ],
      stats: [],
      registered: null,
    });
    const latest = figures.latest ?? [];
    expect(latest.map((v) => v.id)).toEqual(['z', 'a', 'b']);
    expect(latest).toHaveLength(BENTO_LIMITS.latest);
    expect(latest[0]).toEqual({ id: 'z', title: 'title z', place: 'אילת', ballots: 3 });
  });

  it('prints an authority only at or over the cohort floor', () => {
    const floor = MUNICIPALITY_MIN_COHORT;
    const figures = bentoFiguresOf({
      votes: [],
      stats: [stat('חיפה', floor), stat('אילת', floor - 1), stat('ירוחם', 1)],
      registered: null,
    });
    expect(figures.leaders).toEqual([{ place: 'חיפה', voters: floor }]);
  });

  it('forms no total a withheld cohort could be recovered from', () => {
    const figures = bentoFiguresOf({
      votes: [],
      stats: [stat('חיפה', 40), stat('אילת', 1)],
      registered: null,
    });
    // Every printed per-authority figure is a cleared cohort, and nothing
    // printed is a sum over authorities: the only network-wide head count is
    // `registered`, which comes from its own read.
    const printed = figures.leaders.map((l) => l.voters);
    expect(printed).toEqual([40]);
    expect(Object.values(figures)).not.toContain(41);
  });

  it('ranks leaders by voters, then by name, and keeps the top five', () => {
    const figures = bentoFiguresOf({
      votes: [],
      stats: [
        stat('ו', 50),
        stat('א', 90),
        stat('ב', 90),
        stat('ג', 30),
        stat('ד', 20),
        stat('ה', 10),
        stat(KNESSET_SCOPE, 500),
      ],
      registered: null,
    });
    expect(figures.leaders.map((l) => l.place)).toEqual(['א', 'ב', 'ו', 'ג', 'ד']);
    expect(figures.leaders).toHaveLength(BENTO_LIMITS.leaders);
  });
});

describe('boothOf', () => {
  const NOW = Date.parse('2026-10-23T12:00:00.000Z');
  const DAY_MS = 86_400_000;
  const boothRow = (
    id: string,
    heat: number,
    daysLeft: number,
    counts: readonly number[] = [0, 0, 0],
    reopenedAt: string | null = null
  ): BoothRow => ({
    scene: {
      id,
      title: `title ${id}`,
      municipality: `place ${id}`,
      category: null,
      heat,
      participants: 0,
      endDate: new Date(NOW + daysLeft * DAY_MS).toISOString(),
    },
    reopenedAt,
    options: counts.map((votes, index) => ({
      id: `${id}-${index}`,
      label: `option ${index}`,
      votes,
      createdAt: '2026-10-01T00:00:00.000Z',
    })),
  });

  it('prints nothing for no open vote', () => {
    expect(boothOf([], NOW)).toEqual([]);
  });

  it('takes the open votes the house ranking puts first, as many as the booth holds', () => {
    const rows = [
      boothRow('cold', 5, 40),
      boothRow('hot', 95, 30),
      boothRow('closing', 10, 0.2),
      boothRow('warm', 50, 10),
      boothRow('coldest', 0, 60),
    ];
    const expected = [...rows]
      .sort((a, b) => pressureOf(b.scene, NOW) - pressureOf(a.scene, NOW))
      .slice(0, BENTO_LIMITS.booth)
      .map((row) => row.scene.id);
    const booth = boothOf(rows, NOW);
    expect(booth).toHaveLength(BENTO_LIMITS.booth);
    expect(booth.map((box) => box.id)).toEqual(expected);
  });

  it('never orders by the split: the same votes with their answers swapped print in the same order', () => {
    const one = [boothRow('a', 40, 7, [90, 1, 0]), boothRow('b', 40, 7, [1, 90, 0])];
    const swapped = [boothRow('a', 40, 7, [1, 90, 0]), boothRow('b', 40, 7, [90, 1, 0])];
    expect(boothOf(one, NOW).map((box) => box.id)).toEqual(
      boothOf(swapped, NOW).map((box) => box.id)
    );
  });

  it("carries each vote's place, close, reopening and ballot to its box", () => {
    const row = boothRow('reopened', 60, 14, [3, 2, 1], '2026-10-23T09:00:00.000Z');
    expect(boothOf([row], NOW)).toEqual([
      {
        id: 'reopened',
        title: 'title reopened',
        place: 'place reopened',
        endDate: row.scene.endDate,
        reopenedAt: '2026-10-23T09:00:00.000Z',
        options: row.options,
      },
    ]);
  });
});
