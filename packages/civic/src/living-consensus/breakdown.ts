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
  /**
   * The dimensions the resident's consent counts: those its approved notice
   * covers (consent.ts). Empty without a consent under an approved notice,
   * and then the ballot joins no breakdown, age included.
   */
  readonly covers: readonly DimensionId[];
  /** The resident's choices, as stored: a declared value, or `document`, per dimension. */
  readonly answers: unknown;
  /** The verified document's date of birth (YYYY-MM-DD); read only where a choice asks for it. */
  readonly dateOfBirth: string | null;
}

/** How a dimension reads a resident's value at the moment `at`. */
type Read = (source: CohortSource, at: number) => unknown;

/** The resident's stored choice for one dimension. */
const choiceOf = (source: Pick<CohortSource, 'answers'>, id: string): unknown =>
  isRecord(source.answers) ? source.answers[id] : undefined;

/**
 * The choice a resident stores for a dimension read off the verified
 * document: count me in it. Never the value it reads.
 */
export const FROM_DOCUMENT = 'document';

/** A declared answer, as stored under the dimension's id. */
const declared =
  (id: string): Read =>
  (source) =>
    choiceOf(source, id);

/** A value read off the verified document, where the resident chose to be counted by it. */
const offDocument =
  (id: string, read: Read): Read =>
  (source, at) =>
    choiceOf(source, id) === FROM_DOCUMENT ? read(source, at) : undefined;

/** The age band of the verified date of birth. */
const ageAtBallot: Read = (source, at) => ageBandOf(source.dateOfBirth, at);

/**
 * Every dimension, its values in natural print order (age ascending,
 * religiosity from haredi to secular, camp from right to left), where a
 * resident's value comes from (declared by them, or read off the verified
 * document where they chose it) and how it is read. Values are slugs, as
 * the database stores them.
 */
export const DIMENSIONS = [
  { id: 'gender', values: ['woman', 'man'], source: 'declared', read: declared('gender') },
  {
    id: 'community',
    values: ['jewish', 'arab', 'druze', 'other'],
    source: 'declared',
    read: declared('community'),
  },
  { id: 'camp', values: ['right', 'centre', 'left'], source: 'declared', read: declared('camp') },
  {
    id: 'religiosity',
    values: ['haredi', 'religious', 'traditional', 'secular'],
    source: 'declared',
    read: declared('religiosity'),
  },
  {
    id: 'age',
    values: AGE_BANDS.map((band) => band.value),
    source: 'document',
    read: offDocument('age', ageAtBallot),
  },
] as const;

export type Dimension = (typeof DIMENSIONS)[number];
export type DimensionId = Dimension['id'];
export type DimensionValue<D extends DimensionId = DimensionId> = Extract<
  Dimension,
  { id: D }
>['values'][number];

/** A dimension the resident answers themselves. */
export type DeclaredDimension = Extract<Dimension, { source: 'declared' }>;
/** A dimension read off the verified document, counted only where the resident chose it. */
export type DocumentDimension = Extract<Dimension, { source: 'document' }>;

/** The dimensions a resident is asked, in the table's order. */
export const DECLARED_DIMENSIONS: readonly DeclaredDimension[] = DIMENSIONS.filter(
  (dimension): dimension is DeclaredDimension => dimension.source === 'declared'
);

/** The dimensions read off the document: a box each, which the resident may tick. */
export const DOCUMENT_DIMENSIONS: readonly DocumentDimension[] = DIMENSIONS.filter(
  (dimension): dimension is DocumentDimension => dimension.source === 'document'
);

/**
 * A resident's choices: a declared dimension's own value, `document` for a
 * dimension read off the document, or no key for "prefer not to say".
 */
export type Answers = Readonly<Partial<Record<DimensionId, string>>>;

/** One resident's values at the moment of a ballot: the dimensions they are in. */
export type Cohort = Readonly<Partial<Record<DimensionId, string>>>;

const isValueOf = (dimension: Dimension, value: unknown): value is string =>
  typeof value === 'string' && (dimension.values as readonly string[]).includes(value);

/** A choice a dimension takes: its own value, or `document` for one read off the document. */
const isChoiceOf = (dimension: Dimension, value: unknown): value is string =>
  dimension.source === 'document' ? value === FROM_DOCUMENT : isValueOf(dimension, value);

/**
 * A resident's choices as they may be stored (docs/LIVE_TALLY.md §4.2), for
 * a consent that counts `covers`. Every key is a covered dimension and every
 * value a choice it takes. Anything else (a dimension the consent does not
 * cover, a key of no dimension, a value the dimension does not take, the
 * value a document dimension reads, a body that is not a plain object)
 * refuses the whole body, so nothing unchecked is stored beside it. "Prefer
 * not to say" is no key. The result is a fresh object of what was checked.
 */
export function answersOf(input: unknown, covers: readonly DimensionId[]): Answers | null {
  if (!isRecord(input)) return null;
  const checked = Object.entries(input).map(([key, value]) => {
    const dimension = DIMENSIONS.find((each) => each.id === key && covers.includes(each.id));
    return dimension && isChoiceOf(dimension, value) ? ([dimension.id, value] as const) : null;
  });
  return checked.every((entry) => entry !== null) ? Object.fromEntries(checked) : null;
}

/** Every answer a stored row keeps, in its stored words, the table's or not. */
export type StoredAnswers = Readonly<Record<string, string>>;

/**
 * Every answer a stored row keeps, for the resident to see what is held: each
 * key with a string value, whether the table still takes it or not. A save
 * replaces them all.
 */
export function storedAnswersOf(stored: unknown): StoredAnswers {
  if (!isRecord(stored)) return {};
  return Object.fromEntries(
    Object.entries(stored).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string'
    )
  );
}

/**
 * The choices a stored row holds that the table still takes, for the
 * resident's form: a retired value, or anything else, asks as no answer and
 * is dropped by the next save.
 */
export function heldAnswersOf(stored: unknown): Answers {
  if (!isRecord(stored)) return {};
  return Object.fromEntries(
    Object.entries(stored).filter(([key, value]) => {
      const dimension = DIMENSIONS.find((each) => each.id === key);
      return dimension !== undefined && isChoiceOf(dimension, value);
    })
  );
}

/**
 * Whether a ballot's cohort reads the document: a dimension the consent
 * covers is read off it, and the resident chose it. Otherwise the date of
 * birth is never read.
 */
export const readsDocument = (source: Pick<CohortSource, 'covers' | 'answers'>): boolean =>
  DOCUMENT_DIMENSIONS.some(
    (dimension) =>
      source.covers.includes(dimension.id) && choiceOf(source, dimension.id) === FROM_DOCUMENT
  );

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
 * The cohort a ballot carries: every dimension the resident's consent counts
 * and they are in at `at`, read by the table. Nothing without a consent
 * under an approved notice (`covers` empty). A value the dimension does not
 * hold (an answer withdrawn, "prefer not to say", a retired value, a
 * document dimension not chosen) is no value: the resident is simply not in
 * that dimension.
 */
export function cohortOf(source: CohortSource, at: number): Cohort {
  const entries = DIMENSIONS.filter((dimension) => source.covers.includes(dimension.id)).flatMap(
    (dimension) => {
      const value = dimension.read(source, at);
      return isValueOf(dimension, value) ? [[dimension.id, value] as const] : [];
    }
  );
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
