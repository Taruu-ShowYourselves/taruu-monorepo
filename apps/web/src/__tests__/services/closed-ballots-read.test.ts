/**
 * The closed-ballot record's read contract.
 *
 * What breaks if this fails: final counts print winner-first (a stance
 * signal), or an outage reads as "nothing closed".
 */

import { describe, expect, it, vi, beforeEach, type Mock } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  cache: <T>(fn: T) => fn,
}));
vi.mock('@/lib/supabase/db', () => ({ getClosedBallotRowsPage: vi.fn() }));

import { getClosedBallotRowsPage, type ClosedBallotRow } from '@/lib/supabase/db';
import { closedBallots, toClosedBallot } from '@/server/read/closed-ballots';

const row: ClosedBallotRow = {
  id: 'v1',
  title: 'הפסקות מים חוזרות',
  municipality_id: 'רעננה',
  category: 'infrastructure',
  participant_count: 12,
  opened_at: '2026-09-12T06:00:00.000Z',
  end_date: '2026-09-26T00:00:00.000Z',
  vote_options: [
    { id: 'b', text: 'נגד', votes: 10, created_at: '2026-09-01T00:00:00.000Z' },
    { id: 'a', text: 'בעד', votes: 2, created_at: '2026-09-01T00:00:00.000Z' },
  ],
};

describe('closedBallots', () => {
  beforeEach(() => (getClosedBallotRowsPage as Mock).mockReset());

  it('keeps final counts in authoring order, not by result', () => {
    expect(toClosedBallot(row).results).toEqual([
      { id: 'a', label: 'בעד', votes: 2 },
      { id: 'b', label: 'נגד', votes: 10 },
    ]);
  });

  it('carries when the topic opened beside when it closed', () => {
    expect(toClosedBallot(row)).toMatchObject({
      openedAt: '2026-09-12T06:00:00.000Z',
      closedAt: '2026-09-26T00:00:00.000Z',
    });
  });

  it('reads the window ending now for the scope asked', async () => {
    (getClosedBallotRowsPage as Mock).mockResolvedValueOnce([row]);
    const now = Date.parse('2026-09-28T00:00:00.000Z');
    const result = await closedBallots('רעננה', now);
    expect(result._unsafeUnwrap()).toHaveLength(1);
    expect(getClosedBallotRowsPage).toHaveBeenCalledWith(
      0,
      999,
      'רעננה',
      '2026-08-29T00:00:00.000Z',
      '2026-09-28T00:00:00.000Z'
    );
  });

  it('turns an outage into an error, never an empty record', async () => {
    (getClosedBallotRowsPage as Mock).mockRejectedValueOnce(new Error('down'));
    expect((await closedBallots('רעננה', 0)).isErr()).toBe(true);
  });
});
