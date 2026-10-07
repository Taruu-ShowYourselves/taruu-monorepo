'use client';

import { useEffect, useState } from 'react';
import { chapterDoor, type ChapterCtaKind } from '@sync/civic/press/ChapterCta.copy';
import { Cta, type CtaTone } from '@/components/press/bento/type';
import { getStoredMunicipality, LOCALITY_EVENT } from '@/lib/locality';
import { navHref, type Locale } from '@/lib/i18n';

/**
 * A thesis chapter's door, printed as a kit action (the same rule as
 * ChapterCta): the reader's own town's page where a stored town makes the
 * door more specific, the country-wide page otherwise. The server renders
 * the anonymous door; the stored town (device-local) swaps in after mount.
 */
export function ChapterDoor({
  kind,
  locale,
  tone = 'primary',
}: {
  readonly kind: ChapterCtaKind;
  readonly locale: Locale;
  readonly tone?: CtaTone;
}) {
  const [town, setTown] = useState<string | null>(null);

  useEffect(() => {
    const read = () => setTown(getStoredMunicipality());
    read();
    window.addEventListener(LOCALITY_EVENT, read);
    return () => window.removeEventListener(LOCALITY_EVENT, read);
  }, []);

  const door = chapterDoor(kind, town, locale);
  return (
    <Cta href={navHref(locale, door.path)} tone={tone} onward>
      {door.label}
    </Cta>
  );
}
