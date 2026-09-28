/**
 * A thesis chapter's door - the part of the site that makes its claim true -
 * shared by the readable chapters (ChapterCta) and the zero-DOM surface's
 * argument (src/zero/site.ts). Pure: no React.
 */

import type { Locale } from '../i18n/config';

export type ChapterCtaKind = 'desk' | 'vote' | 'score' | 'mandate';

export interface CtaCopy {
  desk: (town: string | null) => string;
  vote: string;
  score: (town: string | null) => string;
  mandate: string;
  glyph: string;
}

export const CHAPTER_CTA_COPY: Record<Locale, CtaCopy> = {
  he: {
    desk: (town) => (town ? `לדסק של ${town}` : 'לקרוא את כל הארץ'),
    vote: 'להצביע עכשיו',
    score: (town) => (town ? `הציון של ${town}` : 'ציון הממשלה'),
    mandate: 'למנדט האזרחי',
    glyph: '←',
  },
  en: {
    desk: (town) => (town ? `To the ${town} desk` : 'Read the whole country'),
    vote: 'Vote now',
    score: (town) => (town ? `${town}'s score` : "The government's score"),
    mandate: 'To the civic mandate',
    glyph: '→',
  },
};

/*
 * Each claim ends with the door to the part of the product that makes it true,
 * in beat order: the listening claim opens the desks, the majority claim opens
 * the ballots, the score claim opens the score sheet, the court claim opens the
 * mandate.
 */
export const CHAPTER_DOORS: readonly ChapterCtaKind[] = ['desk', 'vote', 'score', 'mandate'];

/**
 * Where a chapter's door leads and what it says: the reader's own town's page
 * where a town makes the door more specific, the country-wide page otherwise.
 * The path is locale-relative, without its leading slash.
 */
export function chapterDoor(
  kind: ChapterCtaKind,
  town: string | null,
  locale: Locale
): { readonly path: string; readonly label: string } {
  const t = CHAPTER_CTA_COPY[locale];
  const townPage = town ? `municipality/${encodeURIComponent(town)}` : null;
  switch (kind) {
    case 'desk':
      return { path: townPage ?? 'explore', label: t.desk(town) };
    case 'vote':
      return { path: 'feed', label: t.vote };
    case 'score':
      return { path: townPage ?? 'knesset', label: t.score(town) };
    case 'mandate':
      return { path: 'mandate', label: t.mandate };
  }
}
