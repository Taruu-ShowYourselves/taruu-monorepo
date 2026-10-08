/**
 * The record's shared readings (docs/SITE_BENTO_LIVE.md §3).
 *
 * What breaks if this fails: every reader waits on the database again, a
 * vote's state is frozen at the time of the reading instead of the render,
 * a vote that closed between two readings is counted twice in the mandate,
 * or a vote moderation hid is printed on an open desk.
 */

import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { okAsync } from 'neverthrow';

vi.mock('server-only', () => ({}));
vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  cache: <T>(fn: T) => fn,
}));
// The data cache itself is Next's; here it passes the load through, and the
// test reads what it was asked to keep.
vi.mock('next/cache', () => ({ unstable_cache: vi.fn((load: unknown) => load) }));
vi.mock('@/lib/supabase/db', () => ({
  getActiveVotesWithOptions: vi.fn(),
  getDecidedVotesWithOptionsPage: vi.fn(),
  getLatestClosedVotes: vi.fn(),
  getMostDiscussedClosedVotes: vi.fn(),
  getVotesPage: vi.fn(),
  getVoteTownsPage: vi.fn(),
}));
vi.mock('@/server/read/active-votes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/server/read/active-votes')>()),
}));

import { unstable_cache } from 'next/cache';
import { getDecidedVotesWithOptionsPage, getVotesPage } from '@/lib/supabase/db';
import { RECORD_READ } from '@/lib/living-consensus/params';
import { sharedRead } from '@/server/read/shared';
import { closedRecordPage } from '@/server/read/latest-closures';
import * as openVotes from '@/server/read/active-votes';
import { civicMandate } from '@/server/read/mandate';

const ballot = (id: string, status: string, end: string, votes: [number, number]) => ({
  id,
  title: `topic ${id}`,
  municipality_id: 'רעננה',
  status,
  end_date: end,
  participant_count: votes[0] + votes[1],
  resolution_status: null,
  hidden_at: null,
  options: [
    { id: `${id}-a`, text: 'בעד', votes: votes[0] },
    { id: `${id}-b`, text: 'נגד', votes: votes[1] },
  ],
  source: null,
});

describe('sharedRead', () => {
  it('keeps one reading per name and arguments, refreshed on its window, tagged by name', () => {
    const load = async (town: string) => [town];
    sharedRead('closed-page', 300, load);
    expect(unstable_cache).toHaveBeenCalledWith(load, ['shared-read', 'closed-page'], {
      revalidate: 300,
      tags: ['read:closed-page'],
    });
  });

  it('refreshes open votes on the ledger poll and the closed record on its own window', () => {
    const windows = (unstable_cache as Mock).mock.calls.map(([, [, name], { revalidate }]) => [
      name,
      revalidate,
    ]);
    expect(windows).toEqual(
      expect.arrayContaining([
        ['open-votes', RECORD_READ.openSeconds],
        ['closed-page', RECORD_READ.closedSeconds],
        ['closed-towns', RECORD_READ.closedSeconds],
        ['mandate-decided', RECORD_READ.closedSeconds],
      ])
    );
  });
});

describe('closedRecordPage', () => {
  beforeEach(() => {
    (getVotesPage as Mock).mockReset();
  });

  it("derives each vote's state at the read, from the shared rows", async () => {
    (getVotesPage as Mock).mockResolvedValue({
      rows: [ballot('v1', 'ended', '2026-09-01T00:00:00.000Z', [0, 0])],
      total: 1,
    });
    const page = (await closedRecordPage(null, 0, 24))._unsafeUnwrap();
    expect(page.total).toBe(1);
    expect(page.entries[0]).toMatchObject({ id: 'v1', state: 'unanswered' });
  });

  it('is a failure, never an empty record, when there is no reading', async () => {
    (getVotesPage as Mock).mockRejectedValue(new Error('statement timeout'));
    expect((await closedRecordPage(null, 0, 24))._unsafeUnwrapErr()).toMatchObject({
      kind: 'DB',
      op: 'closedRecordPage.read',
    });
  });
});

describe('civicMandate', () => {
  it('counts a vote in both readings once, by the decided reading', async () => {
    const closed = ballot('v1', 'ended', '2026-10-01T00:00:00.000Z', [7, 2]);
    const stillCachedOpen = ballot('v1', 'active', '2026-10-01T00:00:00.000Z', [6, 2]);
    (getDecidedVotesWithOptionsPage as Mock).mockResolvedValue([closed]);
    vi.spyOn(openVotes, 'activeVotes').mockReturnValue(
      okAsync([stillCachedOpen] as unknown as openVotes.ActiveVoteRow[])
    );

    const mandate = await civicMandate();
    const all = [...(mandate?.national ?? []), ...(mandate?.municipal ?? [])];
    expect(all.map((decision) => [decision.voteId, decision.standing, decision.ballots])).toEqual([
      ['v1', 'decided', 9],
    ]);
  });
});
