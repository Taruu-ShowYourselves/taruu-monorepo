/**
 * The live map's words, shared by the section and the diffusion canvas.
 */

import type { Locale } from '../i18n/config';

export interface MapCopy {
  kicker: string;
  headline: string;
  standfirst: string;
  figSignups: string;
  figTopics: string;
  figTowns: string;
  figBallots: string;
  legendPin: string;
  topicsUnit: (count: number) => string;
  ballotsUnit: (count: string) => string;
  deskLink: string;
  deskGlyph: string;
  empty: string;
  /** The way to light an empty map: open the first ballot (a locale-relative path). */
  emptyCta: { label: string; href: string };
  listLabel: string;
  mapAria: string;
  zoomIn: string;
  zoomOut: string;
  zoomReset: string;
}

export const MAP_COPY: Record<Locale, MapCopy> = {
  he: {
    kicker: 'המפה החיה · THE LIVE MAP',
    headline: 'מה פתוח להצבעה בכל יישוב',
    standfirst:
      'כל נושא פתוח, נעוץ ביישוב שהוא שייך לו. בחרו עיר על המפה - ותראו מה על שולחנה.',
    figSignups: 'אזרחים כבר נרשמו',
    figTopics: 'נושאים פתוחים',
    figTowns: 'יישובים פעילים',
    figBallots: 'קולות נספרו',
    legendPin: 'גודל הסיכה - מספר הנושאים הפתוחים',
    topicsUnit: (count) => (count === 1 ? 'נושא פתוח' : `${count} נושאים פתוחים`),
    ballotsUnit: (count) => `${count} קולות`,
    deskLink: 'לדסק של',
    deskGlyph: '←',
    empty: 'אין כרגע נושאים פתוחים על המפה. ההצבעה הראשונה תדליק אותה.',
    emptyCta: { label: 'לפתוח את ההצבעה הראשונה', href: 'votes/create' },
    listLabel: 'היישובים הפעילים, לפי חום ציבורי',
    mapAria: 'מפת ישראל עם כל הנושאים הפתוחים לפי יישוב',
    zoomIn: 'התקרבות למפה',
    zoomOut: 'התרחקות מהמפה',
    zoomReset: 'חזרה למפת הארץ',
  },
  en: {
    kicker: 'THE LIVE MAP',
    headline: 'What is open to vote in every town',
    standfirst:
      'Every open topic, pinned to the town it belongs to. Pick a city on the map to see what is on its table.',
    figSignups: 'civilians already signed up',
    figTopics: 'open topics',
    figTowns: 'active towns',
    figBallots: 'ballots counted',
    legendPin: 'Pin size - number of open topics',
    topicsUnit: (count) => (count === 1 ? 'open topic' : `${count} open topics`),
    ballotsUnit: (count) => `${count} ballots`,
    deskLink: 'To the desk of',
    deskGlyph: '→',
    empty: 'No open topics on the map right now. The first ballot lights it up.',
    emptyCta: { label: 'Open the first ballot', href: 'votes/create' },
    listLabel: 'Active towns, by public heat',
    mapAria: 'Map of Israel with every open topic by town',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    zoomReset: 'Back to the whole country',
  },
};

