import { describe, expect, it } from 'vitest';
import { NO_DESKS, type DeskState } from '../../pages/desks';
import { NO_FIELD } from '../../pages/intro';
import {
  CLOCK_TICK_MS,
  due,
  initialData,
  nextTick,
  nextWake,
  reduce,
  soonest,
  windowOf,
  type DataIntent,
  type DataState,
} from './index';

const NATION = 'knesset';
const T0 = 1_800_000_000_000;
const WINDOW = 30_000;
const ready = (title: string): DeskState => ({
  kind: 'ready',
  ballots: [{ vote: { id: title } } as never],
  record: null,
});

const fold = (intents: readonly DataIntent[], from = initialData(NO_DESKS, NO_FIELD, NATION)) =>
  intents.reduce<{ state: DataState; effects: string[] }>(
    (acc, intent) => {
      const step = reduce(acc.state, intent);
      return {
        state: step.state,
        effects: [
          ...acc.effects,
          ...step.effects.map((e) =>
            e.kind === 'read'
              ? `read:${e.source}@${e.scope}`
              : e.kind === 'cancel'
                ? `cancel:${e.source}`
                : e.kind
          ),
        ],
      };
    },
    { state: from, effects: [] }
  );

describe('the sources', () => {
  it("reads a response's shared-cache window, s-maxage over max-age", () => {
    expect(windowOf('public, s-maxage=30, stale-while-revalidate=30')).toBe(30_000);
    expect(windowOf('max-age=60, s-maxage=5')).toBe(5_000);
    expect(windowOf('public, max-age=120')).toBe(120_000);
    expect(windowOf('no-store')).toBeNull();
    expect(windowOf(null)).toBeNull();
    expect(soonest([30_000, null, 5_000])).toBe(5_000);
    expect(soonest([null, null])).toBeNull();
  });

  it('ticks on the next boundary of the finest unit the section prints time in', () => {
    expect(CLOCK_TICK_MS).toBe(60_000);
    expect(nextTick(T0)).toBe(T0 + 60_000);
    expect(nextTick(T0 + 59_999)).toBe(T0 + 60_000);
    expect(nextTick(T0 + 60_000)).toBe(T0 + 120_000);
  });
});

describe('the store', () => {
  it('boots by reading the town, the nation and the field, once each', () => {
    const booted = fold([{ kind: 'boot', town: 'חיפה', now: T0 }]);
    expect(booted.effects).toEqual([
      'read:local@חיפה',
      'read:national@knesset',
      'read:field@knesset',
      'recompose',
    ]);
    expect([...booted.state.reading]).toEqual(['local', 'national', 'field']);
    // No town yet: its desk waits; the others are read.
    const townless = fold([{ kind: 'boot', town: null, now: T0 }]);
    expect(townless.effects).toEqual(['read:national@knesset', 'read:field@knesset', 'recompose']);
  });

  it('drops a town read that arrives after another town was chosen, and cancels on the choice', () => {
    const chosen = fold([
      { kind: 'boot', town: 'חיפה', now: T0 },
      { kind: 'town', town: 'עכו', now: T0 + 10 },
    ]);
    expect(chosen.effects.slice(-3)).toEqual(['cancel:local', 'read:local@עכו', 'recompose']);
    expect(chosen.state.desks.local).toEqual({ kind: 'loading' });
    const late = reduce(chosen.state, {
      kind: 'arrived',
      source: 'local',
      scope: 'חיפה',
      read: { value: ready('haifa'), windowMs: WINDOW },
      now: T0 + 20,
    });
    expect(late.effects).toEqual([]);
    expect(late.state).toBe(chosen.state);
  });

  it('recomposes on a read that changes the desk, and not on one that brings the same', () => {
    const booted = fold([{ kind: 'boot', town: 'חיפה', now: T0 }]).state;
    const arrived = reduce(booted, {
      kind: 'arrived',
      source: 'local',
      scope: 'חיפה',
      read: { value: ready('a'), windowMs: WINDOW },
      now: T0 + 100,
    });
    expect(arrived.effects).toEqual([{ kind: 'recompose' }]);
    expect(arrived.state.reading.has('local')).toBe(false);
    expect(arrived.state.fetched.local).toEqual({ at: T0 + 100, windowMs: WINDOW });
    const again = reduce(arrived.state, {
      kind: 'arrived',
      source: 'local',
      scope: 'חיפה',
      read: { value: ready('a'), windowMs: WINDOW },
      now: T0 + 40_000,
    });
    expect(again.effects).toEqual([]);
    expect(again.state.fetched.local?.at).toBe(T0 + 40_000);
    // A refresh that fails keeps what the desk printed.
    const failed = reduce(arrived.state, {
      kind: 'arrived',
      source: 'local',
      scope: 'חיפה',
      read: { value: { kind: 'unavailable' }, windowMs: null },
      now: T0 + 40_000,
    });
    expect(failed.state.desks.local).toEqual(ready('a'));
    expect(failed.effects).toEqual([]);
  });

  it('ticks the clock, reprinting time left, and reads again what went stale while shown', () => {
    const booted = fold([{ kind: 'boot', town: 'חיפה', now: T0 }]).state;
    const fresh = reduce(booted, {
      kind: 'arrived',
      source: 'local',
      scope: 'חיפה',
      read: { value: ready('a'), windowMs: WINDOW },
      now: T0,
    }).state;
    expect(due(fresh, T0 + WINDOW - 1)).toEqual([]);
    expect(due(fresh, T0 + WINDOW)).toEqual(['local']);
    expect(nextWake(fresh, T0 + 1)).toBe(T0 + WINDOW);
    const ticked = reduce(fresh, { kind: 'clock', now: T0 + CLOCK_TICK_MS });
    expect(ticked.state.desks.now).toBe(T0 + CLOCK_TICK_MS);
    expect(ticked.effects).toEqual([
      { kind: 'read', source: 'local', scope: 'חיפה' },
      { kind: 'recompose' },
    ]);
    // In flight: not asked twice.
    expect(due(ticked.state, T0 + 2 * CLOCK_TICK_MS)).toEqual([]);
  });

  it('holds its reads while hidden or offline, and catches up on waking', () => {
    const booted = fold([{ kind: 'boot', town: 'חיפה', now: T0 }]).state;
    const fresh = reduce(booted, {
      kind: 'arrived',
      source: 'local',
      scope: 'חיפה',
      read: { value: ready('a'), windowMs: WINDOW },
      now: T0,
    }).state;
    const hidden = reduce(fresh, { kind: 'awake', awake: false, now: T0 + 1 }).state;
    const tickedHidden = reduce(hidden, { kind: 'clock', now: T0 + CLOCK_TICK_MS });
    expect(tickedHidden.effects).toEqual([{ kind: 'recompose' }]);
    const woke = reduce(tickedHidden.state, {
      kind: 'awake',
      awake: true,
      now: T0 + 2 * CLOCK_TICK_MS,
    });
    expect(woke.state.desks.now).toBe(T0 + 2 * CLOCK_TICK_MS);
    expect(woke.effects).toEqual([
      { kind: 'read', source: 'local', scope: 'חיפה' },
      { kind: 'recompose' },
    ]);
    // Already awake: nothing.
    expect(reduce(woke.state, { kind: 'awake', awake: true, now: T0 }).effects).toEqual([]);
  });

  it("folds the reader's own choices: the question shown, the map's town, the locality", () => {
    const shown = fold([
      { kind: 'show', desk: 'local', vote: 'v2' },
      { kind: 'map', town: 'עכו' },
      {
        kind: 'locality',
        locality: { town: null, detected: 'עכו', failed: null, locating: false, asking: false },
      },
    ]);
    expect(shown.state.desks.showing.local).toBe('v2');
    expect(shown.state.desks.map.chosen).toBe('עכו');
    expect(shown.state.desks.locality.detected).toBe('עכו');
    expect(shown.effects).toEqual(['recompose', 'recompose', 'recompose']);
  });
});
