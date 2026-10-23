/**
 * The bento kit's words and the home opening's (docs/SITE_BENTO.md §6). The
 * headline and standfirst are `OPENING_COPY`'s, the wordmark, tagline and
 * navigation `MASTHEAD_COPY`'s; this module carries only what the bento adds
 * around them.
 */

import type { Locale } from '../i18n/config';

export interface BentoLink {
  readonly label: string;
  /** A navigation entry as `navHref` reads it: a route segment or a homepage anchor. */
  readonly href: string;
}

export interface BentoPlate {
  /** Public path of the plate. */
  readonly src: string;
  readonly alt: string;
  /** Short name on the gallery thumbnail. */
  readonly name: string;
}

export interface BentoCopy {
  /** The design/wireframe toggle's one name. */
  readonly printToggle: string;
  /** The pause on everything live: its one name, what pressing it does. */
  readonly liveToggle: string;
  readonly menu: string;
  readonly search: string;
  readonly searchHref: string;
  readonly primaryCta: BentoLink;
  readonly secondaryCta: BentoLink;
  readonly promoLead: string;
  readonly promoAria: string;
  readonly nextAria: string;
  readonly plates: readonly BentoPlate[];
  readonly galleryAria: string;
  /** The notch composition's slab and rail plates. */
  readonly slab: BentoPlate;
  readonly rail: BentoPlate;
  /** The four steps of the mechanism, read around the map. */
  readonly steps: readonly BentoLink[];
  readonly railHotspot: BentoLink;
  readonly mapKicker: string;
  readonly mapAlt: string;
  readonly mapEmpty: string;
  /** Printed where a read failed: the record could not be read, which is not the same as empty. */
  readonly unreadable: string;
  /** Printed in a figure's place where its read failed; its tile says so (`unreadable`). */
  readonly unread: string;
  /** The page printed in place of one whose record could not be read (`subjectOf`, the error boundary). */
  readonly readFailed: {
    readonly kicker: string;
    readonly headline: string;
    readonly lede: string;
    readonly retry: string;
  };
  readonly topicsOne: string;
  /** `{n}` is replaced by the count. */
  readonly topicsMany: string;
  readonly proofUnit: string;
  readonly proofLead: string;
  readonly proofCta: BentoLink;
  readonly valuesLead: string;
  readonly values: readonly BentoLink[];
  readonly latestKicker: string;
  readonly latestEmpty: string;
  readonly ballotsUnit: string;
  readonly openVote: string;
  readonly leadersTitle: string;
  /** Read after each bar's figure, for screen readers and the wire print. */
  readonly leadersUnit: string;
  readonly orbitOpenVotes: string;
  readonly orbitAuthorities: string;
  readonly orbitRegistered: string;
  readonly withheld: string;
  readonly display: string;
  readonly filmKicker: string;
  /** The film's accessible name: what it shows. */
  readonly filmAlt: string;
  /** What each part of the film shows, and the page it was taken from. */
  readonly filmCaptions: readonly (BentoLink & { readonly page: string })[];
}

export const BENTO_COPY: Record<Locale, BentoCopy> = {
  he: {
    printToggle: 'שלד העמוד',
    liveToggle: 'השהיית העדכונים החיים',
    menu: 'תפריט',
    search: 'חפשו רשות',
    searchHref: 'explore',
    primaryCta: { label: 'להצבעות הפתוחות', href: 'votes' },
    secondaryCta: { label: 'איך זה עובד', href: 'how-it-works' },
    promoLead: 'כל קול נספר בפומבי, ברשות שלו.',
    promoAria: 'עמודות ההשתתפות ברשויות המובילות',
    nextAria: 'לסדר היום הציבורי',
    plates: [
      {
        src: '/press/routes/route-knesset.webp',
        alt: 'צועדים במעלה פתק ההצבעה אל משכן הכנסת',
        name: 'הכנסת',
      },
      {
        src: '/images/civic-engraving.png',
        alt: 'המון מניף פתקי הצבעה מול עמוד ההכרעה',
        name: 'ההכרעה',
      },
      {
        src: '/press/routes/route-local.webp',
        alt: 'תושבים מרימים יחד את מפת השכונה מול דלפק הרשות',
        name: 'הרשות',
      },
    ],
    galleryAria: 'בחירת תחריט',
    slab: {
      src: '/press/routes/route-vote.webp',
      alt: 'תושבים בתור ללוח ההצבעה בכיכר, שמש אדומה מעליהם',
      name: 'הכיכר',
    },
    rail: {
      src: '/images/civic-engraving.png',
      alt: 'המון מניף פתקי הצבעה מול עמוד ההכרעה',
      name: 'ההכרעה',
    },
    steps: [
      { label: 'נושא נפתח ברשות', href: 'explore' },
      { label: 'מצביעים במקום, בחינם', href: 'how-it-works' },
      { label: 'הקול נספר ברשות', href: 'votes' },
      { label: 'הרוב הופך למנדט', href: 'mandate' },
    ],
    railHotspot: { label: 'נספר ברשות', href: 'votes' },
    mapKicker: 'המפה החיה',
    mapAlt: 'מפת ישראל בהדפס נקודות, ועליה כל רשות שיש בה נושא פתוח',
    mapEmpty: 'אין כרגע נושא פתוח על המפה.',
    unreadable: 'לא הצלחנו לקרוא את הרשומה כרגע.',
    unread: 'לא נקרא',
    readFailed: {
      kicker: 'הרשומה לא נקראה',
      headline: 'את הרשומה של העמוד הזה לא הצלחנו לקרוא.',
      lede: 'הקריאה מהרשומה נכשלה, ולכן העמוד לא הודפס. נסו שוב בעוד רגע.',
      retry: 'לקרוא שוב',
    },
    topicsOne: 'נושא פתוח אחד',
    topicsMany: '{n} נושאים פתוחים',
    proofUnit: 'תושבים רשומים',
    proofLead: 'נרשמו כדי להצביע על מה שעל הפרק ברשות שלהם.',
    proofCta: { label: 'להרשמה', href: 'sign-up' },
    valuesLead: 'רוב אזרחי, מנדט מדיד.',
    values: [
      { label: 'שקיפות הקרן', href: 'treasury' },
      { label: 'המנדט האזרחי', href: 'mandate' },
      { label: 'סדר היום בכנסת', href: 'knesset' },
    ],
    latestKicker: 'פתוח עכשיו',
    latestEmpty: 'אין כרגע הצבעות פתוחות.',
    ballotsUnit: 'קולות',
    openVote: 'להצבעה',
    leadersTitle: 'השתתפות לפי רשות',
    leadersUnit: 'מצביעים',
    orbitOpenVotes: 'הצבעות פתוחות',
    orbitAuthorities: 'רשויות עם נושא פתוח',
    orbitRegistered: 'תושבים רשומים',
    withheld: 'טרם נמדד',
    display: 'הפנקס הציבורי',
    filmKicker: 'תַּרְאוּ בפעולה',
    filmAlt: 'סרטון ללא קול: חיפוש רשות, הנושאים שעל השולחן בחיפה, פתק הצבעה ומצבת הכנסת',
    filmCaptions: [
      { label: 'מוצאים את הרשות שלכם', href: 'explore', page: 'לחיפוש רשות' },
      { label: 'מצביעים במקום, בחינם', href: 'votes', page: 'להצבעות הפתוחות' },
      { label: 'הרוב הופך למנדט', href: 'mandate', page: 'למנדט האזרחי' },
    ],
  },
  en: {
    printToggle: 'Page wireframe',
    liveToggle: 'Pause live updates',
    menu: 'Menu',
    search: 'Find an authority',
    searchHref: 'explore',
    primaryCta: { label: 'Open votes', href: 'votes' },
    secondaryCta: { label: 'How it works', href: 'how-it-works' },
    promoLead: 'Every vote is counted in public, in its own authority.',
    promoAria: 'Participation columns in the leading authorities',
    nextAria: 'To the public agenda',
    plates: [
      {
        src: '/press/routes/route-knesset.webp',
        alt: 'Marchers climbing a ballot toward the Knesset',
        name: 'The Knesset',
      },
      {
        src: '/images/civic-engraving.png',
        alt: 'A crowd raising ballots before the column of decision',
        name: 'The decision',
      },
      {
        src: '/press/routes/route-local.webp',
        alt: 'Residents raising the neighbourhood map at the council counter',
        name: 'The council',
      },
    ],
    galleryAria: 'Choose an engraving',
    slab: {
      src: '/press/routes/route-vote.webp',
      alt: 'Residents queueing at the square’s ballot board under a red sun',
      name: 'The square',
    },
    rail: {
      src: '/images/civic-engraving.png',
      alt: 'A crowd raising ballots before the column of decision',
      name: 'The decision',
    },
    steps: [
      { label: 'A topic opens in a town', href: 'explore' },
      { label: 'Residents vote in place, for free', href: 'how-it-works' },
      { label: 'The vote is counted in its authority', href: 'votes' },
      { label: 'The majority becomes a mandate', href: 'mandate' },
    ],
    railHotspot: { label: 'Counted in its authority', href: 'votes' },
    mapKicker: 'The live map',
    mapAlt: 'A dot-printed map of Israel, marking every authority with an open topic',
    mapEmpty: 'No topic is open on the map right now.',
    unreadable: 'The record could not be read right now.',
    unread: 'Not read',
    readFailed: {
      kicker: 'Record unread',
      headline: "This page's record could not be read.",
      lede: 'Reading the record failed, so the page was not printed. Try again in a moment.',
      retry: 'Read it again',
    },
    topicsOne: 'one open topic',
    topicsMany: '{n} open topics',
    proofUnit: 'registered residents',
    proofLead: 'Signed up to vote on what is on the table in their own authority.',
    proofCta: { label: 'Sign up', href: 'sign-up' },
    valuesLead: 'A civic majority, a measurable mandate.',
    values: [
      { label: 'The fund, in the open', href: 'treasury' },
      { label: 'The civic mandate', href: 'mandate' },
      { label: 'The Knesset agenda', href: 'knesset' },
    ],
    latestKicker: 'Open now',
    latestEmpty: 'No votes are open right now.',
    ballotsUnit: 'votes',
    openVote: 'Vote',
    leadersTitle: 'Participation by authority',
    leadersUnit: 'voters',
    orbitOpenVotes: 'open votes',
    orbitAuthorities: 'authorities with an open topic',
    orbitRegistered: 'registered residents',
    withheld: 'Not yet measured',
    display: 'The public ledger',
    filmKicker: 'Taruu at work',
    filmAlt: 'A silent film: searching an authority, the topics on Haifa’s table, a ballot, and the Knesset roster',
    filmCaptions: [
      { label: 'Find your own authority', href: 'explore', page: 'Search authorities' },
      { label: 'Residents vote in place, for free', href: 'votes', page: 'Open votes' },
      { label: 'The majority becomes a mandate', href: 'mandate', page: 'The civic mandate' },
    ],
  },
};

/** "{n} open topics", or the singular, for a town's docket. */
export const topicsLabelOf = (copy: BentoCopy, count: number): string =>
  count === 1 ? copy.topicsOne : copy.topicsMany.replace('{n}', String(count));
