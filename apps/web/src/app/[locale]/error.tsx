'use client';

import { startTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ReadFailedDesk } from '@/components/press/ReadFailedDesk';

/**
 * The locale's error boundary: a page that threw, most often because the
 * read it is about failed (`subjectOf`), prints that notice inside the
 * chrome. Reading again asks the server for the page anew (`refresh`) and
 * clears the boundary in the same transition; `reset` alone would only
 * re-render the client half of a page whose server half failed.
 */
export default function LocaleError({ reset }: { readonly error: Error; readonly reset: () => void }) {
  const router = useRouter();
  const retry = () =>
    startTransition(() => {
      router.refresh();
      reset();
    });
  return <ReadFailedDesk onRetry={retry} />;
}
