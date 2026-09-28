import { describe, expect, it } from 'vitest';
import { CIVIC_VOTES_COPY } from '@/components/press/sections/civic-votes/copy';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import type { ClosedBallot } from '@/lib/living-consensus/closed';
import { composeRecord } from '@/lib/living-consensus/closed';
import { VERSIONS } from '@/lib/zero-dom/limits';
import { composeDay, SURFACE_WORDS, type Civic, type DayInput } from './day';

const NOW = Date.parse('2026-09-28T00:00:00.000Z');
const HOUR = 3_600_000;

const open = (id: string, hours: number, heat = 10): CivicBallot => ({
  vote: {
    id,
    title: `נושא ${id}`,
    municipality: 'רעננה',
    category: 'traffic',
    heat,
    participants: 0,
    endDate: new Date(NOW + hours * HOUR).toISOString(),
  },
  openedAt: null,
  summary: null,
  options: [
    { id: `${id}-a`, label: 'בעד' },
    { id: `${id}-b`, label: 'נגד' },
    { id: `${id}-c`, label: 'נמנע' },
  ],
  source: null,
});

const closed = (id: string, days: number, votes: readonly number[]): ClosedBallot => ({
  id,
  title: `נסגר ${id}`,
  scope: 'רעננה',
  category: 'traffic',
  openedAt: null,
  closedAt: new Date(NOW - days * 24 * HOUR).toISOString(),
  participants: votes.reduce((sum, count) => sum + count, 0),
  results: ['בעד', 'נגד', 'נמנע'].map((label, index) => ({
    id: `${id}-${index}`,
    label,
    votes: votes[index] ?? 0,
  })),
});

const civic = (records = [closed('c1', 1, [5, 3, 1]), closed('c2', 2, [])]): Civic => ({
  municipality: 'רעננה',
  unavailable: false,
  open: [
    open('today', 5, 40),
    open('week', 60, 30),
    open('later', 400, 20),
    ...Array.from({ length: 9 }, (_, index) => open(`v${index}`, 30 + index * 50, index)),
  ],
  record: composeRecord(records),
});

const input = (of = civic()): DayInput => ({
  civic: of,
  locale: 'he',
  copy: CIVIC_VOTES_COPY.he,
  words: SURFACE_WORDS.he,
  titleScale: 1.5,
  now: NOW,
});

const variants = [...new Set(VERSIONS.map(({ variant }) => variant))];

describe('composeDay', () => {
  it.each(variants)('%s: unique screens, every choice opens one of them', (variant) => {
    const day = composeDay(variant, input());
    const ids = day.map(({ id }) => id);
    expect(ids.length).toBeGreaterThan(1);
    expect(new Set(ids).size).toBe(ids.length);
    for (const screen of day) {
      for (const [choice, target] of Object.entries(screen.opens)) {
        expect(screen.content.answers?.some(({ id }) => id === choice)).toBe(true);
        expect(ids).toContain(target);
      }
    }
  });

  it.each(variants)('%s: a question screen asks its ballot in authoring order', (variant) => {
    const questions = composeDay(variant, input()).filter(({ ballot }) => ballot);
    expect(questions.length).toBeGreaterThan(0);
    for (const { ballot, content, opens } of questions) {
      expect(content.title).toBe(ballot?.vote.title);
      expect(content.answers).toEqual(ballot?.options);
      expect(opens).toEqual({});
    }
  });

  it.each(variants)(
    '%s: never reads an open tally, and closed results keep authoring order',
    (variant) => {
      const flipped = civic([closed('c1', 1, [1, 3, 5]), closed('c2', 2, [])]);
      const a = composeDay(variant, input());
      const b = composeDay(variant, input(flipped));
      const strip = (day: typeof a) =>
        day.map(({ id, content }) => ({ id, answers: content.answers, title: content.title }));
      expect(strip(b)).toEqual(strip(a));
      const decided = b.find(({ id }) => id === 'd-c1');
      if (decided) {
        expect(decided.content.results?.map(({ label }) => label)).toEqual(['בעד', 'נגד', 'נמנע']);
      }
    }
  );

  it('opens the record first in the record variant, and its choice opens the first question', () => {
    const day = composeDay('record', input());
    expect(day[0].id).toBe('record');
    const first = day.find(({ ballot }) => ballot);
    expect(day[0].opens['to-open']).toBe(first?.id);
  });

  it('pairs the duel two at a time, and "neither" opens the next pair', () => {
    const day = composeDay('duel', input());
    const pairs = day.filter(({ id }) => id.startsWith('pair-'));
    expect(pairs.length).toBeGreaterThan(1);
    expect(pairs[0].content.answers?.filter(({ id }) => id !== 'neither')).toHaveLength(2);
    expect(pairs[0].opens.neither).toBe('pair-1');
  });

  it('boards the closing variant by horizon, soonest first', () => {
    const boards = composeDay('closing', input()).filter(({ id }) => id.startsWith('h-'));
    expect(boards.map(({ id }) => id)).toEqual(['h-today', 'h-week', 'h-later']);
    expect(Object.values(boards[0].opens)).toEqual(['today']);
  });

  it('sets the headline lead at the version scale and the briefs as choices', () => {
    const day = composeDay('headline', input());
    expect(day[0].content.titleScale).toBe(1.5);
    const briefs = day.find(({ id }) => id === 'briefs');
    expect(briefs?.content.answers?.length).toBeGreaterThan(0);
  });

  it('stands without a record', () => {
    for (const variant of variants) {
      const day = composeDay(variant, input({ ...civic(), record: null }));
      expect(day.some(({ id }) => id === 'record')).toBe(false);
      expect(day.some(({ ballot }) => ballot)).toBe(true);
    }
  });

  it.each(variants)('%s: with nothing open, opens on a notice and keeps the record', (variant) => {
    const none = composeDay(variant, input({ ...civic(), open: [] }));
    expect(none[0].id).toBe('notice');
    expect(none[0].content.body[0]).toBe(SURFACE_WORDS.he.none('רעננה'));
    expect(none.some(({ id }) => id === 'record')).toBe(true);
    const failed = composeDay(variant, input({ ...civic(), open: [], unavailable: true }));
    expect(failed[0].content.body[0]).toBe(CIVIC_VOTES_COPY.he.unavailable);
  });

  it.each(variants)('%s: every screen knows its place in the day', (variant) => {
    const day = composeDay(variant, input());
    day.forEach(({ content }, at) => {
      expect(content.progress).toEqual({ at: at + 1, of: day.length });
    });
  });
});
