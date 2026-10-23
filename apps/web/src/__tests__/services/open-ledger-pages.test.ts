/**
 * The open ledger reads past PostgREST's row cap.
 *
 * What breaks if this fails: with more open votes than the cap (the reopened
 * topics alone are thousands), one request stops at the cap without saying
 * so, and every surface that counts the ledger prints the cap as the number
 * of open votes.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

const pages: { id: string }[][] = [];
const ranges: [number, number][] = [];

function builder() {
  const query: Record<string, unknown> = {};
  const self = () => query;
  for (const step of ['select', 'eq', 'is', 'order', 'in']) query[step] = vi.fn(self);
  query.range = vi.fn((from: number, to: number) => {
    ranges.push([from, to]);
    return query;
  });
  query.then = (resolve: (value: unknown) => unknown) =>
    resolve({ data: pages.shift() ?? [], error: null });
  return query;
}

vi.mock('@/lib/supabase/server', () => ({
  supabaseAdmin: { from: () => builder() },
}));

import { getActiveVotesWithOptions } from '@/lib/supabase/db';
import { PAGE_ROWS } from '@/lib/supabase/pages';

const row = (id: string) => ({ id, vote_options: [], vote_sources: null });

beforeEach(() => {
  pages.length = 0;
  ranges.length = 0;
});

describe('getActiveVotesWithOptions', () => {
  it('pages to the end of the ledger and keeps a vote that moved between pages once', async () => {
    const first = Array.from({ length: PAGE_ROWS }, (_, index) => row(`vote-${index}`));
    pages.push(first, [row(`vote-${PAGE_ROWS - 1}`), row('vote-last')]);

    const votes = await getActiveVotesWithOptions();

    expect(ranges).toEqual([
      [0, PAGE_ROWS - 1],
      [PAGE_ROWS, 2 * PAGE_ROWS - 1],
    ]);
    expect(votes).toHaveLength(PAGE_ROWS + 1);
    expect(new Set(votes.map((vote) => vote.id)).size).toBe(PAGE_ROWS + 1);
  });

  it('stops after a short first page', async () => {
    pages.push([row('only')]);

    const votes = await getActiveVotesWithOptions('חיפה');

    expect(ranges).toEqual([[0, PAGE_ROWS - 1]]);
    expect(votes.map((vote) => vote.id)).toEqual(['only']);
  });
});
