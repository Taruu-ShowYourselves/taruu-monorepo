/**
 * The mechanism page's words around the shared thesis (thesisBeats.ts): the
 * hero's second door and the chapters' furniture.
 */

import type { Locale } from '../i18n/config';

export interface HowHeroCopy {
  brandName: string;
  secondaryCta: string;
}

export const HOW_HERO_COPY: Record<Locale, HowHeroCopy> = {
  he: { brandName: 'תַּרְאוּ', secondaryCta: 'מהי תַּרְאוּ?' },
  en: { brandName: 'Taruu', secondaryCta: 'What is Taruu?' },
};
