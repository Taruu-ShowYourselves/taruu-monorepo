/**
 * Device-local municipality preference - geo-first entry without an account.
 * Stored in localStorage (+ mirror cookie for future SSR use); never sent
 * anywhere by itself. Components listen for LOCALITY_EVENT to react live;
 * a municipal switch asks for the town through `requestLocality`.
 */

import { MUNICIPALITIES, MUNICIPALITY_GEO, type MunicipalityGeo } from '@sync/shared';
import { LOCALITY_DISMISS_KEY } from './locality-keys';

export { LOCALITY_DISMISS_KEY };

const STORAGE_KEY = 'taruu.municipality';
const COOKIE_KEY = 'taruu_muni';

export const LOCALITY_EVENT = 'taruu:municipality';

/**
 * Asking the device where it is: coarse, bounded, and a recent fix is good
 * enough - a town, not a street, is the question.
 */
export const LOCATE_OPTIONS: PositionOptions = {
  enableHighAccuracy: false,
  timeout: 8000,
  maximumAge: 600000,
};

/**
 * A town a reader can stand in: one of the municipalities - never the national
 * scope, and never a name only a link wrote.
 */
export const isTown = (name: string | null): name is string =>
  name !== null && (MUNICIPALITIES as readonly string[]).includes(name);

/** How many towns the locality desk offers at a tap. */
export const QUICK_PICKS = 6;

/**
 * The towns offered at a tap: the largest first (the geo table's own order),
 * the reader's current town sitting the list out - it would be a dead choice.
 */
export const quickPicksFor = (home: string | null): MunicipalityGeo[] =>
  MUNICIPALITY_GEO.filter(({ name }) => name !== home).slice(0, QUICK_PICKS);

export function getStoredMunicipality(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredMunicipality(name: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, name);
  } catch {
    /* storage unavailable - cookie still set below */
  }
  document.cookie = `${COOKIE_KEY}=${encodeURIComponent(name)};path=/;max-age=31536000;samesite=lax`;
  window.dispatchEvent(new CustomEvent(LOCALITY_EVENT, { detail: name }));
}

/**
 * Read every authority instead of one.
 *
 * Not the same as never having chosen: the desks fall back to national heat
 * either way, but this is a decision the reader made and can undo, so it is
 * broadcast like any other change of locality.
 */
export function clearStoredMunicipality(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage unavailable - cookie still cleared below */
  }
  document.cookie = `${COOKIE_KEY}=;path=/;max-age=0;samesite=lax`;
  window.dispatchEvent(new CustomEvent(LOCALITY_EVENT, { detail: null }));
}

/** "Not now" - stay quiet for this browser session. */
export function dismissLocalityPrompt(): void {
  try {
    window.sessionStorage.setItem(LOCALITY_DISMISS_KEY, '1');
  } catch {
    /* ignore */
  }
}

export function isLocalityPromptDismissed(): boolean {
  try {
    return window.sessionStorage.getItem(LOCALITY_DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * A surface asking for the visitor's town: sent as they move into a
 * municipal scope. The site's locality dialog (GeoGate) answers it by
 * opening; a listener that knows the town some other way (a signed-in
 * profile's municipality) cancels it instead.
 */
export const LOCALITY_REQUEST_EVENT = 'taruu:locality-request';

/** Whether this device has answered the question for the session: a town stored, or "not now". */
export const isLocalityAnswered = (): boolean =>
  getStoredMunicipality() !== null || isLocalityPromptDismissed();

/**
 * Ask for the visitor's town on their way into a municipal scope. The
 * switch never waits for the answer: the question is an offer, and the
 * caller moves on either way.
 *
 * True when no question is needed: the town is stored, the session said
 * "not now", or a listener already knew it. False when the request went
 * out (or, on the server, when there is no one to ask).
 */
export function requestLocality(): boolean {
  if (typeof window === 'undefined') return false;
  if (isLocalityAnswered()) return true;
  return !window.dispatchEvent(new CustomEvent(LOCALITY_REQUEST_EVENT, { cancelable: true }));
}
