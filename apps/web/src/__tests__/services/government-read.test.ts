/**
 * The government reads' failure contract (docs/SITE_BENTO_LIVE.md §2).
 *
 * What breaks if this fails: a database that times out prints the Knesset as
 * an empty house, or answers a real member's page with a 404 that search
 * engines read as the person not existing.
 */

import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  cache: <T>(fn: T) => fn,
}));
vi.mock('@/lib/supabase/server', () => ({ supabaseAdmin: { rpc: vi.fn() } }));

import { supabaseAdmin } from '@/lib/supabase/server';
import {
  governmentStats,
  knessetMemberBySlug,
  knessetRoster,
  memberReviews,
} from '@/server/read/government';

const rpc = supabaseAdmin.rpc as unknown as Mock;

/** PostgREST resolves a failure as a plain object, not an `Error`. */
const statementTimeout = {
  message: 'canceling statement due to statement timeout',
  code: '57014',
  details: null,
  hint: null,
};

const rosterRow = {
  person_id: 30_001,
  slug: 'שגית-אפיק',
  full_name: 'שגית אפיק',
  first_name: 'שגית',
  last_name: 'אפיק',
  faction_name: 'יש עתיד',
  positions: [],
  knesset_num: 25,
  source_name: 'Knesset OData',
  source_url: null,
  as_of: '2026-10-01T00:00:00.000Z',
  alignment_score: null,
  participation_score: null,
  trust_score: null,
  overall_score: null,
  matched_votes: 0,
  roll_calls: 0,
  recorded_votes: 0,
  review_count: 0,
  rating_average: null,
};

// A block body: a function returned from `beforeEach` runs as its teardown.
beforeEach(() => {
  rpc.mockReset();
});

describe('knessetRoster', () => {
  it('reads the house', async () => {
    rpc.mockResolvedValue({ data: [rosterRow], error: null });
    const read = await knessetRoster();
    expect(read._unsafeUnwrap().map((member) => member.fullName)).toEqual(['שגית אפיק']);
  });

  it("is a failure when the RPC resolves its error, carrying the database's words", async () => {
    rpc.mockResolvedValue({ data: null, error: statementTimeout });
    const read = await knessetRoster();
    expect(read._unsafeUnwrapErr()).toEqual({
      kind: 'DB',
      op: 'government.roster',
      cause: 'canceling statement due to statement timeout',
    });
  });

  it('is a failure when the client itself throws (no service-role key, #39)', async () => {
    rpc.mockImplementation(() => {
      throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set');
    });
    const read = await knessetRoster();
    expect(read._unsafeUnwrapErr()).toMatchObject({ kind: 'DB', op: 'government.roster' });
  });
});

describe('knessetMemberBySlug', () => {
  it('finds a member the roster names', async () => {
    rpc.mockResolvedValue({ data: [rosterRow], error: null });
    const read = await knessetMemberBySlug('שגית-אפיק');
    expect(read._unsafeUnwrap().personId).toBe(30_001);
  });

  it('is not found only when the roster was read and names no one by the slug', async () => {
    rpc.mockResolvedValue({ data: [rosterRow], error: null });
    const read = await knessetMemberBySlug('אין-כזה');
    expect(read._unsafeUnwrapErr()).toEqual({ kind: 'NOT_FOUND', entity: 'Knesset member' });
  });

  it('is the read failure, never not found, when the roster could not be read', async () => {
    rpc.mockResolvedValue({ data: null, error: statementTimeout });
    const read = await knessetMemberBySlug('שגית-אפיק');
    expect(read._unsafeUnwrapErr().kind).toBe('DB');
  });
});

describe('governmentStats', () => {
  it('is null, read, before the first roster sync writes a row', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    expect((await governmentStats())._unsafeUnwrap()).toBeNull();
  });

  it('is a failure, not null, when the read fails', async () => {
    rpc.mockResolvedValue({ data: null, error: statementTimeout });
    expect((await governmentStats()).isErr()).toBe(true);
  });
});

describe('memberReviews', () => {
  it('is a failure, never zero reviews, when the read fails', async () => {
    rpc.mockResolvedValue({ data: null, error: statementTimeout });
    expect((await memberReviews(30_001, null))._unsafeUnwrapErr()).toMatchObject({
      kind: 'DB',
      op: 'government.reviews',
    });
  });

  it('counts only published reviews toward the average', async () => {
    rpc.mockResolvedValue({
      data: [
        { review_id: 'a', rating: 4, body: null, created_at: '2026-10-01', is_mine: false, status: 'published' },
        { review_id: 'b', rating: 1, body: null, created_at: '2026-10-02', is_mine: true, status: 'hidden' },
      ],
      error: null,
    });
    const read = (await memberReviews(30_001, 'viewer'))._unsafeUnwrap();
    expect(read).toMatchObject({ reviewCount: 1, ratingAverage: 4 });
    expect(read.reviews).toHaveLength(2);
  });
});
