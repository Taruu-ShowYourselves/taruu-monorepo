/**
 * Where a reader lands once a sign-in is over: the one owner of the parked return target.
 *
 * OAuth drops arbitrary query parameters, so a flow that starts a sign-in parks its return
 * target client-side under one key, and the code that ends the sign-in takes it - the OAuth
 * callback in `AuthProvider`, or onboarding for a new member. Every target passes
 * `safeRedirect`: only a same-origin path survives, anything else is the caller's fallback.
 */
import { safeRedirect } from '@/lib/safeRedirect';

/** The session-storage key the parked target lives under. */
export const POST_AUTH_RETURN_KEY = 'taruu.post_auth_redirect';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const storeOf = (): Store | null => {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null; // storage refused (privacy mode, a sandboxed frame)
  }
};

/** Parks the target for the end of the sign-in; a store that refuses leaves the fallback. */
export const parkReturn = (target: string, store: Store | null = storeOf()): void => {
  try {
    store?.setItem(POST_AUTH_RETURN_KEY, target);
  } catch {
    /* Storage unavailable: the reader lands on the fallback. */
  }
};

/** The parked target as a safe path, or `fallback`, without consuming it. */
export const peekReturn = (fallback: string, store: Store | null = storeOf()): string => {
  try {
    return safeRedirect(store?.getItem(POST_AUTH_RETURN_KEY), fallback);
  } catch {
    return fallback;
  }
};

/** The parked target as a safe path, or `fallback`, consumed so it never outlives its sign-in. */
export const takeReturn = (fallback: string, store: Store | null = storeOf()): string => {
  const target = peekReturn(fallback, store);
  try {
    store?.removeItem(POST_AUTH_RETURN_KEY);
  } catch {
    /* Storage unavailable: nothing was parked. */
  }
  return target;
};
