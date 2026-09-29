/**
 * The press palette's paper, ink, red and shade, and the site's snap transition, as
 * the browser tests read them, copied rather than imported: Playwright loads the shared package as
 * CommonJS and cannot read its source; `press.test.ts` holds the copy to
 * the table.
 */
/* eslint-disable no-restricted-syntax -- the copy of the table, held to it by press.test.ts */
export const PRESS_INKS = {
  paper: '#FDFDFC',
  ink: '#191816',
  red: '#E0301E',
  shade: '#14110E',
} as const;
/* eslint-enable no-restricted-syntax */
/** `--np-dur-snap`: the site's state transition, ms; held to the table by press.test.ts. */
export const PRESS_SNAP_MS = 120;
