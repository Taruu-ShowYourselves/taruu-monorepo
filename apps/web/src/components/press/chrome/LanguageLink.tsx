'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { MASTHEAD_COPY } from '@sync/civic/press/Masthead.copy';
import { LanguageMark } from '@/components/uikit/language-mark';
import { localePath, localeSwitchPath, type Locale } from '@/lib/i18n';

interface LanguageLinkProps {
  readonly locale: Locale;
  readonly className?: string;
  /** Print the other edition's name beside the glyph; the glyph alone carries it as its name. */
  readonly named?: boolean;
}

/**
 * The other edition of this same page (docs/HOME_CANVAS_BUILD.md §4.0): the language glyph,
 * named in the other edition's own language. The bar prints it where it has room; the colophon
 * prints it, named, where the bar does not.
 */
export function LanguageLink({ locale, className, named = false }: LanguageLinkProps) {
  const pathname = usePathname() ?? localePath(locale);
  const other: Locale = locale === 'he' ? 'en' : 'he';
  const name = MASTHEAD_COPY[locale].switchLabel;
  return (
    <Link
      href={localeSwitchPath(pathname, other)}
      className={className}
      hrefLang={other}
      lang={other}
      aria-label={named ? undefined : name}
    >
      <LanguageMark />
      {named ? name : null}
    </Link>
  );
}
