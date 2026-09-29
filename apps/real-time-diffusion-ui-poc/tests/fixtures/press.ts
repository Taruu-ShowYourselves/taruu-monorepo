/**
 * The press palette's paper, ink and red, and the site's snap transition, as
 * the browser tests read them, copied rather than imported: Playwright loads the shared package as
 * CommonJS and cannot read its source; `press.test.ts` holds the copy to
 * the table.
 */
// eslint-disable-next-line no-restricted-syntax -- the copy of the table, held to it by press.test.ts
export const PRESS_INKS = { paper: '#FDFDFC', ink: '#191816', red: '#E0301E' } as const;
/** `--np-dur-snap`: the site's state transition, ms; held to the table by press.test.ts. */
export const PRESS_SNAP_MS = 120;
