/**
 * The voter-profile repository (docs/LIVE_TALLY.md §4.2; L11), over a
 * stand-in for the client that records each query's calls.
 *
 * What breaks if this fails: a database's own words, which can quote the row
 * it refused, reach an error and so a log; a save the database refused for a
 * moved revision is taken as written; a save names another revision than the
 * one its page read; a withdrawal that returned no revision is taken as done;
 * or a floor that is not a count reaches the notice.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  eraseVoterProfile,
  findConsent,
  findRevision,
  readBreakdownFloor,
  saveVoterProfileAt,
} from './voter-profile.repo';

/** One query: its calls in order, answered with `result` when awaited. */
const db = vi.hoisted(() => {
  const state = {
    result: { data: null as unknown, error: null as unknown },
    calls: [] as string[],
  };
  const record = (name: string, args: readonly unknown[]) =>
    state.calls.push(`${name}(${args.map((arg) => JSON.stringify(arg)).join(',')})`);
  const query: Record<string, unknown> = {};
  for (const name of ['select', 'eq', 'abortSignal', 'maybeSingle', 'single']) {
    query[name] = (...args: unknown[]) => {
      record(name, args);
      return query;
    };
  }
  query.then = (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
    Promise.resolve(state.result).then(resolve, reject);
  return {
    state,
    from: (...args: unknown[]) => {
      record('from', args);
      return query;
    },
    rpc: (...args: unknown[]) => {
      record('rpc', args);
      return query;
    },
  };
});

vi.mock('@/lib/supabase/server', () => ({ supabaseAdmin: { from: db.from, rpc: db.rpc } }));

const USER = '11111111-1111-4111-8111-111111111111';
const WRITE = { answers: { camp: 'left' }, consent_version: 'v1' };
const AT = '2026-10-23T10:00:00.000001+00:00';

/** A refusal whose words quote the row, as Postgres's do. */
const quoting = (code: string) => ({
  code,
  message: 'new row for relation "voter_profiles" violates check constraint',
  details: 'Failing row contains (11111111, {"camp": "left"}, v1).',
});

beforeEach(() => {
  db.state.result = { data: null, error: null };
  db.state.calls.length = 0;
});

describe('voter-profile.repo', () => {
  it("reads one resident's consent: the choices and the version, by their id", async () => {
    db.state.result = { data: { answers: { camp: 'left' }, consent_version: 'v1' }, error: null };

    const consent = await findConsent(USER);

    expect(consent._unsafeUnwrap()).toEqual({ answers: { camp: 'left' }, consent_version: 'v1' });
    expect(db.state.calls).toEqual([
      'from("voter_profiles")',
      'select("answers, consent_version")',
      `eq("user_id","${USER}")`,
      'maybeSingle()',
    ]);
  });

  it('reads a resident with no write yet at revision 0, and one with writes at theirs', async () => {
    expect((await findRevision(USER))._unsafeUnwrap()).toBe(0);
    expect(db.state.calls).toEqual([
      'from("voter_profile_revisions")',
      'select("revision")',
      `eq("user_id","${USER}")`,
      'maybeSingle()',
    ]);

    db.state.result = { data: { revision: 4 }, error: null };
    expect((await findRevision(USER))._unsafeUnwrap()).toBe(4);
  });

  it('saves at the revision its page read, and answers the new one with the date', async () => {
    db.state.result = { data: { saved_revision: 3, saved_at: AT }, error: null };

    const saved = await saveVoterProfileAt(USER, 2, WRITE);

    expect(saved._unsafeUnwrap()).toEqual({ revision: 3, consentAt: AT });
    expect(db.state.calls).toEqual([
      `rpc("save_voter_profile",${JSON.stringify({
        p_user_id: USER,
        p_answers: { camp: 'left' },
        p_consent_version: 'v1',
        p_revision: 2,
      })})`,
      'maybeSingle()',
    ]);
  });

  it('reports a save the database refused for a moved revision as refused, not written', async () => {
    db.state.result = { data: null, error: null };

    expect((await saveVoterProfileAt(USER, 2, WRITE))._unsafeUnwrap()).toBeNull();
  });

  it('keeps only the code of a failure, never the row its words quote', async () => {
    db.state.result = { data: null, error: quoting('23514') };

    const failed = await saveVoterProfileAt(USER, 0, WRITE);

    expect(failed._unsafeUnwrapErr()).toEqual({
      kind: 'DB',
      op: 'save_voter_profile',
      cause: '23514',
    });
  });

  it('withdraws by the resident alone, and answers the new revision', async () => {
    db.state.result = { data: 5, error: null };

    expect((await eraseVoterProfile(USER))._unsafeUnwrap()).toBe(5);
    expect(db.state.calls).toEqual([
      `rpc("withdraw_voter_profile",${JSON.stringify({ p_user_id: USER })})`,
    ]);
  });

  it.each([null, 0, -1, 2.5, '5'])(
    'takes a withdrawal that answered %j, which is no revision, as failed',
    async (revision) => {
      db.state.result = { data: revision, error: null };

      expect((await eraseVoterProfile(USER)).isErr()).toBe(true);
    }
  );

  it.each([null, 0, -3, 2.5, '11'])('refuses a floor of %j, which is no count', async (floor) => {
    db.state.result = { data: floor, error: null };

    expect((await readBreakdownFloor()).isErr()).toBe(true);
  });

  it('reads the floor the database holds', async () => {
    db.state.result = { data: 11, error: null };

    expect((await readBreakdownFloor())._unsafeUnwrap()).toBe(11);
  });
});
