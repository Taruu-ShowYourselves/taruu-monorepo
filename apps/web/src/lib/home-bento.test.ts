import { describe, expect, it } from 'vitest';
import type { SceneVote } from '@sync/civic/living-consensus/domain';
import { pressureOf } from '@sync/civic/living-consensus/pressure';
import { KNESSET_SCOPE } from '@sync/shared';
import {
  BENTO_LIMITS,
  BENTO_VARIANTS,
  bentoFiguresOf,
  boothChoiceOf,
  boothVoteOf,
  isBentoVariant,
  type BentoStatsRow,
  type BentoVoteRow,
  type BoothDetail,
} from './home-bento';
import { MUNICIPALITY_MIN_COHORT } from './stats';

const vote = (id: string, town: string, raisedAt: string, ballots = 0): BentoVoteRow => ({
  id,
  title: `title ${id}`,
  town,
  raisedAt,
  ballots,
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

describe('boothChoiceOf', () => {
  const NOW = Date.parse('2026-10-23T12:00:00.000Z');
  const DAY_MS = 86_400_000;
  const scene = (id: string, heat: number, daysLeft: number): SceneVote => ({
    id,
    title: `title ${id}`,
    municipality: `place ${id}`,
    category: null,
    heat,
    participants: 0,
    endDate: new Date(NOW + daysLeft * DAY_MS).toISOString(),
  });

  it('chooses nothing with no open vote', () => {
    expect(boothChoiceOf([], NOW)).toEqual([]);
  });

  it('takes the open votes the house ranking puts first, as many as the booth holds', () => {
    const open = [
      scene('cold', 5, 40),
      scene('hot', 95, 30),
      scene('closing', 10, 0.2),
      scene('warm', 50, 10),
      scene('coldest', 0, 60),
    ];
    const expected = [...open]
      .sort((a, b) => pressureOf(b, NOW) - pressureOf(a, NOW))
      .slice(0, BENTO_LIMITS.booth)
      .map((vote) => vote.id);
    const chosen = boothChoiceOf(open, NOW);
    expect(chosen).toHaveLength(BENTO_LIMITS.booth);
    expect(chosen).toEqual(expected);
  });

  it('chooses the same votes in any order they are read in', () => {
    const open = [scene('a', 40, 7), scene('b', 70, 3), scene('c', 10, 20), scene('d', 90, 9)];
    expect(boothChoiceOf([...open].reverse(), NOW)).toEqual(boothChoiceOf(open, NOW));
  });

  it("holds the spotlight's longer run of the same ranking, its head the booth's choice", () => {
    const open = Array.from({ length: BENTO_LIMITS.spotlight + 2 }, (_, at) =>
      scene(`v${at}`, at * 7, 1 + at)
    );
    const spotlight = boothChoiceOf(open, NOW, BENTO_LIMITS.spotlight);
    expect(spotlight).toHaveLength(BENTO_LIMITS.spotlight);
    expect(spotlight.slice(0, BENTO_LIMITS.booth)).toEqual(boothChoiceOf(open, NOW));
  });
});

describe('boothVoteOf', () => {
  const detail = (overrides: Partial<BoothDetail> = {}): BoothDetail => ({
    id: 'reopened',
    title: 'title reopened',
    municipality_id: 'place reopened',
    end_date: '2026-11-06T12:00:00.000Z',
    created_at: '2026-10-01T00:00:00.000Z',
    reopened_at: '2026-10-23T09:00:00.000Z',
    options: [
      { id: 'o-1', text: 'בעד', votes: 3, created_at: '2026-10-01T00:00:00.000Z' },
      { id: 'o-2', text: 'נגד', votes: 2, created_at: '2026-10-01T00:00:01.000Z' },
    ],
    ...overrides,
  });

  it("carries the vote's place, close, opening, reopening and ballot to its box", () => {
    expect(boothVoteOf(detail())).toEqual({
      id: 'reopened',
      title: 'title reopened',
      place: 'place reopened',
      endDate: '2026-11-06T12:00:00.000Z',
      openedAt: '2026-10-23T09:00:00.000Z',
      reopenedAt: '2026-10-23T09:00:00.000Z',
      options: [
        { id: 'o-1', label: 'בעד', votes: 3, createdAt: '2026-10-01T00:00:00.000Z' },
        { id: 'o-2', label: 'נגד', votes: 2, createdAt: '2026-10-01T00:00:01.000Z' },
      ],
    });
  });

  it('reads an option with no tally as none answered, and a vote never reopened as such', () => {
    const box = boothVoteOf(
      detail({
        reopened_at: null,
        options: [{ id: 'o-1', text: 'בעד', votes: null, created_at: '2026-10-01T00:00:00.000Z' }],
      })
    );
    expect(box.reopenedAt).toBeNull();
    // Never reopened, its window opened when the vote was created.
    expect(box.openedAt).toBe('2026-10-01T00:00:00.000Z');
    expect(box.options.map((option) => option.votes)).toEqual([0]);
  });
});
