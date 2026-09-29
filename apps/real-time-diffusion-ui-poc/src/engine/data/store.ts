/**
 * The data engine's store (docs/RTD_ENGINES.md §3): a pure reducer folds each
 * data intent - a town chosen, a read arrived, the clock's tick, the page
 * shown or hidden - into the page's data, and names the effects the runtime
 * performs: a read to send, a read to cancel, a recompose. A read that fails
 * is a state (the desk's `unavailable`), a read in flight is never sent
 * twice, a refresh goes out only while the page is shown and the device is
 * online, and a read that brings nothing new recomposes nothing.
 */

import type { FieldReadings } from '../../pages/intro';
import {
  DESK_LOADING,
  type DeskName,
  type Desks,
  type DeskState,
  type Locality,
} from '../../pages/desks';
import { nextTick, type Read, type ReadSource } from './sources';

/** When a source last arrived, and how long it stays fresh. */
export interface Fetched {
  readonly at: number;
  readonly windowMs: number | null;
}

export interface DataState {
  readonly desks: Desks;
  readonly field: FieldReadings;
  /** The national scope: whose desk and field the national reads ask for. */
  readonly national: string;
  readonly fetched: Readonly<Partial<Record<ReadSource, Fetched>>>;
  /** Sources with a read in flight. */
  readonly reading: ReadonlySet<ReadSource>;
  /** The page is shown and the device online: refreshes go out only then. */
  readonly awake: boolean;
}

export type DataIntent =
  /** The page starts: its town, if the URL or the device named one. */
  | { readonly kind: 'boot'; readonly town: string | null; readonly now: number }
  /** The reader's standing choice: the town's desk read afresh, its previous reads cancelled. */
  | { readonly kind: 'town'; readonly town: string; readonly now: number }
  | {
      readonly kind: 'arrived';
      readonly source: Exclude<ReadSource, 'field'>;
      /** The scope the read asked for: a town's read arriving after another town was chosen is dropped. */
      readonly scope: string;
      readonly read: Read<DeskState>;
      readonly now: number;
    }
  | { readonly kind: 'field'; readonly read: Read<FieldReadings>; readonly now: number }
  /** The wall clock: time left reprints, and what went stale is read again. */
  | { readonly kind: 'clock'; readonly now: number }
  | { readonly kind: 'awake'; readonly awake: boolean; readonly now: number }
  | { readonly kind: 'show'; readonly desk: DeskName; readonly vote: string }
  | { readonly kind: 'map'; readonly town: string }
  | { readonly kind: 'locality'; readonly locality: Locality };

export type DataEffect =
  | { readonly kind: 'read'; readonly source: ReadSource; readonly scope: string }
  | { readonly kind: 'cancel'; readonly source: ReadSource }
  | { readonly kind: 'recompose' };

export interface DataStep {
  readonly state: DataState;
  readonly effects: readonly DataEffect[];
}

export const initialData = (desks: Desks, field: FieldReadings, national: string): DataState => ({
  desks,
  field,
  national,
  fetched: {},
  reading: new Set(),
  awake: true,
});

/** The scope a source reads: the town's desk its town, the national desk and the field the nation. */
const scopeOf = (state: DataState, source: ReadSource): string | null =>
  source === 'local' ? state.desks.locality.town : state.national;

/** The sources gone stale by `now`: arrived, windowed, past the window, not in flight, with a scope. */
export function due(state: DataState, now: number): ReadSource[] {
  return (Object.keys(state.fetched) as ReadSource[]).filter((source) => {
    const fetched = state.fetched[source];
    return (
      fetched !== undefined &&
      fetched.windowMs !== null &&
      now >= fetched.at + fetched.windowMs &&
      !state.reading.has(source) &&
      scopeOf(state, source) !== null
    );
  });
}

/** When the runtime should wake the store next: the clock's tick, or the soonest read going stale. */
export function nextWake(state: DataState, now: number): number {
  const stale = Object.values(state.fetched).flatMap(({ at, windowMs }) =>
    windowMs === null ? [] : [at + windowMs]
  );
  return Math.max(now, Math.min(nextTick(now), ...stale));
}

const reading = (state: DataState, sources: readonly ReadSource[]): DataState => ({
  ...state,
  reading: new Set([...state.reading, ...sources]),
});

const done = (state: DataState, source: ReadSource): DataState => {
  const next = new Set(state.reading);
  next.delete(source);
  return { ...state, reading: next };
};

/** Reads for sources, where each has a scope. */
const readsOf = (state: DataState, sources: readonly ReadSource[]): DataStep => {
  const scoped = sources.flatMap((source) => {
    const scope = scopeOf(state, source);
    return scope === null ? [] : [{ source, scope }];
  });
  return {
    state: reading(
      state,
      scoped.map(({ source }) => source)
    ),
    effects: scoped.map(({ source, scope }) => ({ kind: 'read', source, scope })),
  };
};

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

const RECOMPOSE: DataEffect = { kind: 'recompose' };

/** One data intent folded in. */
export function reduce(state: DataState, intent: DataIntent): DataStep {
  switch (intent.kind) {
    case 'boot': {
      const booted: DataState = {
        ...state,
        desks: {
          ...state.desks,
          locality: { ...state.desks.locality, town: intent.town },
          now: intent.now,
        },
      };
      const step = readsOf(booted, ['local', 'national', 'field']);
      return { state: step.state, effects: [...step.effects, RECOMPOSE] };
    }
    case 'town': {
      const chosen: DataState = {
        ...state,
        desks: {
          ...state.desks,
          locality: {
            town: intent.town,
            detected: null,
            failed: null,
            locating: false,
            asking: false,
          },
          local: DESK_LOADING,
          showing: { ...state.desks.showing, local: null },
        },
      };
      const cleared = done(chosen, 'local');
      const step = readsOf(cleared, ['local']);
      return {
        state: step.state,
        effects: [{ kind: 'cancel', source: 'local' }, ...step.effects, RECOMPOSE],
      };
    }
    case 'arrived': {
      if (scopeOf(state, intent.source) !== intent.scope) return { state, effects: [] };
      const arrived = done(
        {
          ...state,
          fetched: {
            ...state.fetched,
            [intent.source]: { at: intent.now, windowMs: intent.read.windowMs },
          },
        },
        intent.source
      );
      // A refresh that failed keeps what the desk printed: a failure replaces only a desk still loading.
      const current = state.desks[intent.source];
      const value =
        intent.read.value.kind === 'unavailable' && current.kind === 'ready'
          ? current
          : intent.read.value;
      if (same(value, current)) return { state: arrived, effects: [] };
      return {
        state: {
          ...arrived,
          desks: { ...arrived.desks, [intent.source]: value, now: intent.now },
        },
        effects: [RECOMPOSE],
      };
    }
    case 'field': {
      const arrived = done(
        {
          ...state,
          fetched: { ...state.fetched, field: { at: intent.now, windowMs: intent.read.windowMs } },
        },
        'field'
      );
      if (same(intent.read.value, state.field)) return { state: arrived, effects: [] };
      return { state: { ...arrived, field: intent.read.value }, effects: [RECOMPOSE] };
    }
    case 'clock': {
      const ticked: DataState = { ...state, desks: { ...state.desks, now: intent.now } };
      const step = state.awake
        ? readsOf(ticked, due(ticked, intent.now))
        : { state: ticked, effects: [] };
      return { state: step.state, effects: [...step.effects, RECOMPOSE] };
    }
    case 'awake': {
      const next: DataState = { ...state, awake: intent.awake };
      if (!intent.awake || state.awake) return { state: next, effects: [] };
      // Shown again or back online: the clock catches up and what went stale is read.
      return reduce(next, { kind: 'clock', now: intent.now });
    }
    case 'show':
      return {
        state: {
          ...state,
          desks: {
            ...state.desks,
            showing: { ...state.desks.showing, [intent.desk]: intent.vote },
          },
        },
        effects: [RECOMPOSE],
      };
    case 'map':
      return {
        state: { ...state, desks: { ...state.desks, map: { chosen: intent.town } } },
        effects: [RECOMPOSE],
      };
    case 'locality':
      return {
        state: { ...state, desks: { ...state.desks, locality: intent.locality } },
        effects: [RECOMPOSE],
      };
  }
}
