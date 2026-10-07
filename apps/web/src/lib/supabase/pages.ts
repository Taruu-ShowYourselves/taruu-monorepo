/** PostgREST's row cap on this project; a shorter page is the last one. */
export const PAGE_ROWS = 1000;

/**
 * Every row a paged read returns, page by page, so no reader stops at the
 * row cap without knowing it. `pageOf` reads the inclusive range [from, to]
 * and throws on failure; so does this.
 */
export async function readAllPages<T>(
  pageOf: (from: number, to: number) => Promise<readonly T[]>,
  size: number = PAGE_ROWS
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += size) {
    const page = await pageOf(from, from + size - 1);
    rows.push(...page);
    if (page.length < size) return rows;
  }
}
