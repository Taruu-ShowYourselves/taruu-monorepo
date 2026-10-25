/**
 * The open record (docs/SITE_BENTO_LIVE.md §3): every open vote as the index
 * keeps it, and the details of the votes a surface prints.
 *
 * What breaks if this fails: the home counts the votes it prints instead of
 * the votes that are open, a participant is counted as a ballot, a vote with
 * no source is printed as one its source left cold, a closed or hidden vote
 * is printed as open, the same votes asked in another order are read and
 * kept twice, a surface prints its votes out of its own order, or a read
 * that failed prints as an empty record.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hotnessOf } from '@sync/shared';

vi.mock('server-only', () => ({}));
vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  cache: <T>(fn: T) => fn,
}));
/** The shared readings each read went through, by name. */
const shared = vi.hoisted(() => [] as string[]);
// The data cache itself is Next's; here it passes the load through and says
// which reading was asked.
vi.mock('next/cache', () => ({
  unstable_cache: vi.fn(
    (load: (...args: unknown[]) => unknown, [, name]: readonly string[]) =>
      (...args: unknown[]) => {
        shared.push(String(name));
        return load(...args);
      }
  ),
  revalidateTag: vi.fn(),
}));

interface Step {
  readonly step: string;
  readonly args: readonly unknown[];
}

/**
 * PostgREST as far as these reads use it: each call is recorded as the steps
 * it was built from, `in` and `range` are answered from `table`, and the
 * status and visibility filters are recorded, never applied.
 */
const calls: Step[][] = [];
let table: { readonly id: string }[] = [];
let refusal: { readonly message: string } | null = null;
/** Runs once, after the next call is answered: the record moving mid-read. */
let afterAnswer: (() => void) | null = null;

function builder() {
  const steps: Step[] = [];
  calls.push(steps);
  const query: Record<string, unknown> = {};
  for (const step of ['select', 'eq', 'is', 'order', 'in', 'range']) {
    query[step] = (...args: unknown[]) => {
      steps.push({ step, args });
      return query;
    };
  }
  query.then = (resolve: (value: unknown) => unknown) => {
    if (refusal) return resolve({ data: null, error: refusal });
    const named = steps.find(({ step }) => step === 'in');
    const range = steps.find(({ step }) => step === 'range');
    const ids = named ? new Set(named.args[1] as string[]) : null;
    const rows = table.filter((row) => ids === null || ids.has(row.id));
    const [from, to] = (range?.args ?? [0, rows.length - 1]) as [number, number];
    const answer = { data: rows.slice(from, to + 1), error: null };
    const moved = afterAnswer;
    afterAnswer = null;
    moved?.();
    return resolve(answer);
  };
  return query;
}

vi.mock('@/lib/supabase/server', () => ({
  supabaseAdmin: { from: () => builder() },
}));

import type { OpenDetailDbRow, OpenIndexDbRow } from '@/lib/supabase/db';
import { logger } from '@/lib/logger';
import { PAGE_ROWS } from '@/lib/supabase/pages';
import {
  canonicalIds,
  detailOf,
  inOrderOf,
  indexRowOf,
  openDetails,
  openDetailsNow,
  openIndex,
  sceneVoteOf,
} from '@/server/read/open-record';

const said = vi.spyOn(logger, 'info').mockImplementation(() => undefined);

beforeEach(() => {
  shared.length = 0;
  calls.length = 0;
  table = [];
  refusal = null;
  afterAnswer = null;
});
afterEach(() => {
  said.mockClear();
});

const indexed = (id: string, overrides: Partial<OpenIndexDbRow> = {}): OpenIndexDbRow => ({
  id,
  title: `נושא ${id}`,
  municipality_id: 'רעננה',
  category: 'traffic',
  participant_count: 0,
  end_date: '2026-11-20T00:00:00.000Z',
  created_at: '2026-10-01T00:00:00.000Z',
  vote_options: [],
  vote_sources: null,
  knesset_rankings: null,
  ...overrides,
});

const detailed = (id: string, overrides: Partial<OpenDetailDbRow> = {}): OpenDetailDbRow => ({
  id,
  title: `נושא ${id}`,
  description: 'התיאור המלא',
  municipality_id: 'רעננה',
  category: 'traffic',
  participant_count: 0,
  end_date: '2026-11-20T00:00:00.000Z',
  created_at: '2026-10-01T00:00:00.000Z',
  reopened_at: null,
  vote_options: [],
  vote_sources: null,
  ...overrides,
});

const stepsOf = (call: readonly Step[] | undefined, step: string) =>
  (call ?? []).filter((entry) => entry.step === step).map((entry) => entry.args);

/** A UUID per index, in code-unit order, as many as a test needs. */
const uuid = (index: number) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;

describe('indexRowOf', () => {
  it("keeps the ballots, the sum of the options' tallies, apart from the participants", () => {
    const row = indexRowOf(
      indexed('v1', { participant_count: 5, vote_options: [{ votes: 3 }, { votes: 4 }] })
    );
    expect(row).toMatchObject({ participants: 5, ballots: 7 });
  });

  it('keeps a vote with no source apart from one its source left cold', () => {
    expect(indexRowOf(indexed('v1', { vote_sources: null })).source).toBeNull();
    expect(indexRowOf(indexed('v1', { vote_sources: [] })).source).toBeNull();
    expect(
      indexRowOf(indexed('v1', { vote_sources: { comments_count: 0, reactions: {} } })).source
    ).toEqual({ comments: 0, reactions: 0 });
  });

  it('sums the reactions of every kind, and keeps the comments apart', () => {
    const row = indexRowOf(
      indexed('v1', { vote_sources: [{ comments_count: 4, reactions: { like: 2, love: 1 } }] })
    );
    expect(row.source).toEqual({ comments: 4, reactions: 3 });
  });

  it("carries a Knesset item's editorial hotness, and none for an unranked or municipal vote", () => {
    expect(indexRowOf(indexed('k1', { knesset_rankings: { hotness: 71 } })).editorialHotness).toBe(
      71
    );
    expect(
      indexRowOf(indexed('k2', { knesset_rankings: [{ hotness: 40 }] })).editorialHotness
    ).toBe(40);
    expect(indexRowOf(indexed('m1', { knesset_rankings: null })).editorialHotness).toBeNull();
    expect(indexRowOf(indexed('m2', { knesset_rankings: [] })).editorialHotness).toBeNull();
  });

  it('reads a count the database should never hold as none', () => {
    const odd = {
      ...indexed('v1'),
      participant_count: null,
      vote_options: [{ votes: -2 }, { votes: Number.NaN }, { votes: 3 }],
    } as unknown as OpenIndexDbRow;
    expect(indexRowOf(odd)).toMatchObject({ participants: 0, ballots: 3 });
  });

  it('names the town, the category and the two moments in its own words', () => {
    expect(indexRowOf(indexed('v1'))).toMatchObject({
      id: 'v1',
      town: 'רעננה',
      category: 'traffic',
      raisedAt: '2026-10-01T00:00:00.000Z',
      endsAt: '2026-11-20T00:00:00.000Z',
    });
  });
});

describe('sceneVoteOf', () => {
  it("reads the house heat from the source's engagement, and none without a source", () => {
    const sourced = indexRowOf(
      indexed('v1', {
        participant_count: 9,
        vote_sources: { comments_count: 40, reactions: { like: 120 } },
      })
    );
    expect(sceneVoteOf(sourced)).toEqual({
      id: 'v1',
      title: 'נושא v1',
      municipality: 'רעננה',
      category: 'traffic',
      heat: hotnessOf(40, 120),
      participants: 9,
      endDate: '2026-11-20T00:00:00.000Z',
    });
    expect(sceneVoteOf(indexRowOf(indexed('v2'))).heat).toBe(0);
  });
});

describe('canonicalIds', () => {
  it('is one key for the same votes in any order, each once', () => {
    expect(canonicalIds(['b', 'a', 'b', 'c'])).toEqual(['a', 'b', 'c']);
    expect(canonicalIds(['c', 'b', 'a'])).toEqual(canonicalIds(['a', 'c', 'b']));
  });

  it('orders by code units, blind to locale collation', () => {
    expect(canonicalIds(['a', 'B'])).toEqual(['B', 'a']);
  });
});

describe('inOrderOf', () => {
  it('restores the order the surface named, each vote once, leaving out a vote with no row', () => {
    const rows = [{ id: 'a' }, { id: 'c' }];
    expect(inOrderOf(['c', 'a', 'x', 'c'], rows)).toEqual([{ id: 'c' }, { id: 'a' }]);
  });
});

describe('detailOf', () => {
  it("prints the record's own fields, its options, and its source or none", () => {
    const source = {
      post_count: 1,
      comments_count: 12,
      reactions: { like: 3 },
      source_url: 'https://www.facebook.com/groups/raanana/posts/1',
      fetched_at: '2026-10-02T00:00:00.000Z',
    };
    const option = { id: 'o1', text: 'בעד', votes: 2, created_at: '2026-10-01T00:00:00.000Z' };
    expect(detailOf(detailed('v1', { vote_options: [option], vote_sources: [source] }))).toEqual({
      id: 'v1',
      title: 'נושא v1',
      description: 'התיאור המלא',
      municipality_id: 'רעננה',
      category: 'traffic',
      participant_count: 0,
      end_date: '2026-11-20T00:00:00.000Z',
      created_at: '2026-10-01T00:00:00.000Z',
      reopened_at: null,
      options: [option],
      source,
    });
    expect(detailOf(detailed('v2', { vote_options: null }))).toMatchObject({
      options: [],
      source: null,
    });
  });
});

describe('openIndex', () => {
  it('reads every open, unhidden vote, page by page, ordered by id so the pages hold still', async () => {
    table = Array.from({ length: PAGE_ROWS + 1 }, (_, index) => indexed(uuid(index)));

    const index = (await openIndex())._unsafeUnwrap();

    expect(index).toHaveLength(PAGE_ROWS + 1);
    expect(calls.map((call) => stepsOf(call, 'range'))).toEqual([
      [[0, PAGE_ROWS - 1]],
      [[PAGE_ROWS, 2 * PAGE_ROWS - 1]],
    ]);
    for (const call of calls) {
      expect(stepsOf(call, 'eq')).toEqual([['status', 'active']]);
      expect(stepsOf(call, 'is')).toEqual([['hidden_at', null]]);
      expect(stepsOf(call, 'order')).toEqual([['id', { ascending: true }]]);
    }
  });

  it('keeps a vote a shifting page boundary repeats once, as it was first read', async () => {
    table = Array.from({ length: PAGE_ROWS + 1 }, (_, index) => indexed(uuid(index + 1)));
    // A vote opens before the next page is read; its id sorts first.
    afterAnswer = () => {
      table = [indexed(uuid(0)), ...table];
    };

    const index = (await openIndex())._unsafeUnwrap();

    expect(index.map((row) => row.id)).toEqual(
      Array.from({ length: PAGE_ROWS + 1 }, (_, index) => uuid(index + 1))
    );
  });

  it('reads only what a count, an aggregate or a ranking reads', async () => {
    table = [indexed('v1')];
    await openIndex();
    const [select] = stepsOf(calls[0], 'select');
    expect(String(select?.[0])).not.toMatch(
      /description|\btext\b|source_url|fetched_at|post_count/
    );
  });

  it('says what the read took: the votes, the pages and the time', async () => {
    table = Array.from({ length: PAGE_ROWS + 1 }, (_, index) => indexed(uuid(index)));
    await openIndex();
    expect(said).toHaveBeenCalledWith('The open index was read', {
      votes: PAGE_ROWS + 1,
      pages: 2,
      ms: expect.any(Number),
    });
  });

  it('is a failure, never an empty record, when the index cannot be read', async () => {
    refusal = { message: 'statement timeout' };
    expect((await openIndex())._unsafeUnwrapErr()).toMatchObject({
      kind: 'DB',
      op: 'openIndex.read',
    });
  });
});

describe('openDetails', () => {
  it('reads nothing for no votes', async () => {
    expect((await openDetails([]))._unsafeUnwrap()).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it("reads the votes once, as one sorted set, and prints them in the surface's order", async () => {
    table = [detailed('a'), detailed('c')];

    const details = (await openDetails(['c', 'a', 'c']))._unsafeUnwrap();

    expect(calls.map((call) => stepsOf(call, 'in'))).toEqual([[['id', ['a', 'c']]]]);
    expect(details.map((detail) => detail.id)).toEqual(['c', 'a']);
    expect(shared).toEqual(['open-details']);
  });

  it('keeps only open, unhidden votes in the read itself', async () => {
    table = [detailed('a')];
    await openDetails(['a']);
    expect(stepsOf(calls[0], 'eq')).toEqual([['status', 'active']]);
    expect(stepsOf(calls[0], 'is')).toEqual([['hidden_at', null]]);
  });

  it('leaves out a vote the details no longer hold: one vote fewer, never a failure', async () => {
    table = [detailed('a')];
    const details = (await openDetails(['b', 'a']))._unsafeUnwrap();
    expect(details.map((detail) => detail.id)).toEqual(['a']);
  });

  it('splits a long list to the request line and joins it, every vote read once', async () => {
    const ids = Array.from({ length: 250 }, (_, index) => uuid(index)).reverse();
    table = ids.map((id) => detailed(id));

    const details = (await openDetails(ids))._unsafeUnwrap();

    const read = calls.flatMap((call) =>
      stepsOf(call, 'in').flatMap(([, chunk]) => chunk as string[])
    );
    expect(calls.length).toBeGreaterThan(1);
    expect(read).toHaveLength(ids.length);
    expect(new Set(read).size).toBe(ids.length);
    expect(details.map((detail) => detail.id)).toEqual(ids);
  });

  it('is a failure when the details cannot be read', async () => {
    refusal = { message: 'statement timeout' };
    expect((await openDetails(['a']))._unsafeUnwrapErr()).toMatchObject({
      kind: 'DB',
      op: 'openDetails.read',
    });
  });
});

describe('openDetailsNow', () => {
  it("reads the printed votes now, outside the shared reading, in the surface's order", async () => {
    table = [detailed('a'), detailed('c')];

    const details = (await openDetailsNow(['c', 'a']))._unsafeUnwrap();

    expect(shared).toEqual([]);
    expect(calls.map((call) => stepsOf(call, 'in'))).toEqual([[['id', ['a', 'c']]]]);
    expect(stepsOf(calls[0], 'eq')).toEqual([['status', 'active']]);
    expect(stepsOf(calls[0], 'is')).toEqual([['hidden_at', null]]);
    expect(details.map((detail) => detail.id)).toEqual(['c', 'a']);
  });

  it('reads nothing for no votes', async () => {
    expect((await openDetailsNow([]))._unsafeUnwrap()).toEqual([]);
    expect(calls).toHaveLength(0);
  });

  it('is a failure of its own name when the details cannot be read now', async () => {
    refusal = { message: 'statement timeout' };
    expect((await openDetailsNow(['a']))._unsafeUnwrapErr()).toMatchObject({
      kind: 'DB',
      op: 'openDetailsNow.read',
    });
  });
});
