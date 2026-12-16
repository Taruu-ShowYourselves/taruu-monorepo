import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LOCALITY_DISMISS_KEY,
  LOCALITY_REQUEST_EVENT,
  dismissLocalityPrompt,
  requestLocality,
} from './locality';

/** The browser the module reads: a window that carries events and both storages. */
function browser() {
  const local = new Map<string, string>();
  const session = new Map<string, string>();
  const storage = (store: Map<string, string>) => ({
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  });
  const events = new EventTarget();
  vi.stubGlobal(
    'window',
    Object.assign(events, { localStorage: storage(local), sessionStorage: storage(session) })
  );
  const requests: Event[] = [];
  events.addEventListener(LOCALITY_REQUEST_EVENT, (event) => requests.push(event));
  return { local, session, events, requests };
}

let device: ReturnType<typeof browser>;

beforeEach(() => {
  device = browser();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('requestLocality', () => {
  it('asks nothing when the device already holds a town', () => {
    device.local.set('taruu.municipality', 'חיפה');
    expect(requestLocality()).toBe(true);
    expect(device.requests).toHaveLength(0);
  });

  it('sends the request when the town is unknown, and says the question is out', () => {
    expect(requestLocality()).toBe(false);
    expect(device.requests.map((event) => event.cancelable)).toEqual([true]);
  });

  it('stays quiet for the rest of the session after "not now"', () => {
    dismissLocalityPrompt();
    expect(device.session.get(LOCALITY_DISMISS_KEY)).toBe('1');
    expect(requestLocality()).toBe(true);
    expect(device.requests).toHaveLength(0);
  });

  it('counts the town as known when a listener knew it and cancelled the request', () => {
    device.events.addEventListener(LOCALITY_REQUEST_EVENT, (event) => {
      event.preventDefault();
    });
    expect(requestLocality()).toBe(true);
    expect(device.requests).toHaveLength(1);
  });

  it('asks again on the next switch while the question stays unanswered', () => {
    requestLocality();
    requestLocality();
    expect(device.requests).toHaveLength(2);
  });
});

describe('requestLocality on the server', () => {
  it('sends nothing and knows nothing', () => {
    vi.unstubAllGlobals();
    expect(requestLocality()).toBe(false);
  });
});
