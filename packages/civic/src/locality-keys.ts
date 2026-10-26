/**
 * The locality choice's browser keys, apart from locality.ts: a plain node
 * script (a capture, the design print) imports them without the municipality
 * tables that module reads, which node cannot load from source.
 */

/** The session's "not now" to the locality prompt. */
export const LOCALITY_DISMISS_KEY = 'taruu.muni.dismissed';
