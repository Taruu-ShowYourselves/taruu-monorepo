/**
 * A vote's breakdowns (docs/LIVE_TALLY.md §4): how its answers split by one
 * dimension of the residents who gave them. Pure: no React, no DOM, no clock
 * but the one passed in.
 *
 * One table holds every dimension, its values in print order and how a
 * resident's value is read, so the ballot's cohort, the API's validation and
 * the print all follow the same rule, and a new dimension needs no migration.
 * The database keeps counters only and releases them in batches of at least
 * its floor; this module prints what was released, one dimension at a time,
 * and withholds a row's split until two of its options have answers.
 */

import { CIVIC_TIME_ZONE } from '@sync/shared';
import { isCount, isRecord } from './guards';
import { tallyOf, type Tally, type TallyOption } from './tally';

/** The age bands the published surveys print (IDI); the last runs open. */
export const AGE_BANDS = [
  { value: '18_24', from: 18, to: 24 },
  { value: '25_34', from: 25, to: 34 },
  { value: '35_44', from: 35, to: 44 },
  { value: '45_54', from: 45, to: 54 },
  { value: '55_64', from: 55, to: 64 },
  { value: '65_plus', from: 65, to: null },
] as const;

export type AgeBand = (typeof AGE_BANDS)[number];

/** What a resident's values are read from, at the moment of the ballot. */
export interface CohortSource {
  /** The breakdown's consent. Without it the ballot joins no breakdown, age included. */
  readonly consented: boolean;
  /** The answers the resident declared, as stored. */
  readonly answers: unknown;
  /** The verified identity document's date of birth (YYYY-MM-DD), if there is one. */
  readonly dateOfBirth: string | null;
}

/** How a dimension reads a resident's value at the moment `at`. */
type Read = (source: CohortSource, at: number) => unknown;

/** A declared answer, as stored under the dimension's id. */
const declared =
  (id: string): Read =>
  (source) =>
    isRecord(source.answers) ? source.answers[id] : undefined;

/** The age band of the verified date of birth. */
const ageAtBallot: Read = (source, at) => ageBandOf(source.dateOfBirth, at);

/**
 * Every dimension, its values in natural print order (age ascending,
 * religiosity from haredi to secular, camp from right to left), and how a
 * resident's value is read. Values are slugs, as the database stores them.
 */
export const DIMENSIONS = [
  { id: 'gender', values: ['woman', 'man'], read: declared('gender') },
  { id: 'community', values: ['jewish', 'arab', 'druze', 'other'], read: declared('community') },
  { id: 'camp', values: ['right', 'centre', 'left'], read: declared('camp') },
  {
    id: 'religiosity',
    values: ['haredi', 'religious', 'traditional', 'secular'],
    read: declared('religiosity'),
  },
  { id: 'age', values: AGE_BANDS.map((band) => band.value), read: ageAtBallot },
] as const;

export type Dimension = (typeof DIMENSIONS)[number];
export type DimensionId = Dimension['id'];
export type DimensionValue<D extends DimensionId = DimensionId> = Extract<
  Dimension,
  { id: D }
>['values'][number];

/** One resident's values at the moment of a ballot: the dimensions they are in. */
export type Cohort = Readonly<Partial<Record<DimensionId, string>>>;

const isValueOf = (dimension: Dimension, value: unknown): value is string =>
  typeof value === 'string' && (dimension.values as readonly string[]).includes(value);

/** The calendar day in Israel at `at`, as year, month and day. */
const civicDayOf = (at: number): readonly [number, number, number] => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: CIVIC_TIME_ZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(at);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((each) => each.type === type)?.value);
  return [part('year'), part('month'), part('day')];
};

/** Whole years from a date of birth (YYYY-MM-DD) to the day in Israel at `at`; null if unreadable. */
export function ageOn(dateOfBirth: string, at: number): number | null {
  const born = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfBirth);
  if (!born) return null;
  const [year, month, day] = civicDayOf(at);
  const [birthYear, birthMonth, birthDay] = [born[1], born[2], born[3]].map(Number);
  const hadBirthday = month > birthMonth || (month === birthMonth && day >= birthDay);
  const age = year - birthYear - (hadBirthday ? 0 : 1);
  return age >= 0 ? age : null;
}

/** The age band of a date of birth at `at`; null without one, or below the first band. */
export function ageBandOf(dateOfBirth: string | null, at: number): AgeBand['value'] | null {
  const age = dateOfBirth === null ? null : ageOn(dateOfBirth, at);
  if (age === null) return null;
  return (
    AGE_BANDS.find((band) => age >= band.from && (band.to === null || age <= band.to))?.value ??
    null
  );
}

/**
 * The cohort a ballot carries: every dimension the resident is in at `at`,
 * read by the table. Nothing without the breakdown's consent. A value the
 * table does not hold (an answer withdrawn, "prefer not to say", a retired
 * value) is no value: the resident is simply not in that dimension.
 */
export function cohortOf(source: CohortSource, at: number): Cohort {
  if (!source.consented) return {};
  const entries = DIMENSIONS.flatMap((dimension) => {
    const value = dimension.read(source, at);
    return isValueOf(dimension, value) ? [[dimension.id, value] as const] : [];
  });
  return Object.fromEntries(entries);
}

/** One released counter: the answers of one value of a dimension that chose one option. */
export interface BreakdownCell {
  readonly dimension: string;
  readonly value: string;
  readonly optionId: string;
  readonly released: number;
}

/** A vote's breakdowns as the database releases them: counters only, never pending. */
export interface BreakdownReading {
  /** The release floor: no released count is smaller, and none moves by less. */
  readonly floor: number;
  /** The vote's answers, every one, in a breakdown or not. */
  readonly ballots: number;
  readonly cells: readonly BreakdownCell[];
}

/** One value of a dimension: its split, or null while it is withheld. */
export interface BreakdownRow {
  readonly value: string;
  /** Withheld (null) until two of its options have released answers. */
  readonly split: Tally | null;
}

export interface BreakdownTable {
  readonly dimension: DimensionId;
  /** Every value, in the dimension's order, printed or withheld. */
  readonly rows: readonly BreakdownRow[];
  /**
   * The vote's answers this table does not print: undeclared, still pending,
   * or in a withheld row. One count, with no option.
   */
  readonly unprinted: number;
}

/**
 * Every dimension's table for a vote. A row prints its split, from released
 * counts over the vote's own options in authoring order, when at least two
 * of those options have released answers: a row of one would say how every
 * member answered. Cells of a value, a dimension or an option the vote and
 * the table do not hold print nowhere.
 */
export function breakdownOf(
  reading: BreakdownReading,
  options: readonly TallyOption[]
): readonly BreakdownTable[] {
  return DIMENSIONS.map((dimension) => {
    const rows = dimension.values.map((value): BreakdownRow => {
      const released = new Map(
        reading.cells
          .filter((cell) => cell.dimension === dimension.id && cell.value === value)
          .map((cell) => [cell.optionId, cell.released] as const)
      );
      const counted = options.map((option) => ({ ...option, votes: released.get(option.id) ?? 0 }));
      const answered = counted.filter((option) => option.votes > 0).length;
      return { value, split: answered >= 2 ? tallyOf(counted) : null };
    });
    const printed = rows.reduce((total, row) => total + (row.split?.total ?? 0), 0);
    return { dimension: dimension.id, rows, unprinted: Math.max(0, reading.ballots - printed) };
  });
}

/** One row of one dimension, as a key no slug can collide with. */
const rowKey = (dimension: string, value: string): string => `${dimension}/${value}`;

/**
 * The reading as it may leave the server (docs/LIVE_TALLY.md §4.4): only the
 * cells of the rows that print. A withheld row's counts, and every cell of a
 * dimension, value or option the table and the vote do not hold, stay
 * behind. `breakdownOf` over what is sent prints exactly what it prints over
 * the whole reading, and a reader holding fewer of the vote's options can
 * only withhold more, never print a row the server withheld.
 */
export function suppressedOf(
  reading: BreakdownReading,
  options: readonly TallyOption[]
): BreakdownReading {
  const printed = new Set(
    breakdownOf(reading, options).flatMap((table) =>
      table.rows.flatMap((row) => (row.split === null ? [] : [rowKey(table.dimension, row.value)]))
    )
  );
  const held = new Set(options.map((option) => option.id));
  return {
    floor: reading.floor,
    ballots: reading.ballots,
    cells: reading.cells.filter(
      (cell) => printed.has(rowKey(cell.dimension, cell.value)) && held.has(cell.optionId)
    ),
  };
}

/** Whether any table prints a row: without one, the panel prints its empty state. */
export const printsAny = (tables: readonly BreakdownTable[]): boolean =>
  tables.some((table) => table.rows.some((row) => row.split !== null));

const isCell = (value: unknown): value is BreakdownCell =>
  isRecord(value) &&
  typeof value.dimension === 'string' &&
  typeof value.value === 'string' &&
  typeof value.optionId === 'string' &&
  isCount(value.released);

/**
 * A body checked before it is printed or sent: a reading whose every count is
 * at least its floor. A count below the floor is no reading, whoever sent it,
 * so a fault upstream fails closed rather than printing a small group.
 */
export function isBreakdownReading(value: unknown): value is BreakdownReading {
  if (!isRecord(value) || !isCount(value.floor) || value.floor <= 0) return false;
  const floor = value.floor;
  return (
    isCount(value.ballots) &&
    Array.isArray(value.cells) &&
    value.cells.every((cell) => isCell(cell) && cell.released >= floor)
  );
}
