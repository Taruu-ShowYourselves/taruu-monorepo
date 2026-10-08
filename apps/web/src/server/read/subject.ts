import 'server-only';
import { notFound } from 'next/navigation';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import type { Result } from 'neverthrow';
import type { AppError } from '@/server/http/errors';

/** A read a page is about failed, at runtime: the locale's error boundary prints it. */
export class ReadFailure extends Error {
  constructor(readonly error: AppError) {
    super(error.kind === 'DB' ? `read failed: ${error.op}` : `read failed: ${error.kind}`);
    this.name = 'ReadFailure';
  }
}

/**
 * The read a page is about, unwrapped (docs/SITE_BENTO_LIVE.md §2).
 *
 * Not found is a 404. Any other failure, at runtime, throws: a regeneration
 * that throws leaves the page's last good print in place, and a page with
 * none answers through the locale's error boundary, so a failed read never
 * prints as an empty page, never as a 404, and is never cached as either.
 *
 * `next build` has no last good print and may have no service-role key
 * (#39). There the failure unwraps to `null`: the page prints that its
 * record could not be read, and its first regeneration at runtime replaces
 * that print. `null` means only that; a page whose read may itself be
 * empty reads a tuple or an object, never a bare `null`.
 */
export function subjectOf<T>(read: Result<T, AppError>): T | null {
  if (read.isOk()) return read.value;
  if (read.error.kind === 'NOT_FOUND') notFound();
  if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) return null;
  throw new ReadFailure(read.error);
}
