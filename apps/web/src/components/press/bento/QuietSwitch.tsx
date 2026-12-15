'use client';

/**
 * Prints the quiet part of the chrome on the pages that open on the vote
 * desk (`isQuietChromePath`, docs/HOME_VOTE_DESK.md §2) and the full part
 * everywhere else. Both arrive rendered by the server; this only chooses.
 */
import type { ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { isQuietChromePath } from '@sync/civic/press/home-running-order';

export function QuietSwitch({
  quiet,
  children,
}: {
  readonly quiet: ReactNode;
  readonly children: ReactNode;
}) {
  const pathname = usePathname();
  return isQuietChromePath(pathname ?? '/') ? quiet : children;
}
