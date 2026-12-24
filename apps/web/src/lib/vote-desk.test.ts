import { describe, expect, it } from 'vitest';
import { KNESSET_SCOPE, KNESSET_SEATS } from '@sync/shared';
import { DEMO_DESK, deskTickAt } from '@sync/civic/living-consensus/demo-desk';
import {
  deskSourceOf,
  demoDeskBallots,
  recordDeskBallot,
  runComplete,
  scopeOf,
} from './vote-desk';

describe('deskSourceOf (docs/HOME_VOTE_DESK.md §5)', () => {
  it('lets the query flag win', () => {
    expect(deskSourceOf('1', 'record', true)).toBe('demo');
    expect(deskSourceOf('0', 'demo', false)).toBe('record');
    expect(deskSourceOf(['1', '0'], undefined, true)).toBe('demo');
  });

  it("then reads the deployment's setting", () => {
    expect(deskSourceOf(undefined, 'demo', true)).toBe('demo');
    expect(deskSourceOf(undefined, 'record', false)).toBe('record');
  });

  it('defaults to the record in production and the demo elsewhere', () => {
    expect(deskSourceOf(undefined, undefined, true)).toBe('record');
    expect(deskSourceOf(undefined, 'nonsense', true)).toBe('record');
    expect(deskSourceOf(undefined, undefined, false)).toBe('demo');
  });
});

describe('the desk ballots', () => {
  it('splits Knesset from municipal by the place', () => {
    expect(scopeOf(KNESSET_SCOPE)).toBe('knesset');
    expect(scopeOf('חיפה')).toBe('municipal');
  });

  it('prints every invented ballot with its chamber and a close in the future', () => {
    const now = Date.UTC(2026, 11, 15, 10);
    const ballots = demoDeskBallots(deskTickAt(now));
    expect(ballots).toHaveLength(DEMO_DESK.length);
    for (const ballot of ballots) {
      expect(Date.parse(ballot.endDate)).toBeGreaterThan(now);
      if (ballot.scope === 'knesset') expect(ballot.chamber.seats).toBe(KNESSET_SEATS);
      else expect(ballot.chamber.kind).toBe('council');
    }
  });

  it('seats a record ballot of a town per hundred voters, having no council size', () => {
    const ballot = recordDeskBallot({
      id: 'v1',
      title: 't',
      place: 'חיפה',
      endDate: '2026-12-20T00:00:00.000Z',
      openedAt: '2026-12-01T00:00:00.000Z',
      reopenedAt: null,
      options: [],
    });
    expect(ballot.chamber).toEqual({ kind: 'hundred', seats: 100 });
    expect(ballot.brief).toBeNull();
  });
});

describe('runComplete (docs/UI_DELIGHT.md §5.4)', () => {
  const given = (answers: Record<string, boolean>) => (id: string) => answers[id] === true;

  it('ends a run when every ballot holds a given answer', () => {
    expect(runComplete(['a', 'b', 'c'], given({ a: true, b: true, c: true }))).toBe(true);
  });

  it('keeps a run open while any answer is missing or not yet given', () => {
    expect(runComplete(['a', 'b', 'c'], given({ a: true, c: true }))).toBe(false);
    expect(runComplete(['a', 'b'], given({ a: true, b: false }))).toBe(false);
  });

  it('gives a single ballot or none no end of its own', () => {
    expect(runComplete(['a'], given({ a: true }))).toBe(false);
    expect(runComplete([], given({}))).toBe(false);
  });
});
