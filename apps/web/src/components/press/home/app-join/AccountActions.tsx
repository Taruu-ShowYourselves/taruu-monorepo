'use client';

import type { BentoLink } from '@sync/civic/press/Bento.copy';
import { Actions, Cta } from '@/components/press/bento/type';
import { useHydrated } from '@/hooks/useHydrated';
import { navHref, type Locale } from '@/lib/i18n';
import { useAuth } from '@/providers/AuthProvider';

interface AccountActionsProps {
  readonly locale: Locale;
  /** The sheet's one filled action. */
  readonly signUp: BentoLink;
  /** The quiet way back in, beside it. */
  readonly signIn: BentoLink;
  /** A signed-in reader's one way on, in their place. */
  readonly onward: BentoLink;
}

/**
 * The account's actions (docs/HOME_VOTE_DESK.md §2), on the page's ink
 * close: sign up, filled in the press red as the hero's call, and
 * sign in beside it, quiet; a signed-in reader is not asked to sign in, and
 * gets one way on to their board instead. Auth resolves on the client, so
 * the server and the first paint print the way in, as the bar does.
 */
export function AccountActions({ locale, signUp, signIn, onward }: AccountActionsProps) {
  const { isAuthenticated } = useAuth();
  const hydrated = useHydrated();

  return (
    <Actions>
      {hydrated && isAuthenticated ? (
        <Cta href={navHref(locale, onward.href)} tone="spot" onward>
          {onward.label}
        </Cta>
      ) : (
        <>
          <Cta href={navHref(locale, signUp.href)} tone="spot" onward>
            {signUp.label}
          </Cta>
          <Cta href={navHref(locale, signIn.href)} tone="secondary">
            {signIn.label}
          </Cta>
        </>
      )}
    </Actions>
  );
}
