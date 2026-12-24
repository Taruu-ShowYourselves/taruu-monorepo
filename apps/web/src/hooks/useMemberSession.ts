'use client';

import { useAuth } from '@/providers/AuthProvider';
import { memberSessionOf, type MemberSession } from './member-session';
import { useHydrated } from './useHydrated';

/** The page's reader as every island decides it (`memberSessionOf`). */
export function useMemberSession(): MemberSession {
  const { isLoading, isAuthenticated, user } = useAuth();
  return memberSessionOf({ hydrated: useHydrated(), isLoading, isAuthenticated, user });
}
