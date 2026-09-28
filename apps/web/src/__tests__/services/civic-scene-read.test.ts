/**
 * The civic scene's read contract.
 *
 * What breaks if this fails: the canvas silently shows the first 1,000 open
 * topics as if they were all of them, or turns an outage into an empty field
 * that tells residents nothing is open.
 */

import { describe, expect, it, vi, beforeEach, type Mock } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  cache: <T>(fn: T) => fn,
}));
vi.mock('@/lib/supabase/db', () => ({
  getCivicSceneRowsPage: vi.fn(),
  getActiveVoteWithRelations: vi.fn(),
  getCardArtByVoteIds: vi.fn(async () => new Map()),
}));

import {
  getActiveVoteWithRelations,
  getCardArtByVoteIds,
  getCivicSceneRowsPage,
} from '@/lib/supabase/db';
import { civicSceneEntry, civicSceneVotes } from '@/server/read/civic-scene';

function rows(from: number, count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: `v${from + i}`,
    title: `t${from + i}`,
    municipality_id: 'בת ים',
    category: 'safety' as const,
    participant_count: 0,
    end_date: '2026-10-10T00:00:00.000Z',
    vote_sources: null,
  }));
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('civicSceneVotes', () => {
  it('pages until a short page, so every open topic is read', async () => {
    (getCivicSceneRowsPage as Mock).mockImplementation(async (from: number) =>
      from === 0 ? rows(0, 1000) : from === 1000 ? rows(1000, 1000) : rows(2000, 250)
    );

    const result = await civicSceneVotes();

    expect(result.isOk()).toBe(true);
    expect(result._unsafeUnwrap()).toHaveLength(2250);
    expect((getCivicSceneRowsPage as Mock).mock.calls).toEqual([
      [0, 999, undefined],
      [1000, 1999, undefined],
      [2000, 2999, undefined],
    ]);
  });

  it('scopes every page to the requested municipality', async () => {
    (getCivicSceneRowsPage as Mock).mockResolvedValue(rows(0, 3));

    await civicSceneVotes('בת ים');

    expect(getCivicSceneRowsPage).toHaveBeenCalledWith(0, 999, 'בת ים');
  });

  it('reports a failed read as an error, never as an empty ledger', async () => {
    (getCivicSceneRowsPage as Mock)
      .mockResolvedValueOnce(rows(0, 1000))
      .mockRejectedValueOnce(new Error('connection reset'));

    const result = await civicSceneVotes();

    expect(result.isErr()).toBe(true);
    expect(result._unsafeUnwrapErr()).toMatchObject({ kind: 'DB' });
  });
});

describe('civicSceneEntry', () => {
  const vote = {
    id: 'v1',
    title: 'בטיחות מדרכות',
    description: 'פירוט',
    municipality_id: 'רעננה',
    participant_count: 3,
    end_date: '2026-10-10T00:00:00.000Z',
    options: [
      { id: 'o3', text: 'נמנע', votes: 9, created_at: '2026-09-01T00:00:00.000Z' },
      { id: 'o2', text: 'נגד', votes: 3, created_at: '2026-09-01T00:00:00.000Z' },
      { id: 'o1', text: 'בעד', votes: 1, created_at: '2026-09-01T00:00:00.000Z' },
    ],
    source: null,
  };

  it('builds the desk entry the dialog opens, with the plate when there is one', async () => {
    (getActiveVoteWithRelations as Mock).mockResolvedValue(vote);
    (getCardArtByVoteIds as Mock).mockResolvedValue(new Map([['v1', 'https://art/v1.png']]));
    const result = await civicSceneEntry('v1');
    const entry = result._unsafeUnwrap();
    expect(entry.municipality).toBe('רעננה');
    expect(entry.topic).toMatchObject({ id: 'v1', artUrl: 'https://art/v1.png' });
  });

  it('orders the options as they were authored, never by which leads', async () => {
    (getActiveVoteWithRelations as Mock).mockResolvedValue(vote);
    (getCardArtByVoteIds as Mock).mockResolvedValue(new Map());
    const entry = (await civicSceneEntry('v1'))._unsafeUnwrap();
    expect(entry.topic.options.map((o) => [o.id, o.pct])).toEqual([
      ['o1', 8],
      ['o2', 23],
      ['o3', 69],
    ]);
  });

  it('is NOT_FOUND for a topic that is not open and public', async () => {
    (getActiveVoteWithRelations as Mock).mockResolvedValue(null);
    const result = await civicSceneEntry('gone');
    expect(result._unsafeUnwrapErr().kind).toBe('NOT_FOUND');
  });

  it('is a DB error when the read fails, never a missing topic', async () => {
    (getActiveVoteWithRelations as Mock).mockRejectedValue(new Error('down'));
    const result = await civicSceneEntry('v1');
    expect(result._unsafeUnwrapErr().kind).toBe('DB');
  });
});
