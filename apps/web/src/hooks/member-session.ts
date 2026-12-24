import type { UserProfile } from '@sync/shared';

/**
 * Who the page is speaking to, decided one way for every island on a cached page
 * (docs/HOME_CANVAS_BUILD.md §4.0): `pending` until the client has hydrated and the session has
 * landed, and the island prints the guest's face meanwhile, so the server's markup and the first
 * client render agree; then `member` with the session's user, or `guest`.
 */
export type MemberSession =
  | { readonly state: 'pending' }
  | { readonly state: 'guest' }
  | { readonly state: 'member'; readonly user: UserProfile };

export interface SessionFacts {
  readonly hydrated: boolean;
  readonly isLoading: boolean;
  readonly isAuthenticated: boolean;
  readonly user: UserProfile | null;
}

export const memberSessionOf = ({
  hydrated,
  isLoading,
  isAuthenticated,
  user,
}: SessionFacts): MemberSession => {
  if (!hydrated || isLoading) return { state: 'pending' };
  return isAuthenticated && user !== null ? { state: 'member', user } : { state: 'guest' };
};

/** The member, or null while pending and for a guest: the face an island prints. */
export const memberOf = (session: MemberSession): UserProfile | null =>
  session.state === 'member' ? session.user : null;
