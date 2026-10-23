/**
 * GET /api/votes/[id]/breakdown (docs/LIVE_TALLY.md §4.4; L3): what leaves
 * the server, as serialized.
 *
 * What breaks if this fails: the count of a withheld row (a group whose
 * released answers all chose one option) reaches a reader; a vote moderation
 * hid keeps printing its breakdown; a fault upstream (a count below the
 * floor) prints instead of failing; or a failed read reads as no breakdown.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from '@/app/api/votes/[id]/breakdown/route';
import { getBreakdownVote, getVoteBreakdownReading } from '@/lib/supabase/db';

vi.mock('@/lib/supabase/db', () => ({
  getBreakdownVote: vi.fn(),
  getVoteBreakdownReading: vi.fn(),
}));

const VOTE = '11111111-1111-4111-8111-111111111111';
const OPTIONS = ['for', 'against', 'abstain'].map((id, index) => ({
  id,
  text: id,
  votes: 0,
  created_at: `2026-10-0${index + 1}T00:00:00.000Z`,
}));

const cell = (dimension: string, value: string, optionId: string, released: number) => ({
  dimension,
  value,
  optionId,
  released,
});

const READING = {
  floor: 11,
  ballots: 80,
  cells: [
    // Every released woman chose one option: the row is withheld.
    cell('gender', 'woman', 'for', 14),
    cell('gender', 'man', 'for', 12),
    cell('gender', 'man', 'against', 11),
    // An option the vote does not hold.
    cell('age', '25_34', 'elsewhere', 20),
  ],
};

const call = (id: string) =>
  GET(new NextRequest(`http://localhost/api/votes/${id}/breakdown`), {
    params: Promise.resolve({ id }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getBreakdownVote).mockResolvedValue({ options: OPTIONS });
  vi.mocked(getVoteBreakdownReading).mockResolvedValue(READING);
});

describe('GET /api/votes/[id]/breakdown', () => {
  it('sends only the cells of the rows that print, never stored on the way', async () => {
    const response = await call(VOTE);

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const body = await response.json();
    expect(body).toEqual({
      floor: 11,
      ballots: 80,
      cells: [cell('gender', 'man', 'for', 12), cell('gender', 'man', 'against', 11)],
    });
    expect(JSON.stringify(body)).not.toMatch(/woman|elsewhere/);
  });

  it('reads the vote after its counters, so a takedown before the vote read takes it', async () => {
    vi.mocked(getBreakdownVote).mockResolvedValue(null);

    const response = await call(VOTE);

    expect(response.status).toBe(404);
    expect(JSON.stringify(await response.json())).not.toMatch(/gender|cells/);
    const [readingAt] = vi.mocked(getVoteBreakdownReading).mock.invocationCallOrder;
    const [voteAt] = vi.mocked(getBreakdownVote).mock.invocationCallOrder;
    expect(readingAt).toBeLessThan(voteAt);
  });

  it('answers a vote the database does not know as not found', async () => {
    vi.mocked(getVoteBreakdownReading).mockResolvedValue(null);

    expect((await call(VOTE)).status).toBe(404);
  });

  it('fails closed on a count below the floor, and prints nothing of it', async () => {
    vi.mocked(getVoteBreakdownReading).mockResolvedValue({
      ...READING,
      cells: [cell('gender', 'man', 'for', 4), cell('gender', 'man', 'against', 30)],
    });

    const response = await call(VOTE);

    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toMatch(/gender|30/);
  });

  it('tells a failed read from no breakdown', async () => {
    vi.mocked(getVoteBreakdownReading).mockRejectedValue(new Error('connection reset'));

    const response = await call(VOTE);

    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toMatch(/connection reset/);
  });

  it('refuses an id that is not a vote id before reading anything', async () => {
    expect((await call('not-a-vote')).status).toBe(400);
    expect(getVoteBreakdownReading).not.toHaveBeenCalled();
    expect(getBreakdownVote).not.toHaveBeenCalled();
  });
});
