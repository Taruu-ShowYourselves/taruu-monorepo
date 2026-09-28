/**
 * The national desk's words, shared by the readable desk
 * (KnessetDesk) and the zero-DOM surface's national desk (src/zero/site.ts).
 * Pure: no React, no server reads.
 */

import type { Locale } from '../i18n/config';

export interface KnessetDeskCopy {
  kicker: string;
  headlineLead: string;
  headlineAccent: string;
  standfirst: string;
  emptyLede: string;
  emptyNote: string;
  emptyCta: string;
  arrow: string;
  carouselLabel: string;
}

export const KNESSET_DESK_COPY: Record<Locale, KnessetDeskCopy> = {
  he: {
    kicker: 'המהדורה הארצית · THE KNESSET DESK',
    headlineLead: 'על סדר היום',
    headlineAccent: 'בכנסת.',
    standfirst:
      'עמדת הרוב האזרחי על הנושאים שעל שולחן הכנסת: אותו מנגנון אימות, אותה ספירה שקופה, בקנה מידה ארצי.',
    emptyLede: 'הדסק הארצי בהכנה. הנושאים הראשונים בדרך לדפוס.',
    emptyNote: 'מתחילים ברשויות המקומיות; משם עולים לירושלים.',
    emptyCta: 'על הדסק הארצי',
    arrow: '←',
    carouselLabel: 'נושאים על סדר יום הכנסת',
  },
  en: {
    kicker: 'THE NATIONAL EDITION · THE KNESSET DESK',
    headlineLead: 'On the agenda',
    headlineAccent: 'in the Knesset.',
    standfirst:
      "The civic majority's position on the issues before the Knesset: the same verification mechanism, the same transparent count, at national scale.",
    emptyLede: 'The national desk is in preparation. The first topics are on their way to print.',
    emptyNote: 'It begins in the municipalities; from there, on to Jerusalem.',
    emptyCta: 'About the national desk',
    arrow: '→',
    carouselLabel: 'Topics on the Knesset agenda',
  },
};
