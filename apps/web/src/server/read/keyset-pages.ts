import { PAGE_ROWS } from '@/lib/supabase/pages';

/**
 * Every row of a sorted walk, a page at a time on a keyset: each page starts after the last row
 * of the page before it (`cursorOf`), never at an offset, so a row written or removed while the
 * walk runs shifts no later page, and no row is read twice or skipped. The walk's sort must be a
 * total order (a unique key last), or rows tied on the cursor are lost. `pageAfter` reads the
 * `size` rows after a cursor (null: from the start) and throws on failure; so does this. A page
 * shorter than `size` is the last one.
 */
export async function readAllAfter<T, C>(
  pageAfter: (after: C | null, size: number) => Promise<readonly T[]>,
  cursorOf: (row: T) => C,
  size: number = PAGE_ROWS
): Promise<T[]> {
  const rows: T[] = [];
  for (let after: C | null = null; ; ) {
    const page = await pageAfter(after, size);
    rows.push(...page);
    const last = page.at(-1);
    if (page.length < size || last === undefined) return rows;
    after = cursorOf(last);
  }
}
