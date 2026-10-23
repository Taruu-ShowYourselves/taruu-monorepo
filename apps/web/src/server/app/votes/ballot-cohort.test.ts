/**
 * The cohort a ballot carries (docs/LIVE_TALLY.md §4.3), read through the
 * real repositories over an in-memory stand-in for the database, so the
 * queries' own filters are what is tested.
 *
 * What breaks if this fails: a resident who never consented, or consented
 * under a notice that is not approved, joins a breakdown or has their date
 * of birth read for one; a ballot counts a dimension its notice does not
 * cover, or an age its resident never chose to give; a document still
 * awaiting review dates a ballot; another resident's row is read; a slow or
 * failed read holds up or refuses a ballot instead of casting it in no
 * breakdown; or a value reaches a log.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DIMENSIONS, FROM_DOCUMENT } from '@sync/civic/living-consensus/breakdown';
import type { BreakdownNotice } from '@sync/civic/living-consensus/consent';
import { logger } from '@/lib/logger';
import { ballotCohort, NO_COHORT } from './ballot-cohort';

/** The tables a cohort is read from, each answering `select().eq()...maybeSingle()`. */
const db = vi.hoisted(() => {
  type Row = Record<string, unknown>;
  interface Table {
    rows: Row[];
    /** A read that fails with this message. */
    fails?: string;
    /** A read that never answers until its signal ends it. */
    stalls?: boolean;
  }
  const tables = new Map<string, Table>();
  const reads: string[] = [];

  const from = (name: string) => {
    const filters: [string, unknown][] = [];
    let signal: AbortSignal | undefined;
    const query = {
      select: () => query,
      eq: (column: string, value: unknown) => {
        filters.push([column, value]);
        return query;
      },
      abortSignal: (given: AbortSignal) => {
        signal = given;
        return query;
      },
      maybeSingle: () =>
        new Promise((resolve, reject) => {
          reads.push(name);
          const abort = () => reject(new DOMException('This operation was aborted', 'AbortError'));
          if (signal?.aborted) return abort();
          signal?.addEventListener('abort', abort);
          const table = tables.get(name) ?? { rows: [] };
          if (table.stalls) return;
          if (table.fails) return resolve({ data: null, error: { message: table.fails } });
          const row = table.rows.find((each) =>
            filters.every(([column, value]) => each[column] === value)
          );
          resolve({ data: row ?? null, error: null });
        }),
    };
    return query;
  };

  return {
    tables,
    reads,
    from,
    reset: () => {
      tables.clear();
      reads.length = 0;
    },
  };
});

vi.mock('@/lib/supabase/server', () => ({ supabaseAdmin: { from: db.from } }));

const USER = '11111111-1111-4111-8111-111111111111';
const NEIGHBOUR = '22222222-2222-4222-8222-222222222222';
const AT = Date.parse('2026-10-23T12:00:00Z');

const ALL = DIMENSIONS.map((dimension) => dimension.id);

/** A registry: one approved notice over every dimension, one over the camp alone, and the rest. */
const NOTICES: readonly BreakdownNotice[] = [
  { version: 'v0', status: 'withdrawn', covers: ALL },
  { version: 'v1', status: 'approved', covers: ALL },
  { version: 'camp', status: 'approved', covers: ['camp'] },
  { version: 'v2', status: 'draft', covers: ALL },
];

const profile = (userId: string, answers: Record<string, string>, consentVersion = 'v1') => ({
  user_id: userId,
  answers,
  consent_version: consentVersion,
});

/** The cohort of USER's ballot at AT, under the test's registry. */
const cohortAt = (signal?: AbortSignal) => ballotCohort(USER, AT, signal, NOTICES);
const document = (userId: string, status: string, dateOfBirth: string) => ({
  user_id: userId,
  status,
  date_of_birth: dateOfBirth,
});

beforeEach(() => {
  db.reset();
  vi.restoreAllMocks();
});

describe('ballotCohort', () => {
  it("reads nothing more without the resident's consent, the date of birth included", async () => {
    db.tables.set('voter_profiles', { rows: [profile(NEIGHBOUR, { gender: 'man' })] });
    db.tables.set('identity_documents', { rows: [document(USER, 'verified', '1991-10-23')] });

    expect(await cohortAt()).toEqual(NO_COHORT);
    expect(db.reads).toEqual(['voter_profiles']);
  });

  it('carries the consented answers and the age band on the day of the ballot', async () => {
    db.tables.set('voter_profiles', {
      rows: [profile(USER, { gender: 'woman', camp: 'centre', age: FROM_DOCUMENT })],
    });
    db.tables.set('identity_documents', {
      rows: [
        document(NEIGHBOUR, 'verified', '1950-01-01'),
        document(USER, 'verified', '1991-10-23'),
      ],
    });

    // Thirty-five on the day of the ballot itself.
    expect(await cohortAt()).toEqual({ gender: 'woman', camp: 'centre', age: '35_44' });
  });

  it('dates no ballot from a document still awaiting review', async () => {
    db.tables.set('voter_profiles', {
      rows: [profile(USER, { religiosity: 'secular', age: FROM_DOCUMENT })],
    });
    db.tables.set('identity_documents', { rows: [document(USER, 'pending_review', '1991-10-23')] });

    expect(await cohortAt()).toEqual({ religiosity: 'secular' });
    expect(db.reads).toEqual(['voter_profiles', 'identity_documents']);
  });

  it.each([
    ['a withdrawn notice', 'v0'],
    ['a draft', 'v2'],
    ['a version the registry does not hold', 'v9'],
  ])('counts nothing under %s, and reads no date of birth', async (_, version) => {
    db.tables.set('voter_profiles', {
      rows: [profile(USER, { gender: 'woman', age: FROM_DOCUMENT }, version)],
    });
    db.tables.set('identity_documents', { rows: [document(USER, 'verified', '1991-10-23')] });

    expect(await cohortAt()).toEqual(NO_COHORT);
    expect(db.reads).toEqual(['voter_profiles']);
  });

  it('counts only the dimensions its notice covers', async () => {
    db.tables.set('voter_profiles', {
      rows: [profile(USER, { gender: 'woman', camp: 'left', age: FROM_DOCUMENT }, 'camp')],
    });
    db.tables.set('identity_documents', { rows: [document(USER, 'verified', '1991-10-23')] });

    expect(await cohortAt()).toEqual({ camp: 'left' });
    expect(db.reads).toEqual(['voter_profiles']);
  });

  it('reads no date of birth for a resident who did not tick the age box', async () => {
    db.tables.set('voter_profiles', { rows: [profile(USER, { camp: 'right' })] });
    db.tables.set('identity_documents', { rows: [document(USER, 'verified', '1991-10-23')] });

    expect(await cohortAt()).toEqual({ camp: 'right' });
    expect(db.reads).toEqual(['voter_profiles']);
  });

  it.each(['voter_profiles', 'identity_documents'])(
    'casts in no breakdown when %s cannot be read, and logs neither the cause nor a value',
    async (failing) => {
      const warn = vi.spyOn(logger, 'warn');
      db.tables.set('voter_profiles', {
        rows: [profile(USER, { community: 'druze', age: FROM_DOCUMENT })],
      });
      db.tables.set('identity_documents', { rows: [document(USER, 'verified', '1991-10-23')] });
      // A cause that echoes what was read.
      db.tables.set(failing, {
        rows: [],
        fails: 'unexpected token in {"community":"druze"} 1991-10-23',
      });

      expect(await cohortAt()).toEqual(NO_COHORT);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0][1]).toMatchObject({ read: expect.stringContaining(failing) });
      expect(JSON.stringify(warn.mock.calls)).not.toMatch(/druze|1991|unexpected token/);
    }
  );

  it('casts in no breakdown when the budget runs out, and starts no read after it', async () => {
    const warn = vi.spyOn(logger, 'warn');
    db.tables.set('voter_profiles', { rows: [profile(USER, { gender: 'woman' })], stalls: true });
    db.tables.set('identity_documents', { rows: [document(USER, 'verified', '1991-10-23')] });
    const budget = new AbortController();

    const cohort = cohortAt(budget.signal);
    budget.abort();

    expect(await cohort).toEqual(NO_COHORT);
    expect(db.reads).toEqual(['voter_profiles']);
    expect(warn.mock.calls[0][1]).toMatchObject({ timedOut: true });
  });

  it('ends a stalled date-of-birth read with the same budget', async () => {
    db.tables.set('voter_profiles', {
      rows: [profile(USER, { gender: 'woman', age: FROM_DOCUMENT })],
    });
    db.tables.set('identity_documents', {
      rows: [document(USER, 'verified', '1991-10-23')],
      stalls: true,
    });
    const budget = new AbortController();

    const cohort = cohortAt(budget.signal);
    await vi.waitFor(() => expect(db.reads).toEqual(['voter_profiles', 'identity_documents']));
    budget.abort();

    expect(await cohort).toEqual(NO_COHORT);
  });

  it('reads no date of birth once the budget has run out', async () => {
    db.tables.set('voter_profiles', {
      rows: [profile(USER, { gender: 'woman', age: FROM_DOCUMENT })],
    });
    const spent = AbortSignal.abort();

    expect(await cohortAt(spent)).toEqual(NO_COHORT);
    expect(db.reads).toEqual(['voter_profiles']);
  });
});
