/**
 * The home composer's words (docs/HOME_COMPOSER.md): the pieces' names, the
 * catalogue's headings, the order strip's controls and the preview's empty
 * page. Pure: no React.
 */

import type { Locale } from '../i18n/config';
import type { HomePiece } from './home-running-order';

export interface ComposeCopy {
  readonly kicker: string;
  readonly title: string;
  readonly lede: string;
  /** Each piece by name. */
  readonly pieces: Readonly<Record<HomePiece, string>>;
  /** The catalogue group's kicker, before the paths of the pages that print it. */
  readonly printedBy: string;
  /** The last group's kicker: the pieces neither compared page prints. */
  readonly unplaced: string;
  /** The frame's toggle; its pressed state and the badge say whether, and where. */
  readonly select: string;
  /** The strip. */
  readonly stripLabel: string;
  readonly empty: string;
  readonly earlier: string;
  readonly later: string;
  readonly earlierGlyph: string;
  readonly laterGlyph: string;
  readonly remove: string;
  readonly clear: string;
  readonly copy: string;
  readonly copied: string;
  /** The view's toggle: pressed, the frames zoom into a grid. */
  readonly overview: string;
  readonly openPreview: string;
  /** The preview's page while nothing is selected. */
  readonly previewEmptyTitle: string;
  readonly previewEmptyLede: string;
}

export const COMPOSE_COPY: Record<Locale, ComposeCopy> = {
  he: {
    kicker: 'כלי עריכה',
    title: 'מרכיב עמוד הבית',
    lede: 'כל מקטע ששני העמודים שבהשוואה מדפיסים, וכל מקטע שאף אחד מהם לא מדפיס, כל אחד פעם אחת, חי. בחרו מקטעים בסדר שתרצו, וחלון התצוגה ידפיס את העמוד בסדר הזה.',
    pieces: {
      'opening-hero': 'פתיחה: התזכורת והמליאות החיות',
      'opening-desk': 'פתיחה: שולחן ההצבעה',
      'opening-spotlight': 'פתיחה: ההצבעות הפתוחות',
      'opening-triptych': 'פתיחה: טריפטיך',
      'opening-notch': 'פתיחה: חריץ',
      film: 'הסרט',
      'consensus-desk': 'נושאי ההצבעה',
      'locality-desk': 'לוח היישוב',
      join: 'כיצד משתתפים',
      claim: 'הציון',
      'claim-listen': 'אנחנו מאזינים',
      'claim-majority': 'הרוב האזרחי',
      people: 'מי מייצג אתכם',
      'claim-score': 'הציון, בפס של הבית',
      thesis: 'ארבע הטענות',
      'map-desk': 'המפה החיה',
      'national-board': 'לוח מצב ארצי',
      'app-join': 'הצטרפות והאפליקציה',
    },
    printedBy: 'מודפס ב',
    unplaced: 'לא מודפס באף אחד מהשניים',
    select: 'בחירה',
    stripLabel: 'סדר העמוד',
    empty: 'עוד לא נבחר דבר. בחרו מקטע כדי להתחיל את הסדר.',
    earlier: 'הקדמה',
    later: 'דחייה',
    earlierGlyph: '→',
    laterGlyph: '←',
    remove: 'הסרה',
    clear: 'ניקוי',
    copy: 'העתקת הסדר',
    copied: 'הועתק',
    overview: 'מבט על',
    openPreview: 'פתיחת חלון התצוגה',
    previewEmptyTitle: 'עוד לא נבחר דבר',
    previewEmptyLede: 'בחרו מקטעים במרכיב. החלון הזה עוקב אחריו ומדפיס אותם בסדר שנבחר.',
  },
  en: {
    kicker: 'Editorial tool',
    title: 'The home composer',
    lede: 'Every section the two compared pages print, and every section neither of them prints, each once, live. Pick sections in the order you want, and the preview window prints that page.',
    pieces: {
      'opening-hero': 'Opening: the reminder and the live chambers',
      'opening-desk': 'Opening: the vote desk',
      'opening-spotlight': 'Opening: the open votes',
      'opening-triptych': 'Opening: triptych',
      'opening-notch': 'Opening: notch',
      film: 'The film',
      'consensus-desk': 'The consensus desk',
      'locality-desk': 'The locality desk',
      join: 'How to join',
      claim: 'The score',
      'claim-listen': 'We listen',
      'claim-majority': 'The civic majority',
      people: 'Who represents you',
      'claim-score': 'The score, the home’s band',
      thesis: 'The four claims',
      'map-desk': 'The live map',
      'national-board': 'National status board',
      'app-join': 'Join and the app',
    },
    printedBy: 'Printed by',
    unplaced: 'Printed by neither',
    select: 'Select',
    stripLabel: 'Running order',
    empty: 'Nothing selected yet. Pick a section to start the order.',
    earlier: 'Move earlier',
    later: 'Move later',
    earlierGlyph: '←',
    laterGlyph: '→',
    remove: 'Remove',
    clear: 'Clear',
    copy: 'Copy the order',
    copied: 'Copied',
    overview: 'Overview',
    openPreview: 'Open the preview window',
    previewEmptyTitle: 'Nothing selected yet',
    previewEmptyLede:
      'Pick sections in the composer. This window follows it and prints them in the chosen order.',
  },
};
