/**
 * /api/user/voter-profile (docs/LIVE_TALLY.md §4.2; L11): a resident's
 * breakdown questions, as the route answers them.
 *
 * What breaks if this fails: a consent is taken under a notice that is not
 * approved, or under words the page no longer prints; something other than
 * a choice the notice covers is stored; a save names another revision than
 * its page read, or a refused one is taken as written; the page's revision
 * is read after its row, so a write between the two is undone; a withdrawal
 * is refused, or used up by saves; an answer comes back in a write's
 * response, or any answer is kept by a cache; or a stranger reads or writes
 * the row. That a moved revision refuses the save is the database's
 * (supabase/tests/voter_profile_writes.sql).
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { errAsync, okAsync, ResultAsync } from 'neverthrow';
import { DIMENSIONS, FROM_DOCUMENT } from '@sync/civic/living-consensus/breakdown';
import type { BreakdownNotice } from '@sync/civic/living-consensus/consent';
import { DELETE, GET, PUT } from '@/app/api/user/voter-profile/route';
import { getSessionFromRequest } from '@/services/auth/session';
import { voterProfileSaveLimiter, voterProfileWithdrawLimiter } from '@/lib/rate-limit';
import { dbError } from '@/server/http/errors';
import { hasVerifiedDateOfBirth } from '@/server/infra/supabase/identity.repo';
import {
  eraseVoterProfile,
  findRevision,
  findVoterProfile,
  readBreakdownFloor,
  saveVoterProfileAt,
} from '@/server/infra/supabase/voter-profile.repo';

const { registry } = vi.hoisted(() => ({ registry: [] as BreakdownNotice[] }));

vi.mock('@sync/civic/living-consensus/consent', async (actual) => ({
  ...(await actual<typeof import('@sync/civic/living-consensus/consent')>()),
  BREAKDOWN_NOTICES: registry,
}));
vi.mock('@/services/auth/session', () => ({ getSessionFromRequest: vi.fn() }));
vi.mock('@/lib/rate-limit', async (actual) => ({
  ...(await actual<typeof import('@/lib/rate-limit')>()),
  voterProfileSaveLimiter: { check: vi.fn() },
  voterProfileWithdrawLimiter: { check: vi.fn() },
}));
vi.mock('@/server/infra/supabase/identity.repo', () => ({ hasVerifiedDateOfBirth: vi.fn() }));
vi.mock('@/server/infra/supabase/voter-profile.repo', () => ({
  findVoterProfile: vi.fn(),
  findRevision: vi.fn(),
  saveVoterProfileAt: vi.fn(),
  eraseVoterProfile: vi.fn(),
  readBreakdownFloor: vi.fn(),
}));

const ALL = DIMENSIONS.map((dimension) => dimension.id);
const USER = '11111111-1111-4111-8111-111111111111';
const URL_ = 'http://localhost/api/user/voter-profile';
const CONSENT_AT = '2026-10-23T09:00:00.000001+00:00';
const SAVED_AT = '2026-10-23T10:00:00.000001+00:00';

const APPROVED: BreakdownNotice = {
  version: 'v1',
  status: 'approved',
  covers: ALL,
  approval: { on: '2026-10-23', textSha256: 'a'.repeat(64) },
};
const DRAFT: BreakdownNotice = { version: 'v2', status: 'draft', covers: ALL };

const OPEN = { limited: false, remaining: 9, resetIn: 60_000 };
const SPENT = { limited: true, remaining: 0, resetIn: 60_000 };

const request = (method: string, body?: unknown) =>
  new NextRequest(URL_, {
    method,
    ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
  });

const save = (body: Record<string, unknown>) =>
  PUT(request('PUT', { consentVersion: 'v1', revision: 0, ...body }));

const noWrite = () => expect(saveVoterProfileAt).not.toHaveBeenCalled();

beforeEach(() => {
  vi.clearAllMocks();
  registry.splice(0, registry.length, APPROVED, DRAFT);
  vi.mocked(getSessionFromRequest).mockResolvedValue({ userId: USER } as never);
  vi.mocked(voterProfileSaveLimiter.check).mockResolvedValue(OPEN);
  vi.mocked(voterProfileWithdrawLimiter.check).mockResolvedValue(OPEN);
  vi.mocked(findRevision).mockReturnValue(okAsync(0));
  vi.mocked(findVoterProfile).mockReturnValue(okAsync(null));
  vi.mocked(readBreakdownFloor).mockReturnValue(okAsync(11));
  vi.mocked(hasVerifiedDateOfBirth).mockReturnValue(okAsync(true));
  vi.mocked(saveVoterProfileAt).mockReturnValue(okAsync({ revision: 1, consentAt: SAVED_AT }));
  vi.mocked(eraseVoterProfile).mockReturnValue(okAsync(3));
});

describe('a stranger', () => {
  it.each([
    ['GET', () => GET(request('GET'))],
    ['PUT', () => save({ answers: {} })],
    ['DELETE', () => DELETE(request('DELETE'))],
  ])('is refused %s, and nothing is read, written or kept', async (_, call) => {
    vi.mocked(getSessionFromRequest).mockResolvedValue(null);

    const response = await call();

    expect(response.status).toBe(401);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(findRevision).not.toHaveBeenCalled();
    expect(findVoterProfile).not.toHaveBeenCalled();
    expect(eraseVoterProfile).not.toHaveBeenCalled();
    noWrite();
  });
});

describe('GET', () => {
  it('prints the notice consent is given under, the floor, the revision and the document as a yes or no', async () => {
    const response = await GET(request('GET'));

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      notice: { version: 'v1', status: 'approved', covers: ALL },
      floor: 11,
      revision: 0,
      profile: null,
      document: true,
    });
  });

  it("shows every answer the resident's row keeps, and what their consent counts now", async () => {
    vi.mocked(findRevision).mockReturnValue(okAsync(4));
    vi.mocked(findVoterProfile).mockReturnValue(
      okAsync({
        answers: { gender: 'woman', camp: 'centre-left', age: FROM_DOCUMENT, religiosity: 7 },
        consent_version: 'v0',
        consent_at: CONSENT_AT,
      })
    );

    const { revision, profile } = await (await GET(request('GET'))).json();

    // A retired value still shows, since the row keeps it; what is no answer does not; a
    // version no longer approved counts nothing.
    expect(revision).toBe(4);
    expect(profile).toEqual({
      answers: { gender: 'woman', camp: 'centre-left', age: FROM_DOCUMENT },
      consentVersion: 'v0',
      consentAt: CONSENT_AT,
      counted: [],
    });
  });

  it('reads the revision before the row, so a write between the two refuses the save', async () => {
    let release: (revision: number) => void = () => undefined;
    vi.mocked(findRevision).mockReturnValue(
      ResultAsync.fromSafePromise(
        new Promise<number>((resolve) => {
          release = resolve;
        })
      )
    );

    const pending = GET(request('GET'));
    await vi.waitFor(() => expect(findRevision).toHaveBeenCalled());
    await new Promise((settled) => setTimeout(settled, 0));
    expect(findVoterProfile).not.toHaveBeenCalled();

    release(2);
    expect((await (await pending).json()).revision).toBe(2);
    expect(findVoterProfile).toHaveBeenCalledOnce();
  });

  it('prints the newest draft while no notice is approved', async () => {
    registry.splice(0, registry.length, DRAFT);

    const { notice } = await (await GET(request('GET'))).json();

    expect(notice).toEqual({ version: 'v2', status: 'draft', covers: ALL });
  });
});

describe('PUT', () => {
  it('saves at the revision its page read, only the choices it checked, and answers no answer', async () => {
    const response = await save({
      answers: { gender: 'man', religiosity: 'traditional', age: FROM_DOCUMENT },
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const body = await response.json();
    expect(body).toEqual({ revision: 1, consentAt: SAVED_AT });
    expect(JSON.stringify(body)).not.toMatch(/man|traditional|document/);
    expect(saveVoterProfileAt).toHaveBeenCalledWith(USER, 0, {
      answers: { gender: 'man', religiosity: 'traditional', age: FROM_DOCUMENT },
      consent_version: 'v1',
    });
  });

  it('names the revision the page read, whatever it is', async () => {
    await save({ answers: { camp: 'left' }, revision: 4 });

    expect(saveVoterProfileAt).toHaveBeenCalledWith(USER, 4, {
      answers: { camp: 'left' },
      consent_version: 'v1',
    });
  });

  it('changes nothing at a revision that moved on, and asks for a fresh read', async () => {
    vi.mocked(saveVoterProfileAt).mockReturnValue(okAsync(null));

    const response = await save({ answers: { camp: 'left' }, revision: 4 });

    expect(response.status).toBe(409);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('takes no consent while no notice is approved', async () => {
    registry.splice(0, registry.length, DRAFT);

    const response = await save({ consentVersion: 'v2', answers: { camp: 'left' } });

    expect(response.status).toBe(403);
    noWrite();
  });

  it('takes no consent under words the page no longer prints', async () => {
    const response = await save({ consentVersion: 'v0', answers: { camp: 'left' } });

    expect(response.status).toBe(409);
    noWrite();
  });

  it('refuses a choice the notice does not cover', async () => {
    registry.splice(0, registry.length, { ...APPROVED, covers: ['gender'] });

    const response = await save({ answers: { gender: 'woman', camp: 'left' } });

    expect(response.status).toBe(400);
    noWrite();
  });

  it.each([
    ['the value the document reads', { age: '35_44' }],
    ['a key of no dimension', { camp: 'left', favourite: 'tea' }],
    ['a value its dimension does not hold', { camp: 'centre-left' }],
    ['no choices at all', undefined],
  ])('refuses %s, and says none of it back', async (_, answers) => {
    const response = await save({ answers });

    expect(response.status).toBe(400);
    expect(JSON.stringify(await response.json())).not.toMatch(/35_44|tea|centre-left/);
    noWrite();
  });

  it.each([
    ['a key the envelope does not hold', { answers: {}, consentVersion: 'v1', revision: 0, x: 1 }],
    ['no revision', { answers: {}, consentVersion: 'v1' }],
    ['a revision of null', { answers: {}, consentVersion: 'v1', revision: null }],
    ['a negative revision', { answers: {}, consentVersion: 'v1', revision: -1 }],
    ['a fractional revision', { answers: {}, consentVersion: 'v1', revision: 1.5 }],
    ['a revision as a string', { answers: {}, consentVersion: 'v1', revision: '2' }],
    [
      'a revision past the safe integers',
      { answers: {}, consentVersion: 'v1', revision: Number.MAX_SAFE_INTEGER + 1 },
    ],
    ['a body that is not JSON', 'not json'],
  ])('refuses %s', async (_, body) => {
    const response = await PUT(request('PUT', body));

    expect(response.status).toBe(400);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    noWrite();
  });

  it('is limited per resident, and writes nothing past the limit', async () => {
    vi.mocked(voterProfileSaveLimiter.check).mockResolvedValue(SPENT);

    const response = await save({ answers: { camp: 'left' } });

    expect(response.status).toBe(429);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    noWrite();
  });

  it('fails as a failure, with no row in what it says', async () => {
    vi.mocked(saveVoterProfileAt).mockReturnValue(errAsync(dbError('save_voter_profile', '23514')));

    const response = await save({ answers: { camp: 'left' } });

    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toMatch(/left|23514/);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });
});

describe('DELETE', () => {
  it('erases the row whatever any notice says, and answers the new revision', async () => {
    registry.splice(0, registry.length, { ...APPROVED, status: 'withdrawn' }, DRAFT);

    const response = await DELETE(request('DELETE'));

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ withdrawn: true, revision: 3 });
    expect(eraseVoterProfile).toHaveBeenCalledWith(USER);
  });

  it('counts on its own limit, so saves never use up the way to withdraw', async () => {
    vi.mocked(voterProfileSaveLimiter.check).mockResolvedValue(SPENT);

    const response = await DELETE(request('DELETE'));

    expect(response.status).toBe(200);
    expect(voterProfileSaveLimiter.check).not.toHaveBeenCalled();
    expect(voterProfileWithdrawLimiter.check).toHaveBeenCalledWith(USER);
  });

  it('fails as a failure, and is kept by no cache', async () => {
    vi.mocked(eraseVoterProfile).mockReturnValue(
      errAsync(dbError('withdraw_voter_profile', '57014'))
    );

    const response = await DELETE(request('DELETE'));

    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toMatch(/57014/);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });
});
