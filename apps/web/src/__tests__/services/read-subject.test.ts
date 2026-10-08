/**
 * `subjectOf`: what a page does with the read it is about
 * (docs/SITE_BENTO_LIVE.md §2).
 *
 * What breaks if this fails: a failed read prints as an empty page or a 404
 * and is cached as one, or `next build` without a key (#39) fails the route.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { err, ok } from 'neverthrow';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

import { notFound } from 'next/navigation';
import { dbError, notFound as notFoundError } from '@/server/http/errors';
import { ReadFailure, subjectOf } from '@/server/read/subject';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.mocked(notFound).mockClear();
});

describe('subjectOf', () => {
  it('unwraps a read, empty included', () => {
    expect(subjectOf(ok([]))).toEqual([]);
  });

  it('answers not found with a 404', () => {
    expect(() => subjectOf(err(notFoundError('Knesset member')))).toThrow('NEXT_NOT_FOUND');
    expect(notFound).toHaveBeenCalledOnce();
  });

  it('throws a failed read at runtime, so regeneration keeps the last good print', () => {
    expect(() => subjectOf(err(dbError('government.roster', 'statement timeout')))).toThrow(
      ReadFailure
    );
    expect(notFound).not.toHaveBeenCalled();
  });

  it('prints the failure, as null, during next build', () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');
    expect(subjectOf(err(dbError('government.roster')))).toBeNull();
    expect(notFound).not.toHaveBeenCalled();
  });
});
