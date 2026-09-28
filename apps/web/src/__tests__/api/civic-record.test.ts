import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { NextRequest } from 'next/server';
import { KNESSET_SCOPE } from '@sync/shared';

vi.mock('@/lib/supabase/db', () => ({ getClosedBallotRowsPage: vi.fn() }));

import { GET } from '@/app/api/civic-record/route';
import { getClosedBallotRowsPage } from '@/lib/supabase/db';

const request = (scope: string) =>
  new NextRequest(
    `http://localhost:3000/api/civic-record?${new URLSearchParams({ municipality: scope })}`
  );

describe('GET /api/civic-record', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (getClosedBallotRowsPage as Mock).mockResolvedValue([]);
  });

  it.each(['רעננה', KNESSET_SCOPE])('reads what %s decided', async (scope) => {
    const response = await GET(request(scope));
    expect(response.status).toBe(200);
    expect((await response.json()).municipality).toBe(scope);
  });

  it('refuses a scope that is neither a municipality nor the Knesset', async () => {
    const response = await GET(request('<script>'));
    expect(response.status).toBe(400);
    expect(getClosedBallotRowsPage).not.toHaveBeenCalled();
  });
});
