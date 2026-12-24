'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { chapterDoor } from '@sync/civic/press/ChapterCta.copy';
import { getStoredMunicipality, LOCALITY_EVENT } from '@/lib/locality';
import { navHref, type Locale } from '@/lib/i18n';
import styles from './MyDeskLink.module.css';

/**
 * The door to the reader's own authority (board `Listen-B`, "לדסק של הרשות שלי"). It leads where
 * the listening chapter's door leads (`chapterDoor('desk')`): the town the reader told the site,
 * kept on the device and swapped in after mount, or the country-wide page where they find it.
 * The section's one loud action: ink, its words on paper.
 */
export function MyDeskLink({ locale, label }: { readonly locale: Locale; readonly label: string }) {
  const [town, setTown] = useState<string | null>(null);

  useEffect(() => {
    const read = () => setTown(getStoredMunicipality());
    read();
    window.addEventListener(LOCALITY_EVENT, read);
    return () => window.removeEventListener(LOCALITY_EVENT, read);
  }, []);

  return (
    <Link className={styles.desk} href={navHref(locale, chapterDoor('desk', town, locale).path)}>
      {label}
    </Link>
  );
}
