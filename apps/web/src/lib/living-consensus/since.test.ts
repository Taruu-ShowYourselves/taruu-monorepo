import { describe, expect, it } from 'vitest';
import type { CivicBallot } from './ballot';
import type { ClosedBallot } from './closed';
import { CIVIC_VOTES } from './params';
import { composeSince, parseMark, windowOf } from './since';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const CUTOFF = Date.UTC(2026, 8, 28, 9);
const iso = (at: number) => new Date(at).toISOString();

const open = (id: string, openedAt: number | null, closesIn = 3 * DAY): CivicBallot => ({
  vote: {
    id,
    title: `נושא ${id}`,
    municipality: 'רעננה',
    category: null,
    heat: 10,
    participants: 0,
    endDate: iso(CUTOFF + closesIn),
  },
  openedAt: openedAt === null ? null : iso(openedAt),
  summary: null,
  options: [
    { id: `${id}-a`, label: 'בעד' },
    { id: `${id}-b`, label: 'נגד' },
  ],
  source: null,
});

const closed = (id: string, openedAt: number | null, closedAt: number): ClosedBallot => ({
  id,
  title: `נושא ${id}`,
  scope: 'רעננה',
  category: null,
  openedAt: openedAt === null ? null : iso(openedAt),
  closedAt: iso(closedAt),
  participants: 0,
  results: [],
});

describe('parseMark', () => {
  it('takes a stored time the resident could have been shown', () => {
    expect(parseMark(String(CUTOFF - DAY), CUTOFF)).toBe(CUTOFF - DAY);
    expect(parseMark(String(CUTOFF), CUTOFF)).toBe(CUTOFF);
  });

  it('rejects nothing, garbage and the future', () => {
    for (const raw of [null, '', ' ', 'soon', 'NaN', 'Infinity', '-5', '0', String(CUTOFF + 1)]) {
      expect(parseMark(raw, CUTOFF)).toBeNull();
    }
  });
});

describe('windowOf', () => {
  it('reads from the mark on a return visit', () => {
    expect(windowOf(CUTOFF - 3 * DAY, CUTOFF)).toEqual({ kind: 'visit', since: CUTOFF - 3 * DAY });
  });

  it('clamps a mark older than the closures read to that window, and says so', () => {
    const days = CIVIC_VOTES.record.windowDays;
    expect(windowOf(CUTOFF - (days + 30) * DAY, CUTOFF)).toEqual({
      kind: 'clamped',
      since: CUTOFF - days * DAY,
      days,
    });
  });

  it('reads the last week on a first visit', () => {
    const days = CIVIC_VOTES.since.firstVisitDays;
    expect(windowOf(null, CUTOFF)).toEqual({ kind: 'first', since: CUTOFF - days * DAY, days });
  });
});

describe('composeSince', () => {
  const window = windowOf(CUTOFF - 2 * DAY, CUTOFF);

  it('counts what opened - still open or already closed - and what closed', () => {
    const digest = composeSince(
      [open('new', CUTOFF - DAY), open('old', CUTOFF - 5 * DAY)],
      [
        closed('flash', CUTOFF - 1.5 * DAY, CUTOFF - HOUR),
        closed('long', CUTOFF - 20 * DAY, CUTOFF - 2 * HOUR),
        closed('before', CUTOFF - 20 * DAY, CUTOFF - 3 * DAY),
      ],
      window,
      CUTOFF
    );
    expect(digest.opened).toBe(2);
    expect(digest.closed).toBe(2);
    expect(digest.unanswered).toBe(2);
    expect(digest.fresh.map((b) => b.vote.id)).toEqual(['new']);
    expect(digest.closures.map((b) => b.id)).toEqual(['flash', 'long']);
    expect(digest.stillOpen).toBe(2);
  });

  it('orders new topics by opening, newest first, ties by id, and previews a few', () => {
    const at = CUTOFF - HOUR;
    const ballots = [
      open('b', at),
      open('a', at),
      open('c', CUTOFF - 30 * HOUR),
      open('d', CUTOFF - 10 * HOUR),
      open('e', CUTOFF - 40 * HOUR),
    ];
    const digest = composeSince(ballots, [], window, CUTOFF);
    expect(digest.fresh.map((b) => b.vote.id)).toEqual(
      ['a', 'b', 'd', 'c', 'e'].slice(0, CIVIC_VOTES.since.preview)
    );
    expect(digest.opened).toBe(5);
  });

  it('keeps the boundary: a topic opened at the mark is news, never skipped', () => {
    const digest = composeSince([open('edge', window.since)], [], window, CUTOFF);
    expect(digest.opened).toBe(1);
  });

  it('never counts a topic whose opening the ledger did not record', () => {
    const digest = composeSince(
      [open('unknown', null)],
      [closed('unknown-closed', null, CUTOFF - HOUR)],
      window,
      CUTOFF
    );
    expect(digest.opened).toBe(0);
    expect(digest.closed).toBe(1);
    expect(digest.fresh).toEqual([]);
  });

  it('counts a topic that closed while on screen, but no longer offers it', () => {
    const later = CUTOFF + 2 * HOUR;
    const digest = composeSince([open('expiring', CUTOFF - HOUR, HOUR)], [], window, later);
    expect(digest.opened).toBe(1);
    expect(digest.fresh).toEqual([]);
    expect(digest.stillOpen).toBe(0);
  });

  it('does not depend on tallies: closures keep their order whatever the split', () => {
    const a = closed('a', CUTOFF - DAY, CUTOFF - HOUR);
    const b = closed('b', CUTOFF - DAY, CUTOFF - 2 * HOUR);
    const tallied = (ballot: ClosedBallot, votes: number[]): ClosedBallot => ({
      ...ballot,
      results: votes.map((count, index) => ({ id: `${ballot.id}-${index}`, label: `o${index}`, votes: count })),
    });
    const plain = composeSince([], [a, b], window, CUTOFF);
    const flipped = composeSince([], [tallied(a, [0, 9]), tallied(b, [9, 0])], window, CUTOFF);
    expect(flipped.closures.map((c) => c.id)).toEqual(plain.closures.map((c) => c.id));
    expect(flipped.unanswered).toBe(0);
    expect(plain.unanswered).toBe(2);
  });
});
