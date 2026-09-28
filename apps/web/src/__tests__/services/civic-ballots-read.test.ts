/**
 * The civic votes section's read contract.
 *
 * What breaks if this fails: option order leaks which answer leads, a topic
 * past its deadline is offered, or an outage prints as "nothing is open".
 */

import { describe, expect, it, vi, beforeEach, type Mock } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  cache: <T>(fn: T) => fn,
}));
vi.mock('@/lib/supabase/db', () => ({
  getCivicBallotRowsPage: vi.fn(),
  getKnessetRankingsByVoteIds: vi.fn(),
}));

import { KNESSET_SCOPE } from '@sync/shared';
import {
  getCivicBallotRowsPage,
  getKnessetRankingsByVoteIds,
  type CivicBallotRow,
} from '@/lib/supabase/db';
import { civicBallots, toCivicBallot } from '@/server/read/civic-ballots';

const row = (overrides: Partial<CivicBallotRow> = {}): CivicBallotRow => ({
  id: 'v1',
  title: 'מחסום במעבר חצייה',
  description: '  העירייה בנתה מחסום.  ',
  municipality_id: 'תל אביב-יפו',
  category: 'traffic',
  participant_count: 0,
  opened_at: '2026-09-20T08:00:00.000Z',
  end_date: '2026-10-10T00:00:00.000Z',
  vote_options: [
    { id: 'b', text: 'נגד', created_at: '2026-09-01T00:00:00.000Z' },
    { id: 'a', text: 'בעד', created_at: '2026-09-01T00:00:00.000Z' },
    { id: 'c', text: 'נמנע', created_at: '2026-08-01T00:00:00.000Z' },
  ],
  vote_sources: [
    {
      comments_count: 85,
      reactions: { like: 72, angry: 4 },
      post_count: 7,
      source_url: 'https://example.org/post',
      fetched_at: '2026-07-29T11:46:36.754Z',
    },
  ],
  ...overrides,
});

describe('toCivicBallot', () => {
  it('orders options as authored - never by tally, the same on every topic', () => {
    expect(toCivicBallot(row()).options.map((option) => option.label)).toEqual([
      'בעד',
      'נגד',
      'נמנע',
    ]);
    const custom = row({
      vote_options: [
        { id: 'z', text: 'אחר', created_at: '2026-09-01T00:00:00.000Z' },
        { id: 'y', text: 'נגד', created_at: '2026-09-02T00:00:00.000Z' },
      ],
    });
    expect(toCivicBallot(custom).options.map((option) => option.label)).toEqual(['נגד', 'אחר']);
  });

  it('prints source activity as separate counts, and no tallies at all', () => {
    const ballot = toCivicBallot(row());
    expect(ballot.source).toEqual({
      comments: 85,
      reactions: 76,
      posts: 7,
      url: 'https://example.org/post',
      observedAt: '2026-07-29T11:46:36.754Z',
    });
    expect(JSON.stringify(ballot)).not.toMatch(/"votes"/);
    expect(ballot.summary).toBe('העירייה בנתה מחסום.');
  });

  it('carries when the topic opened, as the ledger recorded it', () => {
    expect(toCivicBallot(row()).openedAt).toBe('2026-09-20T08:00:00.000Z');
    expect(toCivicBallot(row({ opened_at: null })).openedAt).toBeNull();
  });

  it('keeps a topic with no source, summary or options honest', () => {
    const ballot = toCivicBallot(row({ vote_sources: null, description: ' ', vote_options: null }));
    expect(ballot.source).toBeNull();
    expect(ballot.summary).toBeNull();
    expect(ballot.options).toEqual([]);
  });
});

describe('civicBallots', () => {
  beforeEach(() => {
    (getCivicBallotRowsPage as Mock).mockReset();
    (getKnessetRankingsByVoteIds as Mock).mockReset();
  });

  it('reads every page and asks only for deadlines still ahead', async () => {
    const full = Array.from({ length: 1000 }, (_, i) => row({ id: `v${i}` }));
    (getCivicBallotRowsPage as Mock).mockResolvedValueOnce(full).mockResolvedValueOnce([row()]);
    const now = Date.parse('2026-09-28T00:00:00.000Z');
    const result = await civicBallots('תל אביב-יפו', now);
    expect(result._unsafeUnwrap()).toHaveLength(1001);
    expect(getCivicBallotRowsPage).toHaveBeenCalledWith(
      1000,
      1999,
      'תל אביב-יפו',
      '2026-09-28T00:00:00.000Z'
    );
  });

  it("gives the Knesset's ballots the national desk's heat, a town's their source's", async () => {
    (getKnessetRankingsByVoteIds as Mock).mockResolvedValue(new Map([['k1', { hotness: 91 }]]));
    const source = toCivicBallot(row()).vote.heat;
    (getCivicBallotRowsPage as Mock).mockResolvedValueOnce([row({ id: 'k1' }), row({ id: 'k2' })]);
    const national = (await civicBallots(KNESSET_SCOPE, 0))._unsafeUnwrap();
    expect(national.map(({ vote }) => vote.heat)).toEqual([91, source]);
    (getCivicBallotRowsPage as Mock).mockResolvedValueOnce([row({ id: 'k1' })]);
    const town = (await civicBallots('תל אביב-יפו', 0))._unsafeUnwrap();
    expect(town[0].vote.heat).toBe(source);
    expect(getKnessetRankingsByVoteIds).toHaveBeenCalledTimes(1);
  });

  it('turns an outage into an error, never an empty list', async () => {
    (getCivicBallotRowsPage as Mock).mockRejectedValueOnce(new Error('down'));
    const result = await civicBallots('תל אביב-יפו', 0);
    expect(result.isErr()).toBe(true);
  });
});
