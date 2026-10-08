import { describe, expect, it } from 'vitest';
import { composeLedger, isLedger, type LedgerReads } from './ledger';
import { LEDGER, CIVIC_VOTES } from './params';

const reads = (over: Partial<LedgerReads> = {}): LedgerReads => ({
  at: '2026-10-08T02:00:00Z',
  counts: {
    heardWeek: 3,
    heardAll: 2477,
    votesOpen: 0,
    votesClosed: 2452,
    knessetItems: 58,
    sourcesWatched: 900,
  },
  heardThisWeek: ['רעננה', 'רעננה', 'עכו'],
  heardOnMap: ['רעננה', 'רעננה', 'עכו', 'חולון'],
  closedOnMap: ['חולון', 'חולון', 'כנסת ישראל'],
  openNow: [],
  dispatch: [],
  nationalScope: 'כנסת ישראל',
  ...over,
});

describe('the live ledger', () => {
  it('counts each town in each state from the same reading', () => {
    const ledger = composeLedger(reads());
    expect(ledger.towns).toEqual([
      { town: 'רעננה', heard: 2, closed: 0, open: 0 },
      { town: 'חולון', heard: 1, closed: 2, open: 0 },
      { town: 'עכו', heard: 1, closed: 0, open: 0 },
    ]);
  });

  it('keeps the national scope off the map and out of the towns count', () => {
    const ledger = composeLedger(reads({ heardThisWeek: ['כנסת ישראל', 'עכו'] }));
    expect(ledger.towns.map((t) => t.town)).not.toContain('כנסת ישראל');
    expect(ledger.readout.townsWeek).toBe(1);
  });

  it('puts a town with an open vote first', () => {
    const ledger = composeLedger(reads({ openNow: ['עכו'] }));
    expect(ledger.towns[0]).toEqual({ town: 'עכו', heard: 1, closed: 0, open: 1 });
  });

  it('carries every read count and the reading time through unchanged, zeros included', () => {
    const ledger = composeLedger(reads());
    expect(ledger.readout).toEqual({ ...reads().counts, townsWeek: 2 });
    expect(ledger.readout.votesOpen).toBe(0);
    expect(ledger.at).toBe('2026-10-08T02:00:00Z');
  });

  it("reads the map over the closed record's window", () => {
    expect(LEDGER.mapDays).toBe(CIVIC_VOTES.record.windowDays);
  });
});

describe('a polled reading', () => {
  it('is a ledger when every count and list is there', () => {
    expect(isLedger(composeLedger(reads()))).toBe(true);
    expect(isLedger(JSON.parse(JSON.stringify(composeLedger(reads()))))).toBe(true);
  });

  it('is a failed read when anything is missing or malformed', () => {
    const good = composeLedger(reads());
    expect(isLedger(null)).toBe(false);
    expect(isLedger({ ...good, at: 'yesterday' })).toBe(false);
    expect(isLedger({ ...good, readout: { ...good.readout, votesClosed: -1 } })).toBe(false);
    expect(isLedger({ ...good, towns: [{ town: 'עכו', heard: 1 }] })).toBe(false);
    expect(isLedger({ ...good, dispatch: [{ id: 'x' }] })).toBe(false);
  });
});

