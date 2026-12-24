/**
 * The heard reads' contract.
 *
 * What breaks if this fails: the listening ledger counts a topic twice when one is heard while
 * it reads, the explore page's town counts disagree with the home's, or a reader that prints
 * only topics pays for a head count it never shows.
 */

import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  cache: <T>(fn: T) => fn,
}));
vi.mock('@/lib/supabase/db', () => ({
  countHeardTopics: vi.fn(),
  getDiscoveryTownNames: vi.fn(),
  getHeardLedgerPage: vi.fn(),
  getHeardTopicRowsPage: vi.fn(),
}));

import {
  countHeardTopics,
  getDiscoveryTownNames,
  getHeardLedgerPage,
  getHeardTopicRowsPage,
  type HeardCursor,
  type HeardLedgerRecord,
} from '@/lib/supabase/db';
import type { HeardTopicRow } from '@/lib/living-consensus/heard';
import { PAGE_ROWS } from '@/lib/supabase/pages';
import { heardLedger, heardTopics, heardTowns, latestHeard } from './heard-topics';

const NAMES = new Map([
  ['haifa', 'חיפה'],
  ['akko', 'עכו'],
]);

const record = (index: number, slug: string): HeardLedgerRecord => ({
  id: `t${String(index).padStart(5, '0')}`,
  municipality_slug: slug,
  created_at: `2026-12-01T08:00:00.${String(index).padStart(6, '0')}+00:00`,
  category: 'safety',
});

/** The topics table as the ledger walks it: newest first on (created_at, id), by keyset. */
const walkOf = (rows: HeardLedgerRecord[], between: (page: number) => void) => {
  let page = 0;
  return async (after: HeardCursor | null, size: number) => {
    between(page++);
    return [...rows]
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
      .filter(
        (row) =>
          after === null ||
          row.created_at < after.created_at ||
          (row.created_at === after.created_at && row.id < after.id)
      )
      .slice(0, size);
  };
};

const topicRow = (id: string, slug: string): HeardTopicRow => ({
  id,
  municipality_slug: slug,
  title_he: `נושא ${id}`,
  summary: null,
  category: 'safety',
  urgency: null,
  comments_count: 0,
  reactions: null,
  created_at: '2026-12-01T08:00:00+00:00',
});

beforeEach(() => {
  vi.resetAllMocks();
  (getDiscoveryTownNames as Mock).mockResolvedValue(NAMES);
});

describe('heardLedger', () => {
  it('counts every topic once though one is heard while it reads', async () => {
    // Two full pages and a short one; a topic heard after the first page, newest of all.
    const rows = Array.from({ length: 2 * PAGE_ROWS + 3 }, (_, index) =>
      record(index, index % 3 === 0 ? 'akko' : 'haifa')
    );
    const live = [...rows];
    (getHeardLedgerPage as Mock).mockImplementation(
      walkOf(live, (page) => {
        if (page === 1) live.push(record(99_999, 'haifa'));
      })
    );
    const ledger = (await heardLedger())._unsafeUnwrap();
    expect(ledger.total).toBe(rows.length);
    expect(getHeardLedgerPage).toHaveBeenCalledTimes(3);
    // Each page starts after the last topic of the page before it.
    const [, second] = (getHeardLedgerPage as Mock).mock.calls;
    expect(second?.[0]).toEqual({
      created_at: rows[rows.length - PAGE_ROWS]?.created_at,
      id: rows[rows.length - PAGE_ROWS]?.id,
    });
  });

  it('is a failure, never an empty ledger, when a page fails', async () => {
    (getHeardLedgerPage as Mock).mockRejectedValue(new Error('timeout'));
    const read = await heardLedger();
    expect(read._unsafeUnwrapErr()).toMatchObject({ kind: 'DB', op: 'heard.ledger' });
  });
});

describe('heardTowns', () => {
  it("is the ledger's towns, an unnamed town left out", async () => {
    (getHeardLedgerPage as Mock).mockImplementation(
      walkOf(
        [record(1, 'haifa'), record(2, 'haifa'), record(3, 'akko'), record(4, 'nowhere')],
        () => {}
      )
    );
    const towns = (await heardTowns())._unsafeUnwrap();
    expect([...towns]).toEqual([
      ['חיפה', 2],
      ['עכו', 1],
    ]);
  });
});

describe('latestHeard and heardTopics', () => {
  it('reads the newest topics with no head count', async () => {
    (getHeardTopicRowsPage as Mock).mockResolvedValue([
      topicRow('a', 'haifa'),
      topicRow('b', 'nowhere'),
    ]);
    const topics = (await latestHeard(2, null, 'safety'))._unsafeUnwrap();
    expect(topics.map((topic) => topic.id)).toEqual(['a']);
    expect(getHeardTopicRowsPage).toHaveBeenCalledWith(0, 1, {
      slug: undefined,
      category: 'safety',
    });
    expect(countHeardTopics).not.toHaveBeenCalled();
  });

  it("gives the page with the scope's head count", async () => {
    (getHeardTopicRowsPage as Mock).mockResolvedValue([topicRow('a', 'haifa')]);
    (countHeardTopics as Mock).mockResolvedValue(41);
    const page = (await heardTopics(1, 'חיפה'))._unsafeUnwrap();
    expect(page.total).toBe(41);
    expect(page.topics).toHaveLength(1);
    expect(countHeardTopics).toHaveBeenCalledWith({ slug: 'haifa' });
  });

  it('hears nothing in a town the fleet does not watch, reading no rows', async () => {
    expect((await heardTopics(3, 'מצפה רמון'))._unsafeUnwrap()).toEqual({ topics: [], total: 0 });
    expect(getHeardTopicRowsPage).not.toHaveBeenCalled();
    expect(countHeardTopics).not.toHaveBeenCalled();
  });

  it('fails the page when its count fails', async () => {
    (getHeardTopicRowsPage as Mock).mockResolvedValue([]);
    (countHeardTopics as Mock).mockRejectedValue(new Error('down'));
    expect((await heardTopics(3))._unsafeUnwrapErr()).toMatchObject({ op: 'heard.count' });
  });
});
