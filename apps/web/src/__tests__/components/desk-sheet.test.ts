/**
 * What the home's consensus sheet says of each edition (docs/HOME_SHEETS.md
 * §3.1).
 *
 * What breaks if this fails: the councils' tab counts a Knesset vote, the
 * councils' closed count drops a town, an unread ledger
 * prints as "nothing open", a closed vote is said as open, or a vote nobody
 * answered prints a ballot count.
 */

import { describe, expect, it } from 'vitest';
import { KNESSET_SCOPE } from '@sync/shared';
import { DESK_TABS_COPY } from '@sync/civic/press/DeskTabs.copy';
import { RECORD_COPY } from '@sync/civic/press/Record.copy';
import {
  closedOfTowns,
  newestTowns,
  openByScope,
  recordRows,
  scopeHeadline,
} from '@/components/press/home/desk-sheet';
import type { RecordEntry } from '@/server/read/latest-closures';

const t = DESK_TABS_COPY.en;
const r = RECORD_COPY.en;

const entry = (over: Partial<RecordEntry>): RecordEntry => ({
  id: 'v1',
  title: 'Bus lane',
  town: 'Haifa',
  closedAt: null,
  participants: 0,
  state: 'unanswered',
  ...over,
});

describe('openByScope and closedOfTowns', () => {
  it('counts the Knesset as national and every other authority as local', () => {
    expect(
      openByScope([
        { municipality_id: 'Haifa' },
        { municipality_id: KNESSET_SCOPE },
        { municipality_id: 'Eilat' },
      ])
    ).toEqual({ local: 2, national: 1 });
  });

  it('sums the councils’ closed votes from the closed towns, nothing when none closed', () => {
    expect(
      closedOfTowns(
        new Map([
          ['Haifa', 12],
          ['Eilat', 3],
        ])
      )
    ).toBe(15);
    expect(closedOfTowns(new Map())).toBe(0);
  });
});

describe('scopeHeadline', () => {
  it('says what is open now, with the count stressed', () => {
    expect(scopeHeadline({ open: 3, latest: [], closed: 0 }, t, r, 'en')).toBe(
      '*3 votes* are open now.'
    );
  });

  it('with nothing open, says so and how the latest closed', () => {
    expect(scopeHeadline({ open: 0, latest: [entry({})], closed: 1 }, t, r, 'en')).toBe(
      `${t.noneOpen} ${t.latestState(r.states.unanswered)}`
    );
    expect(scopeHeadline({ open: 0, latest: [], closed: 0 }, t, r, 'en')).toBe(t.noneOpen);
  });

  it('claims nothing when the open ledger could not be read', () => {
    expect(scopeHeadline({ open: null, latest: [entry({})], closed: 1 }, t, r, 'en')).toBeNull();
  });
});

describe('recordRows', () => {
  it('states each vote as what it is, opens its record, and prints no ballots for an unanswered one', () => {
    const [unanswered, decided] = recordRows(
      [entry({}), entry({ id: 'v2', state: 'decided', participants: 12 })],
      r,
      'en'
    );
    expect(unanswered.side).toBe(r.states.unanswered);
    expect(unanswered.href).toBe('/en/votes/v1');
    expect(unanswered.detail).toBe('Haifa');
    expect(decided.detail).toContain('12');
  });
});

describe('newestTowns', () => {
  it('names each town once, the Knesset not being one', () => {
    expect(newestTowns(['Haifa', KNESSET_SCOPE, 'Haifa', 'Eilat', 'Acre', 'Lod'], 3)).toEqual([
      'Haifa',
      'Eilat',
      'Acre',
    ]);
  });
});
