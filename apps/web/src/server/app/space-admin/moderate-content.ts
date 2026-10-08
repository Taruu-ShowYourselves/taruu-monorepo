import 'server-only';

/**
 * Permitted-content controls: hide, unhide, flag, unflag (SPACE-06).
 *
 * These live on the server as their own use-case even though their UI is a
 * panel inside the proposals surface rather than a route of its own - the
 * locked decision was "no seventh route", which is a statement about the URL
 * space, not about where authority is checked.
 *
 * `prior_state` and `new_state` both carry the *whole* moderation state rather
 * than the single field that moved. An audit row reading `{ hidden: true }`
 * alone cannot answer "was it also flagged at the time?", and that is exactly
 * the question a reviewer reads the log to answer.
 */

import type { ResultAsync } from 'neverthrow';
import type { ContentAction, ModerateContentRequest } from '@sync/shared/contracts';
import { logger } from '@/lib/logger';
import { authorize } from '@/server/app/space-admin/authorize';
import type { AppError } from '@/server/http/errors';
import { insertAuditRow } from '@/server/infra/supabase/space-audit.repo';
import {
  setContentModeration,
  type ModeratedContentRow,
} from '@/server/infra/supabase/space-member.repo';
import { refreshReadingsOf } from '@/server/read/shared';
import type { Session } from '@/services/auth/session';

/**
 * A type alias rather than an interface, deliberately: the audit row's
 * `prior_state`/`new_state` are typed `Json`, and TypeScript grants an implicit
 * index signature to object type aliases but not to interfaces. Declaring this
 * an interface makes the audit write a compile error.
 */
export type ModerationState = {
  hidden: boolean;
  flagged: boolean;
};

export interface ContentMutationResult extends ModerationState {
  proposalId: string;
}

const AUDIT_ACTIONS: Record<ContentAction, string> = {
  hide: 'content.hidden',
  unhide: 'content.unhidden',
  flag: 'content.flagged',
  unflag: 'content.unflagged',
};

const stateOf = (row: ModeratedContentRow): ModerationState => ({
  hidden: row.hidden_at !== null,
  flagged: row.flagged_at !== null,
});

/**
 * The write was conditional on the field not already being in its target
 * state, so the field it touched is known to have flipped and the prior state
 * is the new one with that field inverted. No second read, and therefore no
 * window in which another admin's change could be recorded as this one's
 * starting point.
 */
const priorStateOf = (action: ContentAction, next: ModerationState): ModerationState =>
  action === 'hide' || action === 'unhide'
    ? { ...next, hidden: !next.hidden }
    : { ...next, flagged: !next.flagged };

/**
 * Only a hide or an unhide changes what the public record prints; a flag is
 * for the space's admins alone.
 */
const changesThePrint = (action: ContentAction): boolean =>
  action === 'hide' || action === 'unhide';

/**
 * The takedown hook (docs/CACHE_PRODUCTION.md §4): once the change is
 * written, every shared reading that carries votes, and the pages built on
 * them, refresh at their next request. It runs before the audit row, so a
 * failed audit (which fails the request, and a retry then answers 409)
 * never leaves the print behind a change already made. The moderation has
 * happened whether or not the refresh is recorded, so a revalidation Next
 * refuses is logged and never fails the request.
 */
const refreshThePrint = (action: ContentAction, voteId: string): void => {
  if (!changesThePrint(action)) return;
  refreshReadingsOf('vote').mapErr((error) =>
    logger.warn('takedown refresh not recorded; the readings keep their windows', {
      voteId,
      action,
      error,
    })
  );
};

export function moderateContent(
  session: Session,
  rawSpaceId: string,
  voteId: string,
  command: ModerateContentRequest
): ResultAsync<ContentMutationResult, AppError> {
  return authorize(session, rawSpaceId, 'content.moderate').andThen((scope) =>
    setContentModeration(scope, voteId, command.action).andThen((row) => {
      const next = stateOf(row);
      refreshThePrint(command.action, row.id);

      return insertAuditRow({
        space_id: scope.spaceId,
        actor_user_id: scope.userId,
        action: AUDIT_ACTIONS[command.action],
        object_type: 'content',
        object_id: row.id,
        prior_state: priorStateOf(command.action, next),
        new_state: next,
        reason: command.reason,
      }).map(() => ({ proposalId: row.id, ...next }));
    })
  );
}
