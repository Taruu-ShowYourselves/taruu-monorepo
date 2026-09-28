/**
 * The national launch: 04.08.26, midnight Israel time (IDT, UTC+3). A fixed
 * moment, so server and client - and every surface - reach the same verdict,
 * and a server render never flashes the wrong composition.
 */
export const LAUNCH_AT = Date.parse('2026-08-04T00:00:00+03:00');

/** Voting is open nationally at `now`. */
export const hasLaunched = (now: number): boolean => now >= LAUNCH_AT;
