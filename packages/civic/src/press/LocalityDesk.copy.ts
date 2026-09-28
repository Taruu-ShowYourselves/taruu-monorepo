/**
 * The locality desk's words, shared by the readable desk (LocalityDesk) and the
 * zero-DOM surface's locality screen (src/zero/site.ts). Pure: no React.
 */

import type { Locale } from '../i18n/config';

export interface LocalityDeskCopy {
  kicker: string;
  askHeadline: string;
  askLede: string;
  settledKicker: string;
  settledLede: string;
  settledNote: string;
  allKicker: string;
  allHeadline: string;
  allLede: string;
  change: string;
  readAll: string;
  privacy: string;
  confirmLede: string;
  confirmAsk: string;
  confirmYes: string;
  confirmGlyph: string;
  confirmNo: string;
  locateCta: string;
  locating: string;
  or: string;
  townLabel: string;
  townPlaceholder: string;
  openBoard: string;
  matchPrefix: string;
  cancel: string;
  quickPicksLabel: string;
  errNoGeoSupport: string;
  errNoMatchNearby: string;
  errNoPermission: string;
  errNoTextMatch: string;
}

export const LOCALITY_DESK_COPY: Record<Locale, LocalityDeskCopy> = {
  he: {
    kicker: 'מקומי קודם · LOCAL FIRST',
    askHeadline: 'איזה לוח נפתח לכם?',
    askLede:
      'תַּרְאוּ עובדת יישוב-יישוב: כל נושא, כל הצבעה וכל שקל שייכים לרשות אחת. בחרו את שלכם - וזה הלוח שתקבלו.',
    settledKicker: 'הלוח שלכם · YOUR BOARD',
    settledLede: 'הלוח של',
    settledNote:
      'כל מה שמעל שייך ליישוב הזה. מתחת ממשיך הלוח הארצי - סדר היום של הכנסת, שנוגע לכל הרשויות.',
    allKicker: 'כל הרשויות · ALL AUTHORITIES',
    allHeadline: 'אתם רואים את כל הארץ',
    allLede:
      'הנושאים שמעל מסודרים לפי חום ציבורי בכל הרשויות. בחרו יישוב כדי להעלות את שלו לראש הלוח.',
    change: 'להחליף יישוב',
    readAll: 'להציג את כל הארץ',
    privacy: 'המיקום נשאר במכשיר. לא נשלח לשרת, לא נשמר אצלנו.',
    confirmLede: 'נראה שאתם ליד',
    confirmAsk: 'זה היישוב שלכם?',
    confirmYes: 'כן, זה היישוב שלי',
    confirmGlyph: '←',
    confirmNo: 'לא, אכתוב בעצמי',
    locateCta: 'אתרו אותי',
    locating: 'מאתרים…',
    or: 'או',
    townLabel: 'שם היישוב',
    townPlaceholder: 'שם היישוב…',
    openBoard: 'פתחו את הלוח',
    matchPrefix: 'נמצא:',
    cancel: 'ביטול',
    quickPicksLabel: 'בחירה מהירה של יישוב',
    errNoGeoSupport: 'הדפדפן לא תומך באיתור מיקום. כתבו את שם היישוב.',
    errNoMatchNearby: 'לא זיהינו רשות נתמכת בקרבתכם. כתבו את שם היישוב.',
    errNoPermission: 'לא קיבלנו הרשאת מיקום. כתבו את שם היישוב במקום.',
    errNoTextMatch: 'לא מצאנו רשות תואמת. נסו שם עיר או מועצה מהרשימה.',
  },
  en: {
    kicker: 'Local first',
    askHeadline: 'Which board should we open?',
    askLede:
      'Taruu works town by town: every topic, every ballot and every shekel belongs to one authority. Pick yours - that is the board you get.',
    settledKicker: 'Your board',
    settledLede: 'The board of',
    settledNote:
      'Everything above belongs to this authority. Below it the national board continues - the Knesset agenda, which reaches every town.',
    allKicker: 'All authorities',
    allHeadline: 'You are seeing the whole country',
    allLede:
      'The topics above are ordered by public heat across every authority. Pick a town to bring its own to the top of the board.',
    change: 'Change town',
    readAll: 'Show the whole country',
    privacy: 'Your location stays on your device. Never sent to a server, never stored by us.',
    confirmLede: 'Looks like you are near',
    confirmAsk: 'Is this your town?',
    confirmYes: 'Yes, that is my town',
    confirmGlyph: '→',
    confirmNo: 'No, I will type it myself',
    locateCta: 'Detect my location',
    locating: 'Locating…',
    or: 'or',
    townLabel: 'Town name',
    townPlaceholder: 'Your town…',
    openBoard: 'Open the board',
    matchPrefix: 'Found:',
    cancel: 'Cancel',
    quickPicksLabel: 'Quick town picks',
    errNoGeoSupport:
      'Your browser does not support location services. Type the name of your town instead.',
    errNoMatchNearby:
      'We could not find a supported municipality near you. Taruu serves residents of Israeli municipalities - if you live in Israel, type the name of your town.',
    errNoPermission: 'Location permission was declined. Type the name of your town instead.',
    errNoTextMatch: 'No matching municipality was found. Try a city or council name from the list.',
  },
};
