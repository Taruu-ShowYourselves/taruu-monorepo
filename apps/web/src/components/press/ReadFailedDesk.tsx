'use client';

import { BENTO_COPY } from '@sync/civic/press/Bento.copy';
import { NoticeDesk } from './NoticeDesk';

/**
 * Printed in place of a page whose record could not be read
 * (docs/SITE_BENTO_LIVE.md §2): by the locale's error boundary, with a way to
 * read it again, and by a page `next build` could not read (`subjectOf`).
 * Never an empty page, never a 404.
 */
export function ReadFailedDesk({ onRetry }: { readonly onRetry?: () => void }) {
  return (
    <NoticeDesk
      page="read-failed"
      notice={{ he: BENTO_COPY.he.readFailed, en: BENTO_COPY.en.readFailed }}
      onRetry={onRetry}
    />
  );
}
