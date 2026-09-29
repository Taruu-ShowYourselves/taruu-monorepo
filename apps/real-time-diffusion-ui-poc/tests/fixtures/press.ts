/**
 * The press palette's paper, ink and red as the browser tests read them,
 * copied rather than imported: Playwright loads the shared package as
 * CommonJS and cannot read its source; `press.test.ts` holds the copy to
 * the table.
 */
export const PRESS_INKS = { paper: '#FDFDFC', ink: '#191816', red: '#E0301E' } as const;
