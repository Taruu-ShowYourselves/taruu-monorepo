import { describe, expect, it } from 'vitest';
import { chunkIds } from '@/lib/supabase/in-filter';
import {
  bump,
  levelAt,
  nextRefetchAt,
  reconnectDelayMs,
  snapshot,
  toLiveEvent,
  voteFilter,
} from './live';
import { LIVE } from './params';

describe('toLiveEvent', () => {
  const row = { id: 'o1', vote_id: 'v1', text: 'בעד', votes: 17 };

  it('turns a tally change into activity on its vote, and nothing more', () => {
    const event = toLiveEvent({ eventType: 'UPDATE', new: row });
    expect(event).toEqual({ type: 'activity', voteId: 'v1' });
    // The boundary: no count, option or text survives into the field.
    expect(Object.keys(event ?? {}).sort()).toEqual(['type', 'voteId']);
    expect(JSON.stringify(event)).not.toMatch(/17|o1|בעד/);
  });

  it('reads the same whichever option was chosen, and however many chose it', () => {
    const forYes = toLiveEvent({
      eventType: 'UPDATE',
      new: { ...row, id: 'yes', votes: 900 },
    });
    const forNo = toLiveEvent({
      eventType: 'UPDATE',
      new: { ...row, id: 'no', votes: 1 },
    });
    expect(forYes).toEqual(forNo);
  });

  it('reads a new option set as a possible change of membership', () => {
    expect(toLiveEvent({ eventType: 'INSERT', new: row })).toEqual({
      type: 'topology',
      voteId: 'v1',
    });
  });

  it('ignores deletes and malformed payloads', () => {
    expect(toLiveEvent({ eventType: 'DELETE', new: {} })).toBeNull();
    expect(toLiveEvent({ eventType: 'UPDATE', new: null })).toBeNull();
    expect(toLiveEvent({ eventType: 'UPDATE', new: { vote_id: 42 } })).toBeNull();
  });
});

describe('activity levels', () => {
  it('jumps to full on an event and halves over the half-life', () => {
    const map = bump(new Map(), 'safety', 1000);
    expect(levelAt(map.get('safety'), 1000)).toBe(1);
    expect(levelAt(map.get('safety'), 1000 + LIVE.activityHalfLifeMs)).toBeCloseTo(0.5, 6);
  });

  it('drops a faded key from the snapshot', () => {
    const map = bump(new Map(), 'safety', 0);
    expect(snapshot(map, 0).get('safety')).toBe(1);
    expect(snapshot(map, LIVE.activityHalfLifeMs * 10).has('safety')).toBe(false);
  });

  it('does not accumulate: a burst reads the same as one event', () => {
    let map = bump(new Map(), 'traffic', 0);
    for (let i = 1; i < 50; i += 1) map = bump(map, 'traffic', 0);
    expect(levelAt(map.get('traffic'), 0)).toBe(1);
  });
});

describe('nextRefetchAt', () => {
  it('waits out the debounce after a signal', () => {
    expect(nextRefetchAt(100_000, 0)).toBe(100_000 + LIVE.refetchDebounceMs);
  });

  it('never re-reads inside the edge-cache window of the last read', () => {
    expect(nextRefetchAt(1_000, 0)).toBe(LIVE.refetchMinIntervalMs);
  });
});

describe('chunkIds', () => {
  const uuid = (i: number) => `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`;
  const limits = {
    maxValues: LIVE.filterMaxValues,
    maxChars: LIVE.filterMaxChars,
    prefix: voteFilter([]),
  };

  it('keeps every filter under the measured character budget, and every id', () => {
    const ids = Array.from({ length: 1300 }, (_, i) => uuid(1299 - i));
    const chunks = chunkIds(ids, limits);
    for (const chunk of chunks) {
      expect(voteFilter(chunk).length).toBeLessThanOrEqual(LIVE.filterMaxChars);
      expect(chunk.length).toBeLessThanOrEqual(LIVE.filterMaxValues);
    }
    expect(chunks.flat()).toEqual([...ids].sort());
  });

  it('stays under the value cap for short ids', () => {
    const ids = Array.from({ length: 250 }, (_, i) => `v${i}`);
    expect(chunkIds(ids, limits).map((c) => c.length)).toEqual([100, 100, 50]);
  });

  it('makes no filter for no ids', () => {
    expect(chunkIds([], limits)).toEqual([]);
  });
});

describe('reconnectDelayMs', () => {
  it('doubles from the base and stops at the cap', () => {
    expect(reconnectDelayMs(0)).toBe(LIVE.reconnectBaseMs);
    expect(reconnectDelayMs(1)).toBe(LIVE.reconnectBaseMs * 2);
    expect(reconnectDelayMs(20)).toBe(LIVE.reconnectMaxMs);
  });
});
