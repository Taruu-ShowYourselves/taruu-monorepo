/**
 * The Explain group's own words (docs/SITE_BENTO.md §5, §6): only what the
 * bento adds around copy the pages already carry. Every page's running text
 * lives in its own module (About, Faq, Pricing, Support, Download,
 * Economics, WhatIsTaruu, HowItWorks); the plates the group prints are
 * named here once, reusing the bento's names for the route plates.
 */

import type { Locale } from '../i18n/config';
import { BENTO_COPY, type BentoPlate } from './Bento.copy';

/** The plates an Explain page may print, by role. */
export type ExplainPlateKey =
  | 'knesset'
  | 'engraving'
  | 'local'
  | 'vote'
  | 'poster'
  | 'voterSeal'
  | 'patronSeal'
  | 'aura';

const OWN_PLATES: Record<Locale, Record<'poster' | 'voterSeal' | 'patronSeal' | 'aura', BentoPlate>> = {
  he: {
    poster: {
      src: '/images/merch/manifesto-poster.png',
      alt: 'כרזת המניפסט: בניין בטון מול שמש אדומה, ולצידה כרזה מגולגלת',
      name: 'המניפסט',
    },
    voterSeal: {
      src: '/images/certificates/verified_voter.png',
      alt: 'חותם המצביע המאומת: יד מטילה פתק לקלפי בתוך זר דפנה',
      name: 'מצביע מאומת',
    },
    patronSeal: {
      src: '/images/certificates/civic_patron.png',
      alt: 'חותם התומך הקהילתי: עמוד, ערמות מטבעות וחץ אדום כלפי מעלה בתוך זר דפנה',
      name: 'תומך קהילתי',
    },
    aura: {
      src: '/images/consensus-aura.png',
      alt: 'נקודות רבות נמשכות בקווים אל קרן אחת שמובילה אל העיר',
      name: 'ההתכנסות',
    },
  },
  en: {
    poster: {
      src: '/images/merch/manifesto-poster.png',
      alt: 'The manifesto poster: a concrete building before a red sun, beside a rolled print',
      name: 'The manifesto',
    },
    voterSeal: {
      src: '/images/certificates/verified_voter.png',
      alt: 'The verified voter seal: a hand casting a ballot inside a laurel wreath',
      name: 'Verified voter',
    },
    patronSeal: {
      src: '/images/certificates/civic_patron.png',
      alt: 'The community supporter seal: a column, stacks of coins and a red arrow rising inside a laurel wreath',
      name: 'Community supporter',
    },
    aura: {
      src: '/images/consensus-aura.png',
      alt: 'Many points drawn by threads into one beam that leads into the city',
      name: 'The convergence',
    },
  },
};

const routePlate = (locale: Locale, src: string): BentoPlate => {
  const t = BENTO_COPY[locale];
  const found = [...t.plates, t.slab, t.rail].find((plate) => plate.src === src);
  if (!found) throw new Error(`No bento plate for ${src}`);
  return found;
};

/** A plate by role, in the locale's words. */
export function explainPlate(locale: Locale, key: ExplainPlateKey): BentoPlate {
  switch (key) {
    case 'knesset':
      return routePlate(locale, '/press/routes/route-knesset.webp');
    case 'engraving':
      return routePlate(locale, '/images/civic-engraving.png');
    case 'local':
      return routePlate(locale, '/press/routes/route-local.webp');
    case 'vote':
      return routePlate(locale, '/press/routes/route-vote.webp');
    default:
      return OWN_PLATES[locale][key];
  }
}

export interface ExplainCopy {
  /** "Chapter", before a thesis chapter's number. */
  readonly chapterUnit: string;
  /** The opening's list of the four chapters. */
  readonly chaptersLabel: string;
  /** A dashboard read still in flight. */
  readonly loading: string;
  /** The dashboard's leading BAGS, before any trade. */
  readonly trendingEmpty: string;
  /** The deck's live sections. */
  readonly deckLiveKicker: string;
  readonly deckLiveTitle: string;
  readonly deckLiveLede: string;
  readonly deckDeskKicker: string;
  readonly deckKnessetKicker: string;
  /**
   * The deck's opening question, the legacy intro's, through the record: its
   * first line is the ledger's count of topics heard (printed before these
   * words), its second the intro's own "why does no one hear them".
   */
  readonly deckQuestionKicker: string;
  readonly deckQuestionHeard: string;
  /** The opening's ways on, each naming where it leads. */
  readonly deckAgendaCta: string;
  /** The two evidence panels: what a town raised, and what the plenum decided. */
  readonly deckEvidenceKicker: string;
  readonly deckEvidenceTitle: string;
  readonly deckTownsKicker: string;
  readonly deckHouseKicker: string;
  readonly deckHouseCta: string;
}

export const EXPLAIN_COPY: Record<Locale, ExplainCopy> = {
  he: {
    chapterUnit: 'פרק',
    chaptersLabel: 'ארבעת הפרקים',
    loading: 'טוען את הנתונים',
    trendingEmpty: 'עוד אין BAGS במסחר.',
    deckLiveKicker: 'הנתונים החיים',
    deckLiveTitle: 'מה קורה ברשת עכשיו',
    deckLiveLede: 'הנרשמים, ההצבעות הפתוחות והרשויות, נקראים מהפנקס כל 30 שניות.',
    deckDeskKicker: 'שולחן הקונצנזוס',
    deckKnessetKicker: 'סדר היום של הכנסת',
    deckQuestionKicker: 'השאלה · THE QUESTION',
    deckQuestionHeard: 'נושאים עלו בקבוצות הציבוריות של הרשויות,',
    deckAgendaCta: 'לסדר היום הציבורי',
    deckEvidenceKicker: 'הראיות · THE EVIDENCE',
    deckEvidenceTitle: 'מה שעלה בעיר, ומה שהוכרע במליאה',
    deckTownsKicker: 'נשמע עכשיו ברשויות',
    deckHouseKicker: 'המליאה מול הציבור',
    deckHouseCta: 'לכל ההצבעות השמיות',
  },
  en: {
    chapterUnit: 'Chapter',
    chaptersLabel: 'The four chapters',
    loading: 'Loading the figures',
    trendingEmpty: 'No BAGS are trading yet.',
    deckLiveKicker: 'The live numbers',
    deckLiveTitle: 'What is happening on the network now',
    deckLiveLede: 'Sign-ups, open votes and authorities, read from the ledger every 30 seconds.',
    deckDeskKicker: 'The consensus desk',
    deckKnessetKicker: 'The Knesset agenda',
    deckQuestionKicker: 'THE QUESTION',
    deckQuestionHeard: "topics were raised in the authorities' public groups,",
    deckAgendaCta: 'To the public agenda',
    deckEvidenceKicker: 'THE EVIDENCE',
    deckEvidenceTitle: 'What a town raised, and what the plenum decided',
    deckTownsKicker: 'Heard now in the authorities',
    deckHouseKicker: 'The plenum against the public',
    deckHouseCta: 'Every roll call',
  },
};
