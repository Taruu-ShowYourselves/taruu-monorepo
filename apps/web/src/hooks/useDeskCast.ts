'use client';

/**
 * Casting from the desk on the record (docs/HOME_VOTE_DESK.md §3, §5): the
 * same path every ballot on the site takes (`submitParticipation`, as the
 * feed's ballot casts). A tap is the visitor's choice at once; it counts
 * only once the server records it. Signed out or unverified, the choice is
 * parked for the session, the visitor goes to sign in or verify and comes
 * back to the home, and the parked choice is cast on return.
 */
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  isTerminalRejection,
  submitParticipation,
} from '@/app/[locale]/votes/[id]/flow/submitParticipation';
import { localePrefix, type Locale } from '@/lib/i18n';
import { useAuth } from '@/providers/AuthProvider';

const PENDING_KEY = 'taruu-desk-pending';

interface Pending {
  readonly voteId: string;
  readonly optionId: string;
}

const isPending = (value: unknown): value is Pending =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as Pending).voteId === 'string' &&
  typeof (value as Pending).optionId === 'string';

const park = (pending: Pending): void => {
  try {
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  } catch {
    /* storage unavailable: the detour loses the choice, the visitor taps again */
  }
};

const unpark = (): Pending | null => {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    sessionStorage.removeItem(PENDING_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return isPending(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

export type CastState = 'chosen' | 'casting' | 'recorded' | 'refused';

export interface DeskCast {
  /** The visitor's choice per ballot, recorded or not. */
  readonly choices: Readonly<Record<string, string>>;
  readonly states: Readonly<Record<string, CastState>>;
  readonly messages: Readonly<Record<string, string>>;
  readonly signedIn: boolean;
  readonly cast: (voteId: string, optionId: string) => void;
}

export function useDeskCast(locale: Locale, enabled: boolean, known: readonly string[]): DeskCast {
  const router = useRouter();
  const { isAuthenticated, isLoading } = useAuth();
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [states, setStates] = useState<Record<string, CastState>>({});
  const [messages, setMessages] = useState<Record<string, string>>({});
  const home = `${localePrefix(locale)}/`;

  const submit = useCallback(
    async (voteId: string, optionId: string) => {
      setStates((current) => ({ ...current, [voteId]: 'casting' }));
      const result = await submitParticipation({ voteId, optionId, locale });
      if (result.status === 'recorded') {
        // The server is the authority on what was recorded.
        setChoices((current) => ({ ...current, [voteId]: result.ballot.optionId }));
        setStates((current) => ({ ...current, [voteId]: 'recorded' }));
        return;
      }
      if (
        result.code === 'UNAUTHENTICATED' ||
        result.code === 'RESIDENCY_NOT_VERIFIED' ||
        result.code === 'IDENTITY_NOT_VERIFIED'
      ) {
        park({ voteId, optionId });
        const to = result.code === 'UNAUTHENTICATED' ? 'sign-in' : 'verification';
        router.push(`${localePrefix(locale)}/${to}?redirect=${encodeURIComponent(home)}`);
        return;
      }
      setStates((current) => ({
        ...current,
        [voteId]: isTerminalRejection(result.code) ? 'refused' : 'chosen',
      }));
      setMessages((current) => ({ ...current, [voteId]: result.message }));
    },
    [home, locale, router]
  );

  // A choice parked before a sign-in or verification detour is cast on return.
  useEffect(() => {
    if (!enabled || isLoading) return;
    const pending = unpark();
    if (!pending || !known.includes(pending.voteId)) return;
    setChoices((current) => ({ ...current, [pending.voteId]: pending.optionId }));
    if (isAuthenticated) void submit(pending.voteId, pending.optionId);
    else setStates((current) => ({ ...current, [pending.voteId]: 'chosen' }));
    // Once per arrival on the page, after the session is known.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, isLoading]);

  const cast = useCallback(
    (voteId: string, optionId: string) => {
      if (states[voteId] === 'casting' || states[voteId] === 'recorded') return;
      setChoices((current) => ({ ...current, [voteId]: optionId }));
      if (!isAuthenticated) {
        park({ voteId, optionId });
        setStates((current) => ({ ...current, [voteId]: 'chosen' }));
        return;
      }
      void submit(voteId, optionId);
    },
    [isAuthenticated, states, submit]
  );

  return { choices, states, messages, signedIn: isAuthenticated, cast };
}
