import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { NextRequest } from 'next/server';
import { KNESSET_SCOPE } from '@sync/shared';

vi.mock('@/lib/supabase/db', () => ({
  getCivicBallotRowsPage: vi.fn(),
  getKnessetRankingsByVoteIds: vi.fn(async () => new Map()),
}));

import { GET } from '@/app/api/civic-ballots/route';
import { getCivicBallotRowsPage } from '@/lib/supabase/db';

const request = (scope: string) =>
  new NextRequest(
    `http://localhost:3000/api/civic-ballots?${new URLSearchParams({ municipality: scope })}`
  );

describe('GET /api/civic-ballots', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (getCivicBallotRowsPage as Mock).mockResolvedValue([]);
  });

  it.each(['רעננה', KNESSET_SCOPE])('reads the open ballots of %s', async (scope) => {
    const response = await GET(request(scope));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ municipality: scope, ballots: [] });
    expect((getCivicBallotRowsPage as Mock).mock.calls[0][2]).toBe(scope);
  });

  it('refuses a scope that is neither a municipality nor the Knesset', async () => {
    const response = await GET(request('<script>'));
    expect(response.status).toBe(400);
    expect(getCivicBallotRowsPage).not.toHaveBeenCalled();
  });
});
