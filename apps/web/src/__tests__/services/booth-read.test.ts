/**
 * The opening's votes (`server/read/booth.ts`, docs/LIVE_TALLY.md §5,
 * docs/HOME_SPOTLIGHT.md §3.3).
 *
 * What breaks if this fails: the booth chooses among the votes it prints
 * instead of every open vote, the split of the answers moves a vote up or
 * down the opening, the booth reads the details of votes it does not print,
 * a vote closed since it was chosen prints as a failure, or a read that
 * failed prints as an empty booth.
 */

import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  cache: <T>(fn: T) => fn,
}));
vi.mock('next/cache', () => ({
  unstable_cache: vi.fn((load: unknown) => load),
  revalidateTag: vi.fn(),
}));
vi.mock('@/lib/supabase/db', () => ({
  getOpenDetailsByIds: vi.fn(),
  getOpenIndexPage: vi.fn(),
}));

import {
  getOpenDetailsByIds,
  getOpenIndexPage,
  type OpenDetailDbRow,
  type OpenIndexDbRow,
} from '@/lib/supabase/db';
import { logger } from '@/lib/logger';
import { boothVotes, spotlightVotes } from '@/server/read/booth';

vi.spyOn(logger, 'info').mockImplementation(() => undefined);

const END = '2026-12-20T00:00:00.000Z';

/** An open vote whose source drew `comments`, with `ballots` cast for its first option. */
const open = (id: string, comments: number, ballots = 0): OpenIndexDbRow => ({
  id,
  title: `topic ${id}`,
  municipality_id: 'רעננה',
  category: null,
  participant_count: ballots,
  end_date: END,
  created_at: '2026-10-01T00:00:00.000Z',
  vote_options: [{ votes: ballots }, { votes: 0 }],
  vote_sources: { comments_count: comments, reactions: {} },
  knesset_rankings: null,
});

const detailed = (id: string): OpenDetailDbRow => ({
  id,
  title: `topic ${id}`,
  description: 'התיאור',
  municipality_id: 'רעננה',
  category: null,
  participant_count: 0,
  end_date: END,
  created_at: '2026-10-01T00:00:00.000Z',
  reopened_at: null,
  vote_options: [{ id: `${id}-a`, text: 'בעד', votes: 0, created_at: '2026-10-01T00:00:00.000Z' }],
  vote_sources: null,
});

const INDEX = [
  open('cold', 0),
  open('mild', 30),
  open('hot', 400),
  open('coldest', 0),
  open('warm', 100),
];

const holding = (rows: readonly OpenIndexDbRow[]) =>
  (getOpenIndexPage as Mock).mockImplementation(async (from: number) => (from === 0 ? rows : []));

beforeEach(() => {
  (getOpenIndexPage as Mock).mockReset();
  (getOpenDetailsByIds as Mock)
    .mockReset()
    .mockImplementation(async (ids: readonly string[]) => ids.map(detailed));
});

describe('boothVotes', () => {
  it('chooses against every open vote, then reads the details of those it prints alone', async () => {
    holding(INDEX);

    const booth = (await boothVotes())._unsafeUnwrap();

    expect(booth.map((box) => box.id)).toEqual(['hot', 'warm', 'mild']);
    expect(getOpenDetailsByIds).toHaveBeenCalledTimes(1);
    expect(getOpenDetailsByIds).toHaveBeenCalledWith(['hot', 'mild', 'warm']);
  });

  it('never chooses by the split: a cold vote with every ballot stays off the opening', async () => {
    holding(INDEX.map((row) => (row.id === 'cold' ? open('cold', 0, 900) : row)));
    const booth = (await boothVotes())._unsafeUnwrap();
    expect(booth.map((box) => box.id)).toEqual(['hot', 'warm', 'mild']);
  });

  it('prints a vote closed since the index chose it as one box fewer', async () => {
    holding(INDEX);
    (getOpenDetailsByIds as Mock).mockImplementation(async (ids: readonly string[]) =>
      ids.filter((id) => id !== 'warm').map(detailed)
    );
    const booth = (await boothVotes())._unsafeUnwrap();
    expect(booth.map((box) => box.id)).toEqual(['hot', 'mild']);
  });

  it('prints no box and reads no details with no open vote', async () => {
    holding([]);
    expect((await boothVotes())._unsafeUnwrap()).toEqual([]);
    expect(getOpenDetailsByIds).not.toHaveBeenCalled();
  });

  it('is a failure, never an empty booth, when the index cannot be read', async () => {
    (getOpenIndexPage as Mock).mockRejectedValue(new Error('statement timeout'));
    expect((await boothVotes())._unsafeUnwrapErr()).toMatchObject({
      kind: 'DB',
      op: 'openIndex.read',
    });
    expect(getOpenDetailsByIds).not.toHaveBeenCalled();
  });

  it('is a failure when the votes it chose cannot be read', async () => {
    holding(INDEX);
    (getOpenDetailsByIds as Mock).mockRejectedValue(new Error('statement timeout'));
    expect((await boothVotes())._unsafeUnwrapErr()).toMatchObject({
      kind: 'DB',
      op: 'openDetailsNow.read',
    });
  });
});

describe('spotlightVotes (docs/HOME_SPOTLIGHT.md §3.3)', () => {
  it("runs on the booth's path: the same ranking, longer, with each window's opening", async () => {
    holding(INDEX);

    const spotlight = (await spotlightVotes())._unsafeUnwrap();

    expect(spotlight.map((card) => card.id)).toEqual(['hot', 'warm', 'mild', 'cold', 'coldest']);
    expect(spotlight.slice(0, 3)).toEqual((await boothVotes())._unsafeUnwrap());
    expect(spotlight.every((card) => card.openedAt === '2026-10-01T00:00:00.000Z')).toBe(true);
  });

  it('is a failure, never an empty spotlight, when the index cannot be read', async () => {
    (getOpenIndexPage as Mock).mockRejectedValue(new Error('statement timeout'));
    expect((await spotlightVotes())._unsafeUnwrapErr()).toMatchObject({
      kind: 'DB',
      op: 'openIndex.read',
    });
  });
});
