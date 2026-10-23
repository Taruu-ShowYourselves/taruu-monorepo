/**
 * The breakdown's rule (docs/LIVE_TALLY.md §4; L3 for the print).
 *
 * What breaks if this fails: a ballot joins a breakdown its voter never
 * consented to, or carries a value the table does not hold; something other
 * than a declared answer is stored beside the answers; an age is read
 * off the wrong day; a row prints the split of one option, which says how
 * every member answered; or the panel's counts stop adding up to the vote.
 */

import { describe, expect, it } from 'vitest';
import { DEFAULT_BALLOT_OPTIONS } from '@sync/shared';
import {
  AGE_BANDS,
  DECLARED_DIMENSIONS,
  DIMENSIONS,
  DOCUMENT_DIMENSIONS,
  FROM_DOCUMENT,
  ageBandOf,
  ageOn,
  answersOf,
  breakdownOf,
  heldAnswersOf,
  cohortOf,
  isBreakdownReading,
  readsDocument,
  printsAny,
  storedAnswersOf,
  suppressedOf,
  type BreakdownCell,
  type BreakdownReading,
  type BreakdownTable,
} from './breakdown';
import type { TallyOption } from './tally';

const at = (iso: string) => Date.parse(iso);

const OPTIONS: TallyOption[] = DEFAULT_BALLOT_OPTIONS.map((label, index) => ({
  id: `option-${index}`,
  label,
  votes: 0,
  createdAt: '2026-10-01T00:00:00.000Z',
}));

/** A dimension's table, or the test fails saying which is missing. */
const tableOf = (tables: readonly BreakdownTable[], dimension: string): BreakdownTable => {
  const table = tables.find((each) => each.dimension === dimension);
  if (!table) throw new Error(`no ${dimension} table`);
  return table;
};

const cell = (
  dimension: string,
  value: string,
  option: number,
  released: number
): BreakdownCell => ({
  dimension,
  value,
  optionId: `option-${option}`,
  released,
});

describe('the dimension table', () => {
  it('names each dimension once and each value once within it', () => {
    const ids = DIMENSIONS.map((dimension) => dimension.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const dimension of DIMENSIONS) {
      expect(new Set(dimension.values).size).toBe(dimension.values.length);
    }
  });

  it('takes the age values from the band table, in its order', () => {
    const age = DIMENSIONS.find((dimension) => dimension.id === 'age');
    expect(age?.values).toEqual(AGE_BANDS.map((band) => band.value));
  });

  it('stores values the database accepts: lower-case slugs', () => {
    for (const dimension of DIMENSIONS) {
      expect(dimension.id).toMatch(/^[a-z][a-z_]{0,31}$/);
      for (const value of dimension.values) expect(value).toMatch(/^[a-z0-9][a-z0-9_]{0,31}$/);
    }
  });
});

const ALL = DIMENSIONS.map((dimension) => dimension.id);

describe('answersOf', () => {
  it('asks the declared dimensions and offers a box for each read off the document', () => {
    expect([...DECLARED_DIMENSIONS, ...DOCUMENT_DIMENSIONS].map((each) => each.id).sort()).toEqual(
      [...ALL].sort()
    );
    expect(DOCUMENT_DIMENSIONS.map((dimension) => dimension.id)).toEqual(['age']);
  });

  it('keeps each answer and the choice to be counted by the document', () => {
    expect(answersOf({ gender: 'woman', camp: 'centre', age: FROM_DOCUMENT }, ALL)).toEqual({
      gender: 'woman',
      camp: 'centre',
      age: FROM_DOCUMENT,
    });
    expect(answersOf({}, ALL)).toEqual({});
  });

  it('accepts every value of every declared dimension', () => {
    for (const dimension of DECLARED_DIMENSIONS) {
      for (const value of dimension.values) {
        expect(answersOf({ [dimension.id]: value }, ALL)).toEqual({ [dimension.id]: value });
      }
    }
  });

  it.each([
    ['the value the document reads, never stored', { age: '25_34' }],
    ['a dimension the consent does not cover', { gender: 'woman', religiosity: 'secular' }],
    ['a key of no dimension', { gender: 'woman', favourite: 'tea' }],
    ['a value its dimension does not hold', { camp: 'centre-left' }],
    ["another dimension's value", { gender: 'secular' }],
    ['the document choice on a declared dimension', { gender: FROM_DOCUMENT }],
    ['a null where no key is meant', { gender: null }],
    ['a number', { camp: 2 }],
    ['a prototype key', JSON.parse('{"__proto__": "woman"}')],
  ])('refuses the whole body for %s', (_, body) => {
    expect(answersOf(body, ['gender', 'camp', 'age'])).toBeNull();
  });

  it.each([null, undefined, 'woman', 7, ['woman'], true])(
    'refuses %j, which is no object',
    (body) => {
      expect(answersOf(body, ALL)).toBeNull();
    }
  );

  it('refuses every answer under a consent that covers nothing', () => {
    expect(answersOf({ gender: 'woman' }, [])).toBeNull();
    expect(answersOf({}, [])).toEqual({});
  });

  it('returns a fresh object, never the one it was given', () => {
    const body = { gender: 'man' };
    const answers = answersOf(body, ALL);
    expect(answers).toEqual(body);
    expect(answers).not.toBe(body);
  });
});

describe('age', () => {
  it('turns a year older on the birthday itself, by the day in Israel', () => {
    // 22:30 UTC on 1 Jan is already 2 Jan in Israel.
    expect(ageOn('2008-01-02', at('2026-01-01T22:30:00Z'))).toBe(18);
    expect(ageOn('2008-01-02', at('2026-01-01T21:30:00Z'))).toBe(17);
  });

  it('bands at each edge, and leaves a minor out', () => {
    const on = at('2026-06-15T12:00:00Z');
    expect(ageBandOf('2008-06-16', on)).toBeNull();
    expect(ageBandOf('2008-06-15', on)).toBe('18_24');
    expect(ageBandOf('2001-06-16', on)).toBe('18_24');
    expect(ageBandOf('2001-06-15', on)).toBe('25_34');
    expect(ageBandOf('1961-06-15', on)).toBe('65_plus');
    expect(ageBandOf('1921-01-01', on)).toBe('65_plus');
  });

  it('reads nothing from no date or an unreadable one', () => {
    const on = at('2026-06-15T12:00:00Z');
    expect(ageBandOf(null, on)).toBeNull();
    expect(ageBandOf('15/06/1990', on)).toBeNull();
    expect(ageOn('2030-01-01', on)).toBeNull();
  });
});

describe('cohortOf', () => {
  const on = at('2026-06-15T12:00:00Z');

  it('joins no breakdown without a consent under an approved notice, age included', () => {
    expect(
      cohortOf(
        { covers: [], answers: { gender: 'woman', age: FROM_DOCUMENT }, dateOfBirth: '1990-01-01' },
        on
      )
    ).toEqual({});
  });

  it('carries every covered value the table holds, and only those', () => {
    const cohort = cohortOf(
      {
        covers: ALL,
        answers: {
          gender: 'woman',
          camp: 'centre-left',
          religiosity: 7,
          favourite: 'tea',
          age: FROM_DOCUMENT,
        },
        dateOfBirth: '1990-01-01',
      },
      on
    );
    expect(cohort).toEqual({ gender: 'woman', age: '35_44' });
  });

  it('counts only the dimensions the notice covers', () => {
    expect(
      cohortOf(
        {
          covers: ['camp'],
          answers: { gender: 'woman', camp: 'left', age: FROM_DOCUMENT },
          dateOfBirth: '1990-01-01',
        },
        on
      )
    ).toEqual({ camp: 'left' });
  });

  it('reads the age band only where the resident chose it', () => {
    const source = { covers: ALL, dateOfBirth: '2000-01-01' } as const;
    expect(cohortOf({ ...source, answers: { age: FROM_DOCUMENT } }, on)).toEqual({ age: '25_34' });
    expect(cohortOf({ ...source, answers: {} }, on)).toEqual({});
    expect(cohortOf({ ...source, answers: { age: '25_34' } }, on)).toEqual({});
    expect(cohortOf({ ...source, answers: null }, on)).toEqual({});
  });
});

describe('storedAnswersOf', () => {
  it('keeps every answer in its stored words, taken by the table or not, and nothing else', () => {
    expect(
      storedAnswersOf({ gender: 'woman', camp: 'centre-left', favourite: 'tea', age: 3, x: {} })
    ).toEqual({ gender: 'woman', camp: 'centre-left', favourite: 'tea' });
    expect(storedAnswersOf(null)).toEqual({});
    expect(storedAnswersOf(['woman'])).toEqual({});
  });
});

describe('heldAnswersOf', () => {
  it('shows what the table still takes, and drops the rest', () => {
    expect(
      heldAnswersOf({ gender: 'woman', camp: 'centre-left', age: FROM_DOCUMENT, favourite: 'tea' })
    ).toEqual({ gender: 'woman', age: FROM_DOCUMENT });
    expect(heldAnswersOf(null)).toEqual({});
    expect(heldAnswersOf(['woman'])).toEqual({});
  });
});

describe('readsDocument', () => {
  it('reads the document only for a covered document dimension the resident chose', () => {
    expect(readsDocument({ covers: ALL, answers: { age: FROM_DOCUMENT } })).toBe(true);
    expect(readsDocument({ covers: ['gender'], answers: { age: FROM_DOCUMENT } })).toBe(false);
    expect(readsDocument({ covers: ALL, answers: { gender: 'man' } })).toBe(false);
    expect(readsDocument({ covers: [], answers: { age: FROM_DOCUMENT } })).toBe(false);
  });
});

describe('breakdownOf', () => {
  it('withholds a row until two of its options have released answers', () => {
    const gender = tableOf(
      breakdownOf(
        {
          floor: 11,
          ballots: 60,
          cells: [
            cell('gender', 'woman', 0, 11),
            cell('gender', 'man', 0, 12),
            cell('gender', 'man', 1, 11),
          ],
        },
        OPTIONS
      ),
      'gender'
    );
    expect(gender.rows.map((row) => [row.value, row.split?.total ?? null])).toEqual([
      ['woman', null],
      ['man', 23],
    ]);
  });

  it("prints a row's split over the vote's options, in authoring order", () => {
    const gender = tableOf(
      breakdownOf(
        {
          floor: 11,
          ballots: 40,
          cells: [cell('gender', 'man', 2, 11), cell('gender', 'man', 0, 33)],
        },
        OPTIONS
      ),
      'gender'
    );
    const split = gender.rows[1].split;
    expect(split?.segments.map((segment) => [segment.id, segment.votes, segment.percent])).toEqual([
      ['option-0', 33, 75],
      ['option-1', 0, 0],
      ['option-2', 11, 25],
    ]);
  });

  it('counts what a table does not print as one number, withheld rows among it', () => {
    const tables = breakdownOf(
      {
        floor: 11,
        ballots: 100,
        cells: [
          cell('gender', 'woman', 0, 11),
          cell('gender', 'man', 0, 20),
          cell('gender', 'man', 1, 15),
        ],
      },
      OPTIONS
    );
    expect(tableOf(tables, 'gender').unprinted).toBe(65);
    expect(tableOf(tables, 'age').unprinted).toBe(100);
  });

  it('prints every value in the table order, and nothing the vote or the table does not hold', () => {
    const tables = breakdownOf(
      {
        floor: 11,
        ballots: 50,
        cells: [
          cell('camp', 'left', 0, 11),
          cell('camp', 'left', 1, 11),
          cell('camp', 'centre_left', 0, 11),
          cell('camp', 'centre_left', 1, 11),
          cell('mood', 'happy', 0, 11),
          { dimension: 'camp', value: 'right', optionId: 'elsewhere', released: 11 },
        ],
      },
      OPTIONS
    );
    expect(tables.map((table) => table.dimension)).toEqual(DIMENSIONS.map((each) => each.id));
    const camp = tableOf(tables, 'camp');
    expect(camp.rows.map((row) => [row.value, row.split?.total ?? null])).toEqual([
      ['right', null],
      ['centre', null],
      ['left', 22],
    ]);
    expect(camp.unprinted).toBe(28);
  });

  it('says when nothing prints, so the panel prints its empty state', () => {
    expect(printsAny(breakdownOf({ floor: 11, ballots: 9, cells: [] }, OPTIONS))).toBe(false);
    expect(
      printsAny(
        breakdownOf(
          {
            floor: 11,
            ballots: 30,
            cells: [cell('age', '18_24', 0, 11), cell('age', '18_24', 1, 11)],
          },
          OPTIONS
        )
      )
    ).toBe(true);
  });
});

/** A deterministic stream in [0, 1), so a failing reading is named by its seed. */
const streamOf = (seed: number) => {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
};

/**
 * A reading the database could release: every count at least the floor, one
 * cell per key, over the table's values with a few the table and the vote do
 * not hold mixed in.
 */
const readingOf = (seed: number): BreakdownReading => {
  const next = streamOf(seed);
  function pick<T>(items: readonly T[]): T {
    return items[Math.floor(next() * items.length)];
  }
  const dimensions = [...DIMENSIONS.map((dimension) => dimension.id), 'mood'];
  const drawn = Array.from({ length: Math.floor(next() * 30) }, (): BreakdownCell => {
    const dimension = pick(dimensions);
    const values: readonly string[] = DIMENSIONS.find((each) => each.id === dimension)?.values ?? [
      'happy',
    ];
    return {
      dimension,
      value: next() < 0.9 ? pick(values) : 'retired',
      optionId: next() < 0.9 ? pick(OPTIONS).id : 'elsewhere',
      released: 11 + Math.floor(next() * 40),
    };
  });
  const cells = [
    ...new Map(
      drawn.map((each) => [`${each.dimension}/${each.value}/${each.optionId}`, each] as const)
    ).values(),
  ];
  const counted = cells.reduce((sum, each) => sum + each.released, 0);
  return { floor: 11, ballots: counted + Math.floor(next() * 50), cells };
};

const SEEDS = Array.from({ length: 300 }, (_, index) => index + 1);

describe('suppressedOf', () => {
  it("sends no count of a row that is withheld, a row of one option's answers above all", () => {
    const sent = suppressedOf(
      {
        floor: 11,
        ballots: 60,
        cells: [
          cell('gender', 'woman', 0, 14),
          cell('gender', 'man', 0, 12),
          cell('gender', 'man', 1, 11),
        ],
      },
      OPTIONS
    );
    expect(sent.cells).toEqual([cell('gender', 'man', 0, 12), cell('gender', 'man', 1, 11)]);
    expect(sent).toMatchObject({ floor: 11, ballots: 60 });
  });

  it('prints from what it sends exactly what it prints from the whole reading', () => {
    let printed = 0;
    let withheldWithCounts = 0;
    for (const seed of SEEDS) {
      const reading = readingOf(seed);
      const whole = breakdownOf(reading, OPTIONS);
      expect(breakdownOf(suppressedOf(reading, OPTIONS), OPTIONS), `seed ${seed}`).toEqual(whole);
      for (const table of whole) {
        for (const row of table.rows) {
          if (row.split) printed += 1;
          else if (
            reading.cells.some(
              (each) => each.dimension === table.dimension && each.value === row.value
            )
          )
            withheldWithCounts += 1;
        }
      }
    }
    // The readings reach both cases the rule decides between.
    expect(printed).toBeGreaterThan(SEEDS.length / 4);
    expect(withheldWithCounts).toBeGreaterThan(SEEDS.length / 4);
  });

  it('sends only cells of printed rows, of options the vote holds', () => {
    for (const seed of SEEDS) {
      const reading = readingOf(seed);
      const printed = new Set(
        breakdownOf(reading, OPTIONS).flatMap((table) =>
          table.rows.filter((row) => row.split).map((row) => `${table.dimension}/${row.value}`)
        )
      );
      for (const sent of suppressedOf(reading, OPTIONS).cells) {
        expect(printed.has(`${sent.dimension}/${sent.value}`), `seed ${seed}`).toBe(true);
        expect(
          OPTIONS.map((option) => option.id),
          `seed ${seed}`
        ).toContain(sent.optionId);
      }
    }
  });

  it('lets a reader holding fewer of the options withhold more, never print a withheld row', () => {
    const fewer = OPTIONS.slice(0, -1);
    for (const seed of SEEDS) {
      const reading = readingOf(seed);
      const whole = breakdownOf(reading, OPTIONS);
      const read = breakdownOf(suppressedOf(reading, OPTIONS), fewer);
      for (const [at, table] of read.entries()) {
        for (const [index, row] of table.rows.entries()) {
          if (row.split) expect(whole[at].rows[index].split, `seed ${seed}`).not.toBeNull();
        }
      }
    }
  });
});

describe('isBreakdownReading', () => {
  it('takes a reading and refuses a body that is not one', () => {
    expect(
      isBreakdownReading({ floor: 11, ballots: 3, cells: [cell('age', '18_24', 0, 11)] })
    ).toBe(true);
    expect(isBreakdownReading({ floor: 0, ballots: 3, cells: [] })).toBe(false);
    expect(isBreakdownReading({ floor: 11, ballots: -1, cells: [] })).toBe(false);
    expect(isBreakdownReading({ floor: 11, ballots: 3, cells: [{ dimension: 'age' }] })).toBe(
      false
    );
    expect(isBreakdownReading(null)).toBe(false);
  });

  it('refuses a reading with a count below its floor, so a fault upstream prints nothing', () => {
    expect(
      isBreakdownReading({ floor: 11, ballots: 30, cells: [cell('age', '18_24', 0, 10)] })
    ).toBe(false);
    expect(
      isBreakdownReading({ floor: 11, ballots: 30, cells: [cell('age', '18_24', 0, 0)] })
    ).toBe(false);
  });
});
