import { describe, expect, it } from 'vitest';
import { CIVIC_VOTES_COPY } from '@/components/press/sections/civic-votes/copy';
import type { CivicBallot } from '@/lib/living-consensus/ballot';
import type { ClosedBallot } from '@/lib/living-consensus/closed';
import { composeRecord } from '@/lib/living-consensus/closed';
import { VERSIONS } from '@/lib/zero-dom/limits';
import {
  choices,
  composeDay,
  destinationOf,
  laidOutSteps,
  SURFACE_WORDS,
  type Civic,
  type DayInput,
  type DayScreen,
} from './day';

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

  describe('the duel pass', () => {
    const ballots = (count: number) =>
      Array.from({ length: count }, (_, index) => open(`q${index}`, 30 + index * 50, 50 - index));
    const day = (count: number, record = civic().record) =>
      composeDay('duel', input({ ...civic(), open: ballots(count), record }));
    const byId = (screens: ReturnType<typeof day>, id: string) =>
      screens.find((screen) => screen.id === id);

    it('asks two at a time; a pick opens its question off the run, back to its pair, on to the next', () => {
      const screens = day(4);
      const pair = byId(screens, 'pair-0');
      const picks = pair?.content.answers?.filter(({ id }) => id !== 'neither') ?? [];
      expect(picks).toHaveLength(2);
      for (const { id } of picks) {
        const picked = byId(screens, pair?.opens[id] ?? '');
        expect(picked?.ballot?.vote.id).toBe(id);
        expect(picked?.steps).toEqual({ forward: 'pair-1', back: 'pair-0' });
      }
      expect(pair?.opens.neither).toBe('pair-1');
    });

    it('ends the pass on a screen that offers it again, with or without a record', () => {
      for (const record of [civic().record, null]) {
        const screens = day(4, record);
        expect(byId(screens, 'pair-1')?.opens.neither).toBe('pass-end');
        expect(byId(screens, 'pass-end')?.opens.again).toBe('pair-0');
        const picked = screens.filter(({ steps }) => steps?.back === 'pair-1');
        expect(picked.map(({ steps }) => steps?.forward)).toEqual(['pass-end', 'pass-end']);
      }
    });

    it('asks a round of one outright, on the run', () => {
      const screens = day(5);
      const single = screens.find(({ ballot, steps }) => ballot && !steps);
      expect(single?.content.header.startsWith(CIVIC_VOTES_COPY.he.duelLastInPass)).toBe(true);
      expect(byId(screens, 'pair-1')?.opens.neither).toBe(single?.id);
      expect(
        screens.filter(({ steps }) => steps?.back === 'pair-1').map(({ steps }) => steps?.forward)
      ).toEqual([single?.id, single?.id]);
    });

    it('alternates sides by round, as the section does', () => {
      const screens = day(4);
      const firstOf = (id: string) => byId(screens, id)?.content.answers?.[0]?.id;
      expect(firstOf('pair-0')).toBe('q0');
      expect(firstOf('pair-1')).toBe('q3');
    });
  });

  describe('what a resident is told', () => {
    it('teaches the one gesture on the first question only, then shows the neighbours post', () => {
      const withSource = {
        ...civic(),
        open: civic().open.map((ballot, index) =>
          index === 1
            ? {
                ...ballot,
                source: {
                  comments: 6,
                  reactions: 59,
                  posts: 1,
                  url: null,
                  observedAt: new Date(NOW).toISOString(),
                },
              }
            : ballot
        ),
      };
      const asked = composeDay('next', input(withSource)).filter(({ ballot }) => ballot);
      expect(asked[0].content.body).toEqual([SURFACE_WORDS.he.teach]);
      const sourced = asked.find(({ ballot }) => ballot?.source);
      expect(sourced?.content.body[0]).toContain('בפוסט המקורי');
      const plain = asked.slice(1).find(({ ballot }) => !ballot?.source);
      expect(plain?.content.body).toEqual([CIVIC_VOTES_COPY.he.prompt]);
    });

    it('drops the place from a question header: the rail carries it', () => {
      const asked = composeDay('next', input()).filter(({ ballot }) => ballot);
      for (const { content } of asked) expect(content.header).not.toContain('מתוך');
    });

    it('ends the day, says so, and offers what was decided', () => {
      const day = composeDay('next', input());
      const end = day.findIndex(({ id }) => id === 'day-end');
      expect(end).toBeGreaterThan(0);
      expect(day[end - 1].ballot).not.toBeNull();
      expect(day[end + 1].id).toBe('record');
      expect(day[end].opens['to-record']).toBe('record');
      const bare = composeDay('next', input({ ...civic(), record: null }));
      expect(bare.find(({ id }) => id === 'day-end')?.opens).toEqual({});
    });

    it('tells the first duel pair what a pick does', () => {
      const day = composeDay('duel', input());
      expect(day.find(({ id }) => id === 'pair-0')?.content.body).toEqual([
        CIVIC_VOTES_COPY.he.duelDeck,
      ]);
      expect(day.find(({ id }) => id === 'pair-1')?.content.body).toEqual([]);
    });
  });

  describe('destinationOf', () => {
    const laidOut = new Set(['pair-0', 'q1']);
    const questions = new Set(['q1', 'q2']);

    it('opens a laid-out screen', () => {
      expect(destinationOf('q1', laidOut, questions)).toEqual({ kind: 'screen', root: 'q1' });
    });

    it('sends a question left out of the canvas to the readable site', () => {
      expect(destinationOf('q2', laidOut, questions)).toEqual({ kind: 'readable', voteId: 'q2' });
    });

    it('goes nowhere for anything else', () => {
      expect(destinationOf('pair-9', laidOut, questions)).toBeNull();
    });
  });

  describe('laidOutSteps', () => {
    const screen = (id: string, steps?: DayScreen['steps']): DayScreen => ({
      ...choices(id, { header: id, body: [] }, []),
      ...(steps ? { steps } : {}),
    });
    const site = [
      screen('a'),
      screen('b'),
      screen('c'),
      screen('x', { forward: 'y', back: 'a' }),
      screen('y', { forward: 'b', back: 'a' }),
      screen('z', { forward: 'b', back: 'b' }),
    ];
    const stepsOf = (laidOut: readonly string[]) =>
      Object.fromEntries(
        laidOutSteps(site, new Set(laidOut)).map(({ id, steps }) => [id, steps ?? null])
      );

    it('keeps every step whose screen is laid out', () => {
      expect(laidOutSteps(site, new Set(site.map(({ id }) => id)))).toEqual(site);
    });

    it('goes on past a dropped off-run screen to where its own step leads', () => {
      expect(stepsOf(['a', 'b', 'c', 'x']).x).toEqual({ forward: 'b', back: 'a' });
    });

    it('goes on past a dropped run screen to its neighbour on the run', () => {
      expect(stepsOf(['a', 'c', 'z']).z).toEqual({ forward: 'c', back: 'a' });
    });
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

  it.each(variants)(
    '%s: the rail counts the run; an off-run screen stands at its pair',
    (variant) => {
      const day = composeDay(variant, input());
      const run = day.filter(({ steps }) => !steps);
      run.forEach(({ content }, at) => {
        expect(content.progress).toEqual({ at: at + 1, of: run.length });
      });
      for (const screen of day.filter(({ steps }) => steps)) {
        const back = run.findIndex(({ id }) => id === screen.steps?.back);
        expect(back).toBeGreaterThanOrEqual(0);
        expect(screen.content.progress).toEqual({ at: back + 1, of: run.length });
      }
    }
  );

  it.each(variants)(
    '%s: every step of an off-run screen leads to a screen of the day',
    (variant) => {
      const day = composeDay(variant, input());
      const ids = new Set(day.map(({ id }) => id));
      for (const { steps } of day) {
        if (!steps) continue;
        expect(ids.has(steps.forward)).toBe(true);
        expect(ids.has(steps.back)).toBe(true);
      }
    }
  );
});
