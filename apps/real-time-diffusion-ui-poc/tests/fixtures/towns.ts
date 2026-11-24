/**
 * A town the browser tests stand in, as the shared geo table has it. Copied
 * rather than imported: Playwright loads the shared package as CommonJS and
 * cannot read its source; `towns.test.ts` holds the copy to the table.
 */
export const TOWN = { name: 'רעננה', lat: 32.183333333, lng: 34.866666666 } as const;
