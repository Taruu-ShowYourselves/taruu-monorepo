'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getStoredMunicipality, LOCALITY_EVENT } from '@/lib/locality';
import type { CtaTone } from '@/components/press/bento/type';
import { localePrefix } from '@/lib/i18n';
import type { Locale } from '@/lib/i18n';
import { CHAPTER_CTA_COPY, chapterDoor, type ChapterCtaKind } from './ChapterCta.copy';
import styles from './ChapterCta.module.css';

/**
 * A chapter's way into the product - each claim ends with the door to the
 * part of the site that makes it true.
 *
 * Location-aware where a location makes the door more specific: a reader who
 * has told the paper their town is sent to that town's desk or score sheet,
 * anyone else to the country-wide page. The server renders the anonymous
 * door; the stored town (device-local, never sent anywhere) swaps it in
 * after mount and follows the locality desk live.
 */

export function ChapterCta({
  kind,
  locale = 'he',
  className,
  tone,
  glyph = true,
}: {
  kind: ChapterCtaKind;
  locale?: Locale;
  /** A sheet that sets the door as the kit's action passes its class and tone. */
  className?: string;
  tone?: CtaTone;
  /** The door's glyph after its words; a band that sets the door as plain words leaves it out. */
  glyph?: boolean;
}) {
  const t = CHAPTER_CTA_COPY[locale];
  const [town, setTown] = useState<string | null>(null);

  useEffect(() => {
    const read = () => setTown(getStoredMunicipality());
    read();
    window.addEventListener(LOCALITY_EVENT, read);
    return () => window.removeEventListener(LOCALITY_EVENT, read);
  }, []);

  const door = chapterDoor(kind, town, locale);
  const href = `${localePrefix(locale)}/${door.path}`;

  return (
    <Link className={className ?? styles.cta} data-tone={tone} href={href}>
      {door.label}
      {glyph ? <span aria-hidden> {t.glyph}</span> : null}
    </Link>
  );
}
