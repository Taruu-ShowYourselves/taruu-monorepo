import 'server-only';
import type { HomePiece } from '@sync/civic/press/home-running-order';
import { logger } from '@/lib/logger';
import type { AppError } from '@/server/http/errors';

/**
 * A home read that failed (docs/HOME_CANVAS_BUILD.md §2): its part does not print, and the
 * failure is logged here, the one shape every piece logs it in: the piece, the read by its
 * function's name, the error, and what the read was asked for (`detail`). Never "טרם": a failed
 * read is withheld, not unmeasured. Returns null, the part's value, so it closes an error branch.
 */
export const logWithheld = (
  piece: HomePiece,
  read: string,
  error: AppError,
  detail: Readonly<Record<string, string>> = {}
): null => {
  logger.warn('A home read failed; its part is withheld', { ...detail, piece, read, error });
  return null;
};
