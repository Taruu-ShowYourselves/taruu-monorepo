import { describe, expect, it } from 'vitest';
import type { MembersTab, PersonRow } from './people-model';
import {
  ALL,
  anyScored,
  beyondNarrow,
  DIAL_TRACK,
  dialArcOf,
  dotStateOf,
  FIRST,
  matches,
  membersOf,
  normalise,
  seatStateOf,
  visibleOf,
} from './people-view';

const row = (
  name: string,
  line = '',
  score: number | null = null,
  faction: string | null = 'א'
): PersonRow => ({
  key: name,
  name,
  line,
  score,
  href: `/x/${name}`,
  faction,
});

const rows = (count: number): PersonRow[] =>
  Array.from({ length: count }, (_, k) => row(`שם ${k}`));

describe('the search', () => {
  it('finds a faction typed with or without its quote marks', () => {
    const shas = row('אריה דרעי', 'ש״ס');
    expect(matches(shas, 'ש"ס')).toBe(true);
    expect(matches(shas, 'שס')).toBe(true);
    expect(matches(shas, '  דרעי ')).toBe(true);
    expect(matches(shas, 'הליכוד')).toBe(false);
  });

  it('folds case and runs of space', () => {
    expect(normalise('  Yesh   ATID ')).toBe('yesh atid');
  });
});

describe('the cut', () => {
  it('searches first, then cuts at the wide count, and knows when there is more', () => {
    const visible = visibleOf(rows(30), '', false);
    expect(visible.found).toHaveLength(30);
    expect(visible.shown).toHaveLength(FIRST.wide);
    expect([visible.moreNarrow, visible.moreWide]).toEqual([true, true]);
  });

  it('keeps "show all" on a narrow board between the two counts', () => {
    const visible = visibleOf(rows(FIRST.narrow + 2), '', false);
    expect(visible.shown).toHaveLength(FIRST.narrow + 2);
    expect([visible.moreNarrow, visible.moreWide]).toEqual([true, false]);
  });

  it('prints everything once shown in full', () => {
    const visible = visibleOf(rows(30), '', true);
    expect(visible.shown).toHaveLength(30);
    expect([visible.moreNarrow, visible.moreWide]).toEqual([false, false]);
  });

  it('hides past the narrow count only while cut', () => {
    expect(beyondNarrow(FIRST.narrow - 1, false)).toBe(false);
    expect(beyondNarrow(FIRST.narrow, false)).toBe(true);
    expect(beyondNarrow(FIRST.narrow, true)).toBe(false);
  });
});

describe('scored or not', () => {
  it('counts zero as a score and decides over the whole read', () => {
    expect(anyScored([row('א'), row('ב', '', 0)])).toBe(true);
    expect(anyScored([row('א'), row('ב')])).toBe(false);
  });
});

const tab: MembersTab = {
  term: 25,
  seats: 4,
  factions: [
    { key: 'א', name: 'א', seats: 2 },
    { key: 'ב', name: 'ב', seats: 1 },
  ],
  owners: [0, 0, 1, null],
  seated: [row('1', '', 1, 'א'), row('2', '', 2, 'א'), row('3', '', 3, 'ב')],
  unseated: [row('4', '', -1, null)],
  attendanceOnly: 4,
  sources: [],
  asOf: null,
};

describe('the faction filter', () => {
  it('leaves the faction’s members, everyone seated, or those without a seat', () => {
    expect(membersOf(tab, ALL).map((r) => r.name)).toEqual(['1', '2', '3']);
    expect(membersOf(tab, { kind: 'faction', key: 'ב' }).map((r) => r.name)).toEqual(['3']);
    expect(membersOf(tab, { kind: 'unseated' }).map((r) => r.name)).toEqual(['4']);
  });

  it('reaches the persons without a seat when searching everyone', () => {
    expect(membersOf(tab, ALL, ' ').map((r) => r.name)).toEqual(['1', '2', '3']);
    expect(membersOf(tab, ALL, '4').map((r) => r.name)).toEqual(['1', '2', '3', '4']);
    expect(membersOf(tab, { kind: 'faction', key: 'ב' }, '4').map((r) => r.name)).toEqual(['3']);
  });

  it('lights the chosen faction’s seats and keeps a vacant seat vacant', () => {
    const states = (filter: Parameters<typeof seatStateOf>[1]) =>
      tab.owners.map((owner) => seatStateOf(owner, filter, tab));
    expect(states(ALL)).toEqual(['lit', 'lit', 'lit', 'vacant']);
    expect(states({ kind: 'faction', key: 'ב' })).toEqual(['dim', 'dim', 'lit', 'vacant']);
    expect(states({ kind: 'unseated' })).toEqual(['dim', 'dim', 'dim', 'vacant']);
  });
});

describe('the faction dots', () => {
  it('stay ink under everyone, and only the chosen one keeps its ink under a choice', () => {
    const likud = { kind: 'faction', key: 'א' } as const;
    const other = { kind: 'faction', key: 'ב' } as const;
    expect([ALL, likud, other].map((entry) => dotStateOf(entry, ALL))).toEqual([
      'lit',
      'lit',
      'lit',
    ]);
    expect([ALL, likud, other].map((entry) => dotStateOf(entry, likud))).toEqual([
      'dim',
      'lit',
      'dim',
    ]);
    expect(dotStateOf({ kind: 'unseated' }, likud)).toBe('apart');
  });
});

describe('the dial', () => {
  it('draws the scale from -100 on the left to +100 on the right', () => {
    expect(DIAL_TRACK).toBe('M4.00 26.00A20 20 0 0 1 44.00 26.00');
  });

  it('runs its arc from 0 at the top toward the score’s side', () => {
    expect(dialArcOf(100)).toBe('M24.00 6.00A20 20 0 0 1 44.00 26.00');
    expect(dialArcOf(-100)).toBe('M24.00 6.00A20 20 0 0 0 4.00 26.00');
  });

  it('draws no arc for zero or an unmeasured score, and clamps the scale', () => {
    expect(dialArcOf(0)).toBeNull();
    expect(dialArcOf(null)).toBeNull();
    expect(dialArcOf(250)).toBe(dialArcOf(100));
  });
});
